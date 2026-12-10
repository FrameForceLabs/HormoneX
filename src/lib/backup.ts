import { z } from 'zod';
import type { IndexableType } from 'dexie';
import { db, DATA_TABLES, CURRENT_DB_VERSION } from '../db/db';
import type { Settings } from '../db/types';
import { withDefaults } from '../db/settings';
import { b64decode, b64encode, decryptText, encryptText, type EncryptedEnvelope } from './crypto';

/**
 * Backup-Format (JSON). formatVersion wird bei Änderungen erhöht; migrateBackup() hebt alte Dateien an.
 * Blobs (Fotos, Anhänge) werden als {"__blob": mime, "b64": "..."} gespeichert.
 */
export const BACKUP_FORMAT_VERSION = 1;
const BLOB_TABLES: Record<string, string[]> = { photos: ['blob', 'thumb'], attachments: ['blob'] };
export const MEDIA_TABLES = ['photos', 'attachments'];
/** Fester Dateiname für den Gerätewechsel: In iCloud Drive liegt so immer nur die aktuelle Datei. */
export const SYNC_FILE_NAME = 'HormoneX-Geraetewechsel.json';

/**
 * device und exportId sind optional (seit 3.0.0, Gerätewechsel). Ältere Versionen ignorieren sie,
 * darum bleibt formatVersion 1: Dateien bleiben in beide Richtungen lesbar.
 */
export interface BackupData {
  format: 'hormonex-backup'; formatVersion: number; dbVersion: number; app: 'HormoneX'; exportedAt: string;
  includesMedia: boolean; tables: Record<string, Record<string, unknown>[]>;
  device?: string; exportId?: string;
}
export interface BackupMeta { device?: string; exportId?: string }

const recordSchema = z.record(z.string(), z.unknown());
const backupSchema = z.object({
  format: z.literal('hormonex-backup'),
  formatVersion: z.number().int().min(1),
  dbVersion: z.number().int().optional(),
  app: z.string().optional(),
  exportedAt: z.string().optional(),
  includesMedia: z.boolean().optional(),
  device: z.string().max(60).optional(),
  exportId: z.string().max(100).optional(),
  tables: z.record(z.string(), z.array(recordSchema))
});
const envelopeSchema = z.object({
  format: z.literal('hormonex-backup'), encrypted: z.literal(true), cipher: z.string(), kdf: z.string(),
  iterations: z.number().int().positive(), salt: z.string(), iv: z.string(), data: z.string()
});

async function blobToB64(b: Blob) { return b64encode(new Uint8Array(await b.arrayBuffer())); }

export async function collectBackup(includeMedia = true, meta: BackupMeta = {}): Promise<BackupData> {
  const tables: Record<string, Record<string, unknown>[]> = {};
  for (const name of DATA_TABLES) {
    if (!includeMedia && MEDIA_TABLES.includes(name)) { tables[name] = []; continue; }
    let rows = (await db.table(name).toArray()) as Record<string, unknown>[];
    // Gerätewechsel-Zustand gehört zu diesem Gerät und nicht in eine Datei
    if (name === 'settings') rows = rows.map(({ deviceSync: _local, ...rest }) => rest);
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
  return {
    format: 'hormonex-backup', formatVersion: BACKUP_FORMAT_VERSION, dbVersion: CURRENT_DB_VERSION, app: 'HormoneX', exportedAt: new Date().toISOString(),
    includesMedia: includeMedia, ...(meta.device ? { device: meta.device } : {}), ...(meta.exportId ? { exportId: meta.exportId } : {}), tables
  };
}

export async function exportBackupText(includeMedia: boolean, password?: string, meta: BackupMeta = {}): Promise<string> {
  const data = await collectBackup(includeMedia, meta);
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

/** Einstellungen, die zu diesem Gerät gehören: Beim Ersetzen bleiben sie erhalten. */
export const DEVICE_LOCAL_SETTINGS: (keyof Settings)[] = ['deviceSync', 'persisted'];
/** Gerätewechsel: zusätzlich Sichtschutz-PIN, Sperrzeit und Backup-Erinnerung dieses Geräts behalten */
export const DEVICE_SYNC_KEEP: (keyof Settings)[] = [...DEVICE_LOCAL_SETTINGS, 'pin', 'lockAfterMin', 'lastBackupAt'];

export interface RestoreOptions { keepLocal?: (keyof Settings)[] }
export interface ImportResult { added: number; skipped: number; addedKeys: Record<string, IndexableType[]> }
/**
 * merge: nur Datensätze mit neuer ID werden ergänzt, Vorhandenes bleibt unverändert.
 * replace: alles vorher löschen (nur nach ausdrücklicher Bestätigung in der Oberfläche).
 *   Ohne Fotos/Anhänge in der Datei bleiben die vorhandenen erhalten; ohne Einstellungen in der Datei die eigenen.
 *   Gerätebezogene Einstellungen (keepLocal) werden nie überschrieben.
 */
export async function restoreBackup(data: BackupData, mode: 'merge' | 'replace', opts: RestoreOptions = {}): Promise<ImportResult> {
  const keep = opts.keepLocal ?? DEVICE_LOCAL_SETTINGS;
  let added = 0; let skipped = 0;
  const addedKeys: Record<string, IndexableType[]> = {};
  const tables = DATA_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    const localSettings = mode === 'replace' ? await db.settings.get('app') : undefined;
    for (const name of DATA_TABLES) {
      const table = db.table(name);
      const rows = data.tables[name] ?? [];
      if (mode === 'replace' && !data.includesMedia && MEDIA_TABLES.includes(name)) continue;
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
      if (toAdd.length) {
        await table.bulkAdd(toAdd);
        addedKeys[name] = toAdd.map((r) => r[pk] as IndexableType);
      }
      added += toAdd.length;
      skipped += revived.length - toAdd.length;
    }
    if (mode === 'replace' && localSettings) {
      const fromFile = await db.settings.get('app');
      if (!fromFile) await db.settings.put(localSettings);
      else if (keep.length) {
        const next: Record<string, unknown> = { ...fromFile };
        const local = localSettings as unknown as Record<string, unknown>;
        for (const k of keep) { if (local[k] === undefined) delete next[k]; else next[k] = local[k]; }
        await db.settings.put(next as unknown as Settings);
      }
    }
  });
  return { added, skipped, addedKeys };
}

