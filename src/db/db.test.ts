import { describe, expect, it, beforeEach } from 'vitest';
import Dexie from 'dexie';
import { db, HXDB, SCHEMA_V1, DB_NAME } from './db';
import { collectBackup, exportBackupText, parseBackupText, restoreBackup } from '../lib/backup';
import { getSettings, updateSettings } from './settings';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('Datenbank', () => {
  it('planKey ist eindeutig: Doppeltippen erzeugt keine Doppeleinträge', async () => {
    const base = { entryId: 'e', planKey: 'e|2026-12-09|morgens', date: '2026-12-09', slot: 'morgens' as const, status: 'taken' as const, amount: 1, unit: 'mg' as const, route: 'oral' as const, extra: false, updatedAt: 1 };
    await db.doses.add({ id: 'a', ...base });
    await expect(db.doses.add({ id: 'b', ...base })).rejects.toThrow();
    expect(await db.doses.count()).toBe(1);
  });

  it('Einheiten-Einstellung bleibt erhalten', async () => {
    await updateSettings({ units: { weight: 'lb', length: 'cm' } });
    await updateSettings({ labRangeHint: false });
    const s = await getSettings();
    expect(s.units.weight).toBe('lb');
    expect(s.labRangeHint).toBe(false);
  });

  it('Daten überstehen Schließen und erneutes Öffnen (Neuladen)', async () => {
    await db.body.add({ id: 'w1', type: 'weight', date: '2026-12-09', value: 84.2, createdAt: 1 });
    db.close();
    const again = new HXDB();
    await again.open();
    expect((await again.body.get('w1'))?.value).toBe(84.2);
    again.close();
    await db.open();
  });

  it('Migration: eine mit Schema v1 angelegte Datenbank öffnet mit der aktuellen Version ohne Verlust', async () => {
    db.close();
    await Dexie.delete(DB_NAME);
    const legacy = new Dexie(DB_NAME);
    legacy.version(1).stores(SCHEMA_V1);
    await legacy.open();
    await legacy.table('notes').add({ id: 'n1', date: '2026-01-01', text: 'alt', createdAt: 1, updatedAt: 1 });
    await legacy.table('settings').put({ key: 'app', onboarded: true, units: { weight: 'lb' } });
    legacy.close();
    const current = new HXDB();
    await current.open();
    expect((await current.notes.get('n1'))?.text).toBe('alt');
    current.close();
    await db.open();
    const s = await getSettings(); // fehlende Felder werden ergänzt, vorhandene bleiben
    expect(s.units.weight).toBe('lb');
    expect(s.units.length).toBe('cm');
    expect(s.slotTimes.morgens).toBe('08:00');
  });
});

describe('Backup', () => {
  it('Export → Import (verschlüsselt) stellt alles wieder her', async () => {
    await db.notes.add({ id: 'n1', date: '2026-12-09', text: 'Hallo', createdAt: 1, updatedAt: 1 });
    await db.photos.add({ id: 'p1', date: '2026-12-09', pose: 'vorne', blob: new Blob(['abc'], { type: 'image/jpeg' }), thumb: new Blob(['a'], { type: 'image/jpeg' }), createdAt: 1 });
    const text = await exportBackupText(true, 'pw');
    await db.delete(); await db.open();
    const data = await parseBackupText(text, 'pw');
    const r = await restoreBackup(data, 'merge');
    expect(r.added).toBe(2);
    expect((await db.notes.get('n1'))?.text).toBe('Hallo');
    const p = await db.photos.get('p1');
    expect(p?.blob).toBeInstanceOf(Blob);
    expect(await p!.blob.text()).toBe('abc');
  });

  it('Zusammenführen überschreibt nie vorhandene Daten', async () => {
    await db.notes.add({ id: 'n1', date: '2026-12-09', text: 'Original', createdAt: 1, updatedAt: 1 });
    const data = await collectBackup(true);
    data.tables.notes = [{ id: 'n1', date: '2026-12-09', text: 'Fremd', createdAt: 1, updatedAt: 2 }, { id: 'n2', date: '2026-12-10', text: 'Neu', createdAt: 1, updatedAt: 1 }];
    const r = await restoreBackup(data, 'merge');
    expect(r).toEqual({ added: 1, skipped: 1 });
    expect((await db.notes.get('n1'))?.text).toBe('Original');
  });

  it('altes Backup (Format 1, ohne optionale Felder) lässt sich einlesen', async () => {
    const old = JSON.stringify({ format: 'hormonex-backup', formatVersion: 1, tables: { body: [{ id: 'w', type: 'weight', date: '2025-05-01', value: 90, createdAt: 1 }], fremd: [{ id: 'x' }] } });
    const data = await parseBackupText(old);
    expect(data.tables.fremd).toBeUndefined();
    await restoreBackup(data, 'merge');
    expect((await db.body.get('w'))?.value).toBe(90);
  });

  it('lehnt neuere oder falsche Dateien verständlich ab', async () => {
    await expect(parseBackupText('{"format":"hormonex-backup","formatVersion":99,"tables":{}}')).rejects.toThrow('neueren');
    await expect(parseBackupText('kein json')).rejects.toThrow('JSON');
    const enc = await exportBackupText(false, 'pw');
    await expect(parseBackupText(enc)).rejects.toThrow('verschlüsselt');
  });
});
