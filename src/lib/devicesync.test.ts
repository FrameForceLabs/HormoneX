import { describe, expect, it, beforeEach } from 'vitest';
import { db } from '../db/db';
import { DEFAULT_SETTINGS, getSettings, updateSettings, withDefaults } from '../db/settings';
import type { Settings } from '../db/types';
import {
  compareBackup, DEVICE_SYNC_KEEP, exportBackupText, parseBackupText, recommendedMode, restoreBackup, restoreSnapshot, snapshotDb, undoMerge,
  type BackupData
} from './backup';
import { hasUnsaved, lastChange, noteChange, quietly } from './changes';
import { deviceName } from './device';
import { fmtFromWhen, fmtWhen } from './date';

/** Minimaler localStorage für die Node-Testumgebung (Änderungsmerker) */
class MemStorage {
  private m = new Map<string, string>();
  get length() { return this.m.size; }
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
}
const storage = new MemStorage();
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });

beforeEach(async () => {
  await db.delete();
  await db.open();
  storage.clear();
});

const now = 1_765_000_000_000;
/** Datei „vom anderen Gerät“ als Rohdaten (wie nach JSON.parse) */
function fileFrom(tables: Record<string, Record<string, unknown>[]>, extra: Partial<BackupData> = {}): Promise<BackupData> {
  return parseBackupText(JSON.stringify({
    format: 'hormonex-backup', formatVersion: 1, dbVersion: 2, app: 'HormoneX', exportedAt: '2026-12-10T11:52:00.000Z',
    includesMedia: true, device: 'iPhone', exportId: 'exp-A', tables, ...extra
  }));
}
const note = (id: string, text: string) => ({ id, date: '2026-12-10', text, createdAt: now, updatedAt: now });
const weight = (id: string, value: number) => ({ id, type: 'weight', date: '2026-12-10', value, createdAt: now });
const dose = (id: string, planKey: string) => ({
  id, entryId: 'e1', planKey, plannedDate: '2026-12-10', plannedSlot: 'morgens', date: '2026-12-10', time: '08:00', slot: 'morgens',
  status: 'taken', amount: 1, unit: 'Kapsel', route: 'oral', site: null, extra: false, updatedAt: now
});

describe('Einstellungen für den Gerätewechsel', () => {
  it('fehlen nach einem Update nicht: Standardwerte, Teilwerte bleiben erhalten', async () => {
    const { deviceSync: _drop, ...old } = DEFAULT_SETTINGS;
    await db.settings.put({ ...old, onboarded: true } as unknown as Settings); // Stand von Version 2
    const s = await getSettings();
    expect(s.onboarded).toBe(true);
    expect(s.deviceSync).toEqual(DEFAULT_SETTINGS.deviceSync);
    expect(s.deviceSync.account).toBe('HormoneX-Backup');
    const partial = withDefaults({ deviceSync: { savedOnce: true } as Settings['deviceSync'] });
    expect(partial.deviceSync.savedOnce).toBe(true);
    expect(partial.deviceSync.includeMedia).toBe(true);
    expect(partial.deviceSync.lastExportAt).toBeNull();
  });
});

describe('Datei für das andere Gerät', () => {
  it('trägt Gerät und Kennung, ist verschlüsselt und enthält den Gerätewechsel-Zustand nicht', async () => {
    await updateSettings({ onboarded: true, deviceSync: { ...DEFAULT_SETTINGS.deviceSync, savedOnce: true, pwCheck: { hash: 'h', salt: 's' }, lastExportId: 'alt' } });
    await db.notes.add(note('n1', 'Hallo'));
    const text = await exportBackupText(true, 'geheim-123', { device: 'iPhone', exportId: 'x1' });
    expect(text).not.toContain('Hallo');
    expect(text).not.toContain('iPhone');
    await expect(parseBackupText(text, 'falsch-000')).rejects.toThrow('Passwort falsch');
    const data = await parseBackupText(text, 'geheim-123');
    expect(data.formatVersion).toBe(1); // ältere Versionen können die Datei weiter lesen
    expect(data.device).toBe('iPhone');
    expect(data.exportId).toBe('x1');
    expect(data.tables.notes).toHaveLength(1);
    expect(data.tables.settings?.[0]?.onboarded).toBe(true);
    expect(data.tables.settings?.[0]?.deviceSync).toBeUndefined();
  });
});

