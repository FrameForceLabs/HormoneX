import { z } from 'zod';
import { db, DATA_TABLES, CURRENT_DB_VERSION } from '../db/db';
import { b64decode, b64encode, decryptText, encryptText, type EncryptedEnvelope } from './crypto';

/**
 * Backup-Format (JSON). formatVersion wird bei Änderungen erhöht; migrateBackup() hebt alte Dateien an.
 * Blobs (Fotos, Anhänge) werden als {"__blob": mime, "b64": "..."} gespeichert.
 */
export const BACKUP_FORMAT_VERSION = 1;
const BLOB_TABLES: Record<string, string[]> = { photos: ['blob', 'thumb'], attachments: ['blob'] };

export interface BackupData {
  format: 'hormonex-backup'; formatVersion: number; dbVersion: number; app: 'HormoneX'; exportedAt: string;
  includesMedia: boolean; tables: Record<string, Record<string, unknown>[]>;
}

const recordSchema = z.record(z.string(), z.unknown());
const backupSchema = z.object({
  format: z.literal('hormonex-backup'),
  formatVersion: z.number().int().min(1),
  dbVersion: z.number().int().optional(),
  app: z.string().optional(),
  exportedAt: z.string().optional(),
  includesMedia: z.boolean().optional(),
  tables: z.record(z.string(), z.array(recordSchema))
});
const envelopeSchema = z.object({
  format: z.literal('hormonex-backup'), encrypted: z.literal(true), cipher: z.string(), kdf: z.string(),
  iterations: z.number().int().positive(), salt: z.string(), iv: z.string(), data: z.string()
});

async function blobToB64(b: Blob) { return b64encode(new Uint8Array(await b.arrayBuffer())); }

export async function collectBackup(includeMedia = true): Promise<BackupData> {
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const name of DATA_TABLES) {
    if (!includeMedia && (name === 'photos' || name === 'attachments')) { tables[name] = []; continue; }
    const rows = (await db.table(name).toArray()) as Record<string, unknown>[];
    const blobFields = BLOB_TABLES[name];
    if (blobFields) {
      tables[name] = await Promise.all(rows.map(async (r) => {
        const copy: Record<string, unknown> = { ...r };
        for (const f of blobFields) {
          const b = r[f];
          if (b instanceof Blob) copy[f] = { __blob: b.type || 'application/octet-stream', b64: await blobToB64(b) };
        }
        return copy;
      }));
    } else {
      tables[name] = rows;
    }
  }
  return { format: 'hormonex-backup', formatVersion: BACKUP_FORMAT_VERSION, dbVersion: CURRENT_DB_VERSION, app: 'HormoneX', exportedAt: new Date().toISOString(), includesMedia: includeMedia, tables };
}

export async function exportBackupText(includeMedia: boolean, password?: string): Promise<string> {
  const data = await collectBackup(includeMedia);
  const text = JSON.stringify(data);
  if (!password) return text;
  return JSON.stringify(await encryptText(text, password));
}

export function isEncrypted(text: string): boolean {
  try { return envelopeSchema.safeParse(JSON.parse(text)).success; } catch { return false; }
}

/** Alte Formate anheben. Version 1 ist aktuell; hier kommen künftige Schritte hinein. */
export function migrateBackup(raw: z.infer<typeof backupSchema>): BackupData {
  let data = { ...raw } as BackupData;
  // Beispiel für künftige Schritte: if (data.formatVersion === 1) { ...; data.formatVersion = 2; }
  if (data.formatVersion > BACKUP_FORMAT_VERSION) {
    throw new Error('Dieses Backup stammt aus einer neueren HormoneX-Version. Bitte zuerst die App aktualisieren.');
  }
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const [k, rows] of Object.entries(data.tables)) {
    if (!DATA_TABLES.includes(k)) continue; // unbekannte Tabellen ignorieren
    tables[k] = rows;
  }
  data = { ...data, tables, includesMedia: data.includesMedia ?? true, dbVersion: data.dbVersion ?? 1, app: 'HormoneX', exportedAt: data.exportedAt ?? '' };
  return data;
}

export async function parseBackupText(text: string, password?: string): Promise<BackupData> {
  let json: unknown;
  try { json = JSON.parse(text); } catch { throw new Error('Die Datei ist kein gültiges JSON.'); }
  const env = envelopeSchema.safeParse(json);
  if (env.success) {
    if (!password) throw new Error('Dieses Backup ist verschlüsselt. Bitte Passwort eingeben.');
    const plain = await decryptText(env.data as EncryptedEnvelope, password);
    json = JSON.parse(plain);
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) throw new Error('Die Datei ist kein HormoneX-Backup oder ist unvollständig.');
  return migrateBackup(parsed.data);
}

export function summarize(data: BackupData): { table: string; count: number }[] {
  return Object.entries(data.tables).filter(([, r]) => r.length).map(([table, r]) => ({ table, count: r.length }));
}

function reviveRow(table: string, row: Record<string, unknown>): Record<string, unknown> {
  const fields = BLOB_TABLES[table];
  if (!fields) return row;
  const out = { ...row };
  for (const f of fields) {
    const v = row[f] as { __blob?: string; b64?: string } | undefined;
    if (v && typeof v === 'object' && typeof v.b64 === 'string') {
      out[f] = new Blob([b64decode(v.b64) as BlobPart], { type: v.__blob ?? 'application/octet-stream' });
    }
  }
  return out;
}

export interface ImportResult { added: number; skipped: number }
/**
 * merge: nur Datensätze mit neuer ID werden ergänzt, Vorhandenes bleibt unverändert.
 * replace: alles vorher löschen (nur nach ausdrücklicher Bestätigung in der Oberfläche).
 */
export async function restoreBackup(data: BackupData, mode: 'merge' | 'replace'): Promise<ImportResult> {
  let added = 0; let skipped = 0;
  const tables = DATA_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    for (const name of DATA_TABLES) {
      const table = db.table(name);
      const rows = data.tables[name] ?? [];
      if (mode === 'replace') await table.clear();
      if (!rows.length) continue;
      const pk = table.schema.primKey.keyPath as string;
      const revived = rows.map((r) => reviveRow(name, r)).filter((r) => r[pk] !== undefined && r[pk] !== null);
      if (mode === 'replace') {
        await table.bulkPut(revived);
        added += revived.length;
        continue;
      }
      const keys = revived.map((r) => r[pk] as string);
      const existing = await table.bulkGet(keys);
      const fresh = revived.filter((_, i) => existing[i] === undefined);
      // eindeutige planKeys bei Einnahmen respektieren
      let toAdd = fresh;
      if (name === 'doses') {
        const pks = await db.doses.where('planKey').anyOf(fresh.map((r) => r.planKey as string)).primaryKeys();
        const taken = new Set((await db.doses.bulkGet(pks)).map((d) => d?.planKey));
        toAdd = fresh.filter((r) => !taken.has(r.planKey as string));
      }
      if (name === 'settings') toAdd = []; // Einstellungen beim Zusammenführen nie überschreiben
      await table.bulkAdd(toAdd);
      added += toAdd.length;
      skipped += revived.length - toAdd.length;
    }
  });
  return { added, skipped };
}

export function backupFileName(encrypted: boolean): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `hormonex-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}${encrypted ? '-verschluesselt' : ''}.json`;
}
