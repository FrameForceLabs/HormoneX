import { describe, expect, it, beforeEach } from 'vitest';
import Dexie from 'dexie';
import { db, HXDB, SCHEMA_V1, DB_NAME, CURRENT_DB_VERSION, DATA_TABLES } from './db';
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
    await updateSettings({ units: { weight: 'lb', length: 'cm', glucose: 'mg/dL' } });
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

describe('Migration auf Version 2 (Apple Health)', () => {
  it('Körperwerte aus Version 1 bleiben erhalten; neue Tabellen und der Index extKey sind nutzbar', async () => {
    db.close();
    await Dexie.delete(DB_NAME);
    const legacy = new Dexie(DB_NAME);
    legacy.version(1).stores(SCHEMA_V1);
    await legacy.open();
    await legacy.table('body').bulkAdd([
      { id: 'b1', type: 'weight', date: '2026-12-01', time: '07:30', value: 85, createdAt: 1 },
      { id: 'b2', type: 'bp', date: '2026-12-01', value: 120, value2: 80, createdAt: 1 }
    ]);
    await legacy.table('settings').put({ key: 'app', onboarded: true, units: { weight: 'kg', length: 'cm' } });
    legacy.close();

    const current = new HXDB();
    await current.open();
    expect(current.verno).toBe(CURRENT_DB_VERSION);
    expect(CURRENT_DB_VERSION).toBe(2);
    expect(await current.body.count()).toBe(2);
    expect((await current.body.get('b1'))?.value).toBe(85);
    expect(await current.body.where('[type+date]').equals(['bp', '2026-12-01']).count()).toBe(1);
    await current.body.add({ id: 'b3', type: 'glucose', date: '2026-12-02', time: '07:15', value: 97, createdAt: 2, source: 'health', extKey: 'hk|glucose|2026-12-02|07:15|97|' });
    expect((await current.body.where('extKey').equals('hk|glucose|2026-12-02|07:15|97|').first())?.id).toBe('b3');
    await current.healthDays.put({ date: '2026-12-02', kcal: 2100, protein: 160, via: 'export', importedAt: 3 });
    await current.healthWorkouts.add({ id: 'hk|2026-12-02T18:00|TraditionalStrengthTraining|Lyfta', date: '2026-12-02', time: '18:00', activity: 'TraditionalStrengthTraining', label: 'Krafttraining', minutes: 55, kcal: 320, source: 'Lyfta', importedAt: 3 });
    expect(await current.healthWorkouts.where('date').equals('2026-12-02').count()).toBe(1);
    current.close();
    await db.open();
    const s = await getSettings();
    expect(s.units.weight).toBe('kg');
    expect(s.units.glucose).toBe('mg/dL');
    expect(s.health.setup).toEqual({ import: false, weight: false, bp: false, glucose: false });
    expect(s.health.lastImportAt).toBeNull();
  });

  it('Backup enthält die neuen Tabellen; ein altes Backup ohne sie lässt sich weiter einspielen', async () => {
    expect(DATA_TABLES).toEqual(expect.arrayContaining(['healthDays', 'healthWorkouts']));
    await db.healthDays.put({ date: '2026-12-09', kcal: 1550, via: 'export', importedAt: 1 });
    const data = await collectBackup(true);
    expect(data.dbVersion).toBe(2);
    expect(data.tables.healthDays).toHaveLength(1);
    await db.delete(); await db.open();
    expect((await restoreBackup(data, 'merge')).added).toBe(1);
    expect((await db.healthDays.get('2026-12-09'))?.kcal).toBe(1550);
    const old = { ...data, dbVersion: 1, tables: { notes: [{ id: 'n9', date: '2026-01-01', text: 'v1', createdAt: 1, updatedAt: 1 }] } };
    expect((await restoreBackup(old, 'merge')).added).toBe(1);
  });

  it('Einstellungen: teilweise gespeicherte Health-Einrichtung wird mit Standardwerten ergänzt', async () => {
    await db.settings.put({ ...(await getSettings()), health: { setup: { weight: true } } } as never);
    const s = await getSettings();
    expect(s.health.setup).toEqual({ import: false, weight: true, bp: false, glucose: false });
    expect(s.health.lastImportVia).toBeNull();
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
    expect(r).toEqual({ added: 1, skipped: 1, addedKeys: { notes: ['n2'] } });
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