describe('Laden: Vergleich und Ergänzen', () => {
  it('zählt neu, anders und nur hier richtig; Ergänzen fügt genau die neuen hinzu; Rückgängig entfernt sie wieder', async () => {
    // Dieses Gerät (B)
    await db.body.add(weight('w1', 80) as never);
    await db.notes.add(note('nB', 'nur auf dem iPad'));
    await db.doses.add(dose('dB', 'e1|2026-12-10|morgens') as never);
    // Datei vom anderen Gerät (A): w1 geändert, w2 und nA neu, dieselbe Plan-Einnahme mit anderer ID
    const data = await fileFrom({
      body: [weight('w1', 81), weight('w2', 79.5)],
      notes: [note('nA', 'vom iPhone')],
      doses: [dose('dA', 'e1|2026-12-10|morgens')]
    });
    const diff = await compareBackup(data);
    expect(diff.fresh).toBe(2);
    expect(diff.changed).toBe(2); // w1 und die doppelte Plan-Einnahme
    expect(diff.localOnly).toBe(1); // nB (die lokale Plan-Einnahme zählt nicht doppelt)
    expect(diff.tables.find((t) => t.table === 'body')).toEqual({ table: 'body', fresh: 1, changed: 1, localOnly: 0 });

    const r = await restoreBackup(data, 'merge');
    expect(r.added).toBe(diff.fresh);
    expect(r.addedKeys).toEqual({ body: ['w2'], notes: ['nA'] });
    expect((await db.body.get('w1'))?.value).toBe(80); // Vorhandenes bleibt
    expect(await db.doses.count()).toBe(1);
    expect(await db.notes.count()).toBe(2);

    await undoMerge(r.addedKeys);
    expect(await db.body.get('w2')).toBeUndefined();
    expect(await db.notes.get('nA')).toBeUndefined();
    expect(await db.notes.get('nB')).toBeDefined();
    expect((await db.body.get('w1'))?.value).toBe(80);
  });

  it('gleicher Stand: nichts neu, nichts anders, nichts nur hier', async () => {
    await db.notes.add(note('n1', 'gleich'));
    const data = await fileFrom({ notes: [note('n1', 'gleich')] });
    const diff = await compareBackup(data);
    expect(diff).toMatchObject({ fresh: 0, changed: 0, localOnly: 0, tables: [] });
  });

  it('Einstellungen gelten nur als verschieden, wenn sich echte Einstellungen unterscheiden', async () => {
    await updateSettings({ onboarded: true, ageConfirmedAt: 111, persisted: true, lastBackupAt: 5, pin: { hash: 'p', salt: 's' }, health: { ...DEFAULT_SETTINGS.health, lastImportAt: 7, lastImportVia: 'export' } });
    const same = { ...withDefaults({ onboarded: true }), ageConfirmedAt: 999, persisted: false };
    expect((await compareBackup(await fileFrom({ settings: [same] }))).settingsDiffer).toBe(false);
    const other = { ...same, waterGoalMl: 2000 };
    expect((await compareBackup(await fileFrom({ settings: [other] }))).settingsDiffer).toBe(true);
  });

  it('Felder ohne Wert und andere Reihenfolge der Schlüssel gelten nicht als Änderung', async () => {
    await db.body.add({ value: 80, id: 'w1', type: 'weight', date: '2026-12-10', createdAt: now, note: undefined } as never);
    const data = await fileFrom({ body: [weight('w1', 80)] });
    expect((await compareBackup(data)).changed).toBe(0);
  });

  it('Vorschlag: frisch eingerichtetes Gerät übernimmt genau (mit Einstellungen), sonst nur ohne Verlust und mit Nutzen', async () => {
    await updateSettings({ onboarded: true });
    const sameSettings = { ...withDefaults({ onboarded: true }) };
    const otherSettings = { ...sameSettings, waterGoalMl: 2000 };
    const nA = note('nA', 'vom iPhone');
    // frisch eingerichtet, Einstellungen verschieden → genau übernehmen
    let diff = await compareBackup(await fileFrom({ notes: [nA], settings: [otherSettings] }));
    expect(diff).toMatchObject({ fresh: 1, changed: 0, localOnly: 0, localTotal: 0, settingsDiffer: true });
    expect(recommendedMode(diff)).toBe('replace');
    // frisch eingerichtet, gleiche Einstellungen → Ergänzen genügt (ohne Rückfrage)
    diff = await compareBackup(await fileFrom({ notes: [nA], settings: [sameSettings] }));
    expect(recommendedMode(diff)).toBe('merge');
    // Einträge vorhanden, nur Einstellungen verschieden → Ergänzen (Einstellungen dieses Geräts nicht ungefragt ersetzen)
    await db.notes.add(note('n1', 'gemeinsam'));
    diff = await compareBackup(await fileFrom({ notes: [note('n1', 'gemeinsam'), nA], settings: [otherSettings] }));
    expect(diff).toMatchObject({ changed: 0, localOnly: 0, localTotal: 1, settingsDiffer: true });
    expect(recommendedMode(diff)).toBe('merge');
    // geänderter Eintrag, nichts nur hier → genau übernehmen
    diff = await compareBackup(await fileFrom({ notes: [note('n1', 'geändert')] }));
    expect(recommendedMode(diff)).toBe('replace');
    // etwas nur hier → immer Ergänzen
    await db.notes.add(note('nB', 'nur hier'));
    diff = await compareBackup(await fileFrom({ notes: [note('n1', 'geändert')], settings: [otherSettings] }));
    expect(diff.localOnly).toBe(1);
    expect(recommendedMode(diff)).toBe('merge');
  });
});

