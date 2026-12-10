import { describe, expect, it, beforeEach } from 'vitest';
import { db } from '../db/db';
import { exportBackupText, parseBackupText, restoreBackup } from './backup';
import { docVolume, lastSiteFor, nextDue, siteHeat } from './protocolView';
import { entryHue, ENTRY_HUES } from '../ui/tokens';
import { monotonePath } from '../ui/viz';
import { syringeCap } from '../ui/viz';
import type { Dose, Entry, EntryVersion } from '../db/types';

const entry: Entry = { id: 'e1', name: 'Testosteron Enantat', kind: 'substanz', startDate: '2026-12-01', createdAt: 1, concentration: 250, concUnit: 'mg/ml' };
const v1: EntryVersion = { id: 'v1', entryId: 'e1', validFrom: '2026-12-01', dose: 125, unit: 'mg', frequency: { type: 'everyN', n: 3, anchor: '2026-12-01' }, slots: ['abends'], route: 'im', createdAt: 1, volumeMl: 0.5 };
const dose = (date: string, status: Dose['status'], site: string | null = null, time: string | null = null): Dose => ({
  id: 'd' + date + (time ?? ''), entryId: 'e1', planKey: `e1|${date}|abends`, plannedDate: date, plannedSlot: 'abends', date, time, slot: 'abends', status, amount: 125, unit: 'mg', route: 'im', site, extra: false, updatedAt: 1
});

describe('Volumen nur aus eigener Dokumentation', () => {
  const byId = new Map([[v1.id, v1]]);
  it('nimmt das dokumentierte Volumen, solange Menge und Einheit unverändert sind', () => {
    expect(docVolume({ amount: 125, unit: 'mg', versionId: 'v1' }, byId)).toBe(0.5);
  });
  it('rechnet nie um: geänderte Menge, fehlende Version oder kein Volumen ergeben nichts', () => {
    expect(docVolume({ amount: 150, unit: 'mg', versionId: 'v1' }, byId)).toBeNull();
    expect(docVolume({ amount: 125, unit: 'mg', versionId: null }, byId)).toBeNull();
    expect(docVolume({ amount: 125, unit: 'mg', versionId: 'v1' }, new Map([['v1', { ...v1, volumeMl: null }]]))).toBeNull();
  });
  it('Einheit ml: die Menge ist das Volumen', () => {
    expect(docVolume({ amount: 0.3, unit: 'ml', versionId: null }, byId)).toBe(0.3);
  });
});

describe('Nächste Einnahme und letzte Stelle (nur Anzeige des eigenen Plans)', () => {
  it('findet den nächsten Plantag; ein heute schon bestätigter Termin zählt nicht', () => {
    expect(nextDue(entry, [v1], [], '2026-12-02')?.date).toBe('2026-12-04');
    expect(nextDue(entry, [v1], [], '2026-12-04')?.date).toBe('2026-12-04');
    expect(nextDue(entry, [v1], [dose('2026-12-04', 'taken')], '2026-12-04')?.date).toBe('2026-12-07');
    expect(nextDue(entry, [v1], [dose('2026-12-04', 'skipped')], '2026-12-04')?.date).toBe('2026-12-07');
  });
  it('nach dem Ende gibt es keine nächste Einnahme', () => {
    expect(nextDue({ ...entry, endDate: '2026-12-05' }, [v1], [], '2026-12-05')).toBeNull();
  });
  it('letzte Stelle: nur bestätigte Einnahmen mit Stelle, die jüngste gewinnt', () => {
    const ds = [dose('2026-12-01', 'taken', 'delt-l'), dose('2026-12-04', 'taken', 'glute-r'), dose('2026-12-07', 'skipped', 'quad-l'), dose('2026-12-07', 'open', 'quad-r', '09:00')];
    expect(lastSiteFor('e1', ds)).toEqual({ site: 'glute-r', date: '2026-12-04' });
    expect(lastSiteFor('e2', ds)).toBeNull();
  });
  it('Leuchten der Körperkarte: heute voll, nach 28 Tagen und ohne Nutzung aus', () => {
    expect(siteHeat('2026-12-10', '2026-12-10')).toBe(1);
    expect(siteHeat('2026-11-26', '2026-12-10')).toBe(0.5);
    expect(siteHeat('2026-10-01', '2026-12-10')).toBe(0);
    expect(siteHeat(undefined, '2026-12-10')).toBe(0);
  });
});

describe('Darstellung', () => {
  it('Eintragsfarbe ist stabil und aus der Palette', () => {
    expect(entryHue('e1')).toBe(entryHue('e1'));
    expect(ENTRY_HUES).toContain(entryHue('abc'));
  });
  it('Kurve schießt nicht über die Messwerte hinaus (monoton)', () => {
    const d = monotonePath([{ x: 0, y: 10 }, { x: 10, y: 10 }, { x: 20, y: 0 }, { x: 30, y: 0 }]);
    const ys = [...d.matchAll(/[ ,]([\d.-]+)(?=[ C]|$)/g)].map((m) => Number(m[1]));
    expect(Math.max(...ys)).toBeLessThanOrEqual(10);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
  });
  it('Spritzenskala nur zur Anzeige: kleinste passende übliche Größe', () => {
    expect(syringeCap(0.5)).toBe(1);
    expect(syringeCap(1)).toBe(1);
    expect(syringeCap(1.2)).toBe(2);
    expect(syringeCap(2.5)).toBe(3);
    expect(syringeCap(4)).toBe(5);
  });
});

describe('Neue Felder überstehen Backup und Update', () => {
  beforeEach(async () => { await db.delete(); await db.open(); });
  it('Konzentration und dokumentiertes Volumen kommen unverändert zurück', async () => {
    await db.entries.put(entry);
    await db.versions.put(v1);
    const text = await exportBackupText(true, 'pw');
    await db.delete(); await db.open();
    await restoreBackup(await parseBackupText(text, 'pw'), 'merge');
    expect(await db.entries.get('e1')).toMatchObject({ concentration: 250, concUnit: 'mg/ml' });
    expect((await db.versions.get('v1'))?.volumeMl).toBe(0.5);
  });
  it('ältere Einträge ohne die Felder bleiben gültig und zeigen kein Volumen', async () => {
    const old: Entry = { id: 'e9', name: 'Vitamin D3', kind: 'supplement', startDate: '2026-01-01', createdAt: 1 };
    await db.entries.put(old);
    expect((await db.entries.get('e9'))?.concentration).toBeUndefined();
    expect(docVolume({ amount: 1000, unit: 'IE', versionId: 'x' }, new Map())).toBeNull();
  });
});