/** Ergänzen rückgängig machen: genau die hinzugefügten Datensätze wieder entfernen */
export async function undoMerge(addedKeys: Record<string, IndexableType[]>): Promise<void> {
  const names = Object.keys(addedKeys).filter((n) => DATA_TABLES.includes(n));
  if (!names.length) return;
  await db.transaction('rw', names.map((n) => db.table(n)), async () => {
    for (const n of names) await db.table(n).bulkDelete(addedKeys[n] ?? []);
  });
}

export type DbSnapshot = Record<string, Record<string, unknown>[]>;
/**
 * Stand vor dem Ersetzen im Speicher (für „Rückgängig“). Medien nur, wenn sie mit ersetzt werden.
 * Blobs werden kopiert, damit sie nach dem Löschen aus der Datenbank lesbar bleiben.
 */
export async function snapshotDb(withMedia: boolean): Promise<DbSnapshot> {
  const names = DATA_TABLES.filter((n) => withMedia || !MEDIA_TABLES.includes(n));
  const snap: DbSnapshot = {};
  await db.transaction('r', names.map((n) => db.table(n)), async () => {
    for (const n of names) snap[n] = (await db.table(n).toArray()) as Record<string, unknown>[];
  });
  for (const n of names) {
    const fields = BLOB_TABLES[n];
    if (!fields) continue;
    snap[n] = await Promise.all((snap[n] ?? []).map(async (r) => {
      const copy: Record<string, unknown> = { ...r };
      for (const f of fields) {
        const b = r[f];
        if (b instanceof Blob) copy[f] = new Blob([await b.arrayBuffer()], { type: b.type });
      }
      return copy;
    }));
  }
  return snap;
}

/** Schnappschuss exakt wiederherstellen (nur die enthaltenen Tabellen, Einstellungen eingeschlossen) */
export async function restoreSnapshot(snap: DbSnapshot): Promise<void> {
  const names = Object.keys(snap).filter((n) => DATA_TABLES.includes(n));
  await db.transaction('rw', names.map((n) => db.table(n)), async () => {
    for (const n of names) {
      const t = db.table(n);
      await t.clear();
      const rows = snap[n] ?? [];
      if (rows.length) await t.bulkPut(rows);
    }
  });
}

export interface TableDiff { table: string; fresh: number; changed: number; localOnly: number }
/** localTotal = alle verglichenen Einträge auf diesem Gerät (0 = frisch eingerichtet) */
export interface BackupDiff { tables: TableDiff[]; fresh: number; changed: number; localOnly: number; localTotal: number; settingsDiffer: boolean }