describe('Laden: genau diesen Stand übernehmen', () => {
  it('übernimmt Daten und Einstellungen, behält PIN, Sperre und Gerätewechsel-Zustand; Rückgängig stellt alles wieder her', async () => {
    await updateSettings({
      onboarded: true, units: { weight: 'lb', length: 'cm', glucose: 'mg/dL' }, pin: { hash: 'pinB', salt: 'sB', len: 4 }, lockAfterMin: 5,
      deviceSync: { ...DEFAULT_SETTINGS.deviceSync, savedOnce: true, lastImportId: 'vorher' }
    });
    await db.body.add(weight('w1', 80) as never);
    await db.notes.add(note('nB', 'nur auf dem iPad'));
    const fileSettings = { ...withDefaults({ onboarded: true }), units: { weight: 'kg', length: 'cm', glucose: 'mg/dL' }, modules: { ...DEFAULT_SETTINGS.modules, nutrition: false }, deviceSync: { lastExportId: 'fremd' } };
    const data = await fileFrom({ body: [weight('w1', 81), weight('w2', 79)], notes: [note('nA', 'vom iPhone')], settings: [fileSettings] });
    const diff = await compareBackup(data);
    expect(diff).toMatchObject({ fresh: 2, changed: 1, localOnly: 1, settingsDiffer: true });

    const snap = await snapshotDb(data.includesMedia);
    await restoreBackup(data, 'replace', { keepLocal: DEVICE_SYNC_KEEP });
    expect((await db.notes.toArray()).map((n) => n.id)).toEqual(['nA']);
    expect((await db.body.get('w1'))?.value).toBe(81);
    expect(await db.body.get('w2')).toBeDefined();
    const s = await getSettings();
    expect(s.units.weight).toBe('kg');
    expect(s.modules.nutrition).toBe(false);
    expect(s.pin?.hash).toBe('pinB');
    expect(s.lockAfterMin).toBe(5);
    expect(s.deviceSync.lastImportId).toBe('vorher');
    expect(s.deviceSync.lastExportId).toBeNull();

    await restoreSnapshot(snap);
    expect((await db.notes.toArray()).map((n) => n.id)).toEqual(['nB']);
    expect((await db.body.get('w1'))?.value).toBe(80);
    expect(await db.body.get('w2')).toBeUndefined();
    const back = await getSettings();
    expect(back.units.weight).toBe('lb');
    expect(back.modules.nutrition).toBe(true);
    expect(back.deviceSync.lastImportId).toBe('vorher');
  });

  it('Datei ohne Fotos: Fotos dieses Geräts bleiben und zählen nicht als „nur hier“', async () => {
    await db.photos.add({ id: 'p1', date: '2026-12-09', pose: 'vorne', blob: new Blob(['abc'], { type: 'image/jpeg' }), thumb: new Blob(['a'], { type: 'image/jpeg' }), createdAt: 1 });
    const data = await fileFrom({ photos: [], attachments: [], notes: [note('nA', 'x')] }, { includesMedia: false });
    expect((await compareBackup(data)).localOnly).toBe(0);
    await restoreBackup(data, 'replace', { keepLocal: DEVICE_SYNC_KEEP });
    expect(await db.photos.count()).toBe(1);
    expect(await db.notes.count()).toBe(1);
  });

  it('Datei mit Fotos: Rückgängig bringt auch die Bilder lesbar zurück', async () => {
    await db.photos.add({ id: 'p1', date: '2026-12-09', pose: 'vorne', blob: new Blob(['bild-B'], { type: 'image/jpeg' }), thumb: new Blob(['b'], { type: 'image/jpeg' }), createdAt: 1 });
    const data = await fileFrom({ photos: [] });
    const snap = await snapshotDb(true);
    await restoreBackup(data, 'replace', { keepLocal: DEVICE_SYNC_KEEP });
    expect(await db.photos.count()).toBe(0);
    await restoreSnapshot(snap);
    const p = await db.photos.get('p1');
    expect(p?.blob).toBeInstanceOf(Blob);
    expect(await p?.blob.text()).toBe('bild-B');
  });

  it('Datei ohne Einstellungen: die eigenen bleiben (kein erneutes Einrichten)', async () => {
    await updateSettings({ onboarded: true, waterGoalMl: 2500 });
    const data = await fileFrom({ notes: [note('nA', 'x')] });
    await restoreBackup(data, 'replace');
    const s = await getSettings();
    expect(s.onboarded).toBe(true);
    expect(s.waterGoalMl).toBe(2500);
  });

  it('normales Einspielen (Ersetzen) behält ebenfalls den Gerätewechsel-Zustand', async () => {
    await updateSettings({ onboarded: true, deviceSync: { ...DEFAULT_SETTINGS.deviceSync, lastExportId: 'meins' } });
    const data = await fileFrom({ settings: [{ ...withDefaults({ onboarded: true }), deviceSync: { lastExportId: 'fremd' } }] });
    await restoreBackup(data, 'replace');
    expect((await getSettings()).deviceSync.lastExportId).toBe('meins');
  });
});

describe('Punkt am Knopf (eigene Änderungen seit der letzten Sicherung)', () => {
  it('eigene Einträge setzen den Merker, Laden und Einstellungen nicht', async () => {
    expect(lastChange()).toBeNull();
    await db.notes.add(note('n1', 'neu'));
    const t1 = lastChange();
    expect(t1).not.toBeNull();
    storage.setItem('hx-last-change', '1000');
    await updateSettings({ waterGoalMl: 2000 });
    expect(lastChange()).toBe(1000);
    const data = await fileFrom({ notes: [note('nA', 'vom iPhone')] });
    await quietly(() => restoreBackup(data, 'merge'));
    expect(lastChange()).toBe(1000);
    await db.notes.delete('n1');
    expect(lastChange()).toBeGreaterThan(1000);
  });

  it('erscheint erst nach dem ersten Sichern oder Laden und nur bei neueren Änderungen', () => {
    const ds = DEFAULT_SETTINGS.deviceSync;
    expect(hasUnsaved(ds, 5000)).toBe(false); // nie benutzt: kein Punkt
    expect(hasUnsaved({ ...ds, lastExportAt: 4000, cleanAt: 4000 }, 5000)).toBe(true);
    expect(hasUnsaved({ ...ds, lastExportAt: 6000, cleanAt: 6000 }, 5000)).toBe(false);
    expect(hasUnsaved({ ...ds, lastImportAt: 6000, cleanAt: null }, 5000)).toBe(true);
    expect(hasUnsaved({ ...ds, lastImportAt: 6000, cleanAt: null }, null)).toBe(false);
  });

  it('noteChange ist ohne Speicher harmlos', () => {
    Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });
    expect(() => noteChange()).not.toThrow();
    expect(lastChange()).toBeNull();
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  });
});

describe('Hilfen', () => {
  it('Gerätename aus dem Browser', () => {
    expect(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15', 5)).toBe('iPhone');
    expect(deviceName('Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15', 5)).toBe('iPad');
    expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 5)).toBe('iPad');
    expect(deviceName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 0)).toBe('Mac');
    expect(deviceName('Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36', 5)).toBe('Android-Handy');
    expect(deviceName('Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/140.0', 0)).toBe('Computer');
    expect(deviceName('', 0)).toBe('Gerät');
  });

  it('Zeitpunkte mit und ohne Präposition', () => {
    const today = '2026-12-10';
    expect(fmtWhen(new Date(2026, 11, 10, 14, 32).getTime(), today)).toBe('heute, 14:32');
    expect(fmtWhen(new Date(2026, 11, 9, 8, 5).getTime(), today)).toBe('gestern, 08:05');
    expect(fmtWhen(new Date(2026, 11, 1, 9, 5).toISOString(), today)).toBe('01.12.2026, 09:05');
    expect(fmtFromWhen(new Date(2026, 11, 10, 14, 32).getTime(), today)).toBe('von heute, 14:32');
    expect(fmtFromWhen(new Date(2026, 11, 1, 9, 5).getTime(), today)).toBe('vom 01.12.2026, 09:05');
    expect(fmtWhen('kein Datum', today)).toBe('');
  });
});