/** Vergleichbare Form eines Datensatzes: Schlüssel sortiert, undefined weggelassen, Blob-Felder ohne Inhalt */
function canon(row: unknown, skip: string[]): string {
  const top: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const f of skip) delete top[f];
  return JSON.stringify(top, (_k, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const o = v as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(o).sort()) if (o[k] !== undefined) out[k] = o[k];
      return out;
    }
    return v;
  });
}

/** Einstellungen ohne gerätebezogene Werte und Zeitstempel (z. B. wann auf dem Gerät eingerichtet wurde) */
const SETTINGS_NOT_COMPARED = [...(DEVICE_SYNC_KEEP as string[]), 'ageConfirmedAt', 'onboarded', 'schemaNote'];
function comparableSettings(raw: Partial<Settings>): string {
  const s = withDefaults(raw);
  return canon({ ...s, health: { ...s.health, lastImportAt: null, lastImportVia: null } }, SETTINGS_NOT_COMPARED);
}

/**
 * Vergleich Datei ↔ dieses Gerät, ohne etwas zu ändern:
 * fresh = nur in der Datei (würde ergänzt), changed = gleiche ID, anderer Inhalt (bzw. dieselbe Plan-Einnahme
 * mit anderer ID), localOnly = nur auf diesem Gerät (würde beim Ersetzen entfernt).
 * Medien werden nur verglichen, wenn die Datei sie enthält; Einstellungen getrennt (settingsDiffer).
 */
export async function compareBackup(data: BackupData): Promise<BackupDiff> {
  const list: TableDiff[] = [];
  let settingsDiffer = false;
  let localTotal = 0;
  const names = DATA_TABLES.filter((n) => data.includesMedia || !MEDIA_TABLES.includes(n));
  await db.transaction('r', names.map((n) => db.table(n)), async () => {
    for (const name of names) {
      const table = db.table(name);
      const pk = table.schema.primKey.keyPath as string;
      const rows = (data.tables[name] ?? []).filter((r) => r[pk] !== undefined && r[pk] !== null);
      if (name === 'settings') {
        const local = await db.settings.get('app');
        const file = rows.find((r) => r.key === 'app');
        settingsDiffer = !!file && !!local && comparableSettings(local) !== comparableSettings(file as Partial<Settings>);
        continue;
      }
      const keys = rows.map((r) => r[pk] as IndexableType);
      const existing = keys.length ? await table.bulkGet(keys) : [];
      const skip = BLOB_TABLES[name] ?? [];
      const freshRows: Record<string, unknown>[] = [];
      let changed = 0;
      rows.forEach((r, i) => {
        const e: unknown = existing[i];
        if (e === undefined) freshRows.push(r);
        else if (canon(e, skip) !== canon(r, skip)) changed++;
      });
      let fresh = freshRows.length;
      let twinIds = new Set<string>();
      if (name === 'doses' && freshRows.length) {
        const pks = await db.doses.where('planKey').anyOf(freshRows.map((r) => String(r.planKey))).primaryKeys();
        twinIds = new Set(pks.map(String));
        const taken = new Set((await db.doses.bulkGet(pks)).map((d) => d?.planKey));
        const twins = freshRows.filter((r) => taken.has(String(r.planKey))).length;
        fresh -= twins; changed += twins;
      }
      const fileKeys = new Set(keys.map(String));
      const localKeys = await table.toCollection().primaryKeys();
      localTotal += localKeys.length;
      const localOnly = localKeys.filter((k) => !fileKeys.has(String(k)) && !twinIds.has(String(k))).length;
      if (fresh || changed || localOnly) list.push({ table: name, fresh, changed, localOnly });
    }
  });
  const sum = (f: keyof Omit<TableDiff, 'table'>) => list.reduce((a, t) => a + t[f], 0);
  return { tables: list, fresh: sum('fresh'), changed: sum('changed'), localOnly: sum('localOnly'), localTotal, settingsDiffer };
}

/**
 * Vorschlag beim Laden: „Genau übernehmen“ nur, wenn dabei nichts verloren geht, das es nur hier gibt, und es mehr bringt
 * als Ergänzen – geänderte Einträge, oder ein frisch eingerichtetes Gerät bekommt so auch Einheiten, Ziele und Profil.
 */
export function recommendedMode(d: BackupDiff): 'merge' | 'replace' {
  return d.localOnly === 0 && (d.changed > 0 || (d.localTotal === 0 && d.settingsDiffer)) ? 'replace' : 'merge';
}

export function backupFileName(encrypted: boolean): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `hormonex-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}${encrypted ? '-verschluesselt' : ''}.json`;
}
