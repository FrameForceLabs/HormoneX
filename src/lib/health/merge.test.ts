import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/db';
import { getSettings } from '../../db/settings';
import type { BodyValue, HealthDay } from '../../db/types';
import { EXPORT_XML } from '../../test/healthExport';
import { parseShortcutText } from './clip';
import { applyHealthImport, batchCounts, bodyExtKey, loadExisting, planHealthImport, workoutId, type Existing } from './merge';
import { HealthXmlScanner } from './xml';

const T = '2026-12-10';
const NOW = 1_800_000_000_000;
const batch = () => {
  const s = new HealthXmlScanner({ from: '2026-12-01', today: T });
  s.push(EXPORT_XML);
  return s.finish();
};
const none: Existing = { body: [], days: [], workouts: [] };
const own = (o: Partial<BodyValue>): BodyValue => ({ id: Math.random().toString(36).slice(2), type: 'weight', date: '2026-12-09', value: 84.2, createdAt: 1, ...o });

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('Abgleich mit vorhandenen Daten', () => {
  it('beim ersten Import ist alles neu', () => {
    const p = planHealthImport(batch(), none, { now: NOW });
    expect(p.bodyAdd).toHaveLength(7);
    expect(p.daysPut).toHaveLength(1);
    expect(p.workoutsAdd).toHaveLength(2);
    expect(p.total).toBe(10);
    expect(p.counts.weight).toEqual({ neu: 2, geaendert: 0, vorhanden: 0 });
    expect(p.counts.workouts).toEqual({ neu: 2, geaendert: 0, vorhanden: 0 });
    expect(batchCounts(batch())).toMatchObject({ weight: 2, bodyfat: 1, bp: 1, glucose: 1, rhr: 1, steps: 1, nutrition: 1, workouts: 2 });
    for (const b of p.bodyAdd) {
      expect(b.source).toBe('health');
      expect(b.extKey).toBe(bodyExtKey(b));
      expect(b.createdAt).toBe(NOW);
    }
    expect(p.bodyAdd.find((b) => b.type === 'bp')).toMatchObject({ value: 128, value2: 82, sourceApp: 'Omron' });
    expect(p.bodyAdd.find((b) => b.type === 'weight' && b.date === '2026-12-08')?.value2).toBeNull();
  });

  it('ein in HormoneX erfasster und an Health gesendeter Wert kommt nicht doppelt zurück', () => {
    const existing: Existing = {
      body: [
        own({ time: '08:01', value: 84.2, hkAt: 5 }), // gleiche Messung, eine Minute später gespeichert
        own({ type: 'glucose', time: '07:15', value: 97.2864 }), // 5,4 mmol/L eingegeben
        own({ type: 'bp', time: null, value: 128, value2: 82 }) // ohne Uhrzeit erfasst
      ],
      days: [], workouts: []
    };
    const p = planHealthImport(batch(), existing, { now: NOW });
    expect(p.counts.weight).toEqual({ neu: 1, geaendert: 0, vorhanden: 1 });
    expect(p.counts.glucose).toEqual({ neu: 0, geaendert: 0, vorhanden: 1 });
    expect(p.counts.bp).toEqual({ neu: 0, geaendert: 0, vorhanden: 1 });
  });

  it('abweichender Wert oder andere Uhrzeit ist ein eigener Eintrag', () => {
    const p = planHealthImport(batch(), { body: [own({ time: '08:00', value: 85 }), own({ date: '2026-12-08', time: '19:30', value: 84.6 })], days: [], workouts: [] }, { now: NOW });
    expect(p.counts.weight).toEqual({ neu: 2, geaendert: 0, vorhanden: 0 });
  });

  it('Schritte: ein Wert pro Tag wird aktualisiert, von Hand erfasste Tage bleiben', () => {
    const imported = own({ id: 's1', type: 'steps', time: null, value: 7000, source: 'health', extKey: 'hk|steps|2026-12-09', sourceApp: 'iPhone' });
    const p = planHealthImport(batch(), { body: [imported], days: [], workouts: [] }, { now: NOW });
    expect(p.counts.steps).toEqual({ neu: 0, geaendert: 1, vorhanden: 0 });
    expect(p.bodyUpdate).toEqual([{ before: imported, after: { ...imported, value: 8100, sourceApp: 'Apple Watch von Alex' } }]);

    const manual = own({ type: 'steps', time: null, value: 12000 });
    const q = planHealthImport(batch(), { body: [manual], days: [], workouts: [] }, { now: NOW });
    expect(q.counts.steps).toEqual({ neu: 0, geaendert: 0, vorhanden: 1 });
    expect(q.bodyAdd.some((b) => b.type === 'steps')).toBe(false);
  });

  it('Ernährung: gleicher Tag mit gleichen Werten ist vorhanden, geänderter Tag wird ersetzt', () => {
    const same: HealthDay = { date: '2026-12-09', kcal: 1550, protein: 90, carbs: 95.5, fat: 30, sources: ['YAZIO'], via: 'export', importedAt: 1 };
    expect(planHealthImport(batch(), { body: [], days: [same], workouts: [] }, { now: NOW }).counts.nutrition).toEqual({ neu: 0, geaendert: 0, vorhanden: 1 });
    const older: HealthDay = { ...same, kcal: 900, carbs: undefined, via: 'kurzbefehl' };
    const p = planHealthImport(batch(), { body: [], days: [older], workouts: [] }, { now: NOW });
    expect(p.counts.nutrition).toEqual({ neu: 0, geaendert: 1, vorhanden: 0 });
    expect(p.daysPut[0]).toEqual({ before: older, after: { date: '2026-12-09', kcal: 1550, protein: 90, carbs: 95.5, fat: 30, sources: ['YAZIO'], via: 'export', importedAt: NOW } });
  });

  it('Workouts mit gleicher Startzeit, Art und App sind vorhanden', () => {
    const w = batch().workouts[1]!;
    const existing: Existing = { body: [], days: [], workouts: [{ id: workoutId(w), date: w.date, time: w.time, activity: w.activity, label: w.label, minutes: w.minutes, kcal: w.kcal, source: w.app, importedAt: 1 }] };
    expect(planHealthImport(batch(), existing, { now: NOW }).counts.workouts).toEqual({ neu: 1, geaendert: 0, vorhanden: 1 });
  });

  it('nur ausgewählte Bereiche werden übernommen', () => {
    const p = planHealthImport(batch(), none, { now: NOW, categories: new Set(['weight', 'workouts'] as const) });
    expect(p.bodyAdd.map((b) => b.type)).toEqual(['weight', 'weight']);
    expect(p.daysPut).toEqual([]);
    expect(p.workoutsAdd).toHaveLength(2);
    expect(p.total).toBe(4);
  });

  it('gleiche Werte innerhalb eines Imports werden nur einmal angelegt', () => {
    const text = '#gewicht\n2026-12-09 08:00;84,2\n2026-12-09 08:00;84,2\n2026-12-09 08:01;84,21';
    const p = planHealthImport(parseShortcutText(text, T), none, { now: NOW });
    expect(p.bodyAdd).toHaveLength(1);
    expect(p.counts.weight).toEqual({ neu: 1, geaendert: 0, vorhanden: 2 });
  });
});

describe('Übernehmen und Rückgängig', () => {
  it('zweiter Import desselben Exports bringt nichts Neues; Rückgängig stellt den alten Stand her', async () => {
    const steps = own({ id: 's1', type: 'steps', time: null, value: 7000, source: 'health', extKey: 'hk|steps|2026-12-09' });
    const day: HealthDay = { date: '2026-12-09', kcal: 900, via: 'kurzbefehl', importedAt: 1, sources: ['Apple Health'] };
    const mine = own({ id: 'mine', type: 'waist', value: 86 });
    await db.body.bulkAdd([steps, mine]);
    await db.healthDays.put(day);

    const plan = planHealthImport(batch(), await loadExisting(), { now: NOW });
    expect(plan.total).toBe(10); // 6 neue Körperwerte + 1 aktualisierte Schrittzahl + 1 Tag + 2 Workouts
    const undo = await applyHealthImport(plan, 'export', NOW);
    expect(await db.body.count()).toBe(2 + 6);
    expect((await db.body.get('s1'))?.value).toBe(8100);
    expect((await db.healthDays.get('2026-12-09'))?.kcal).toBe(1550);
    expect(await db.healthWorkouts.count()).toBe(2);
    expect(await db.body.where('extKey').equals('hk|bp|2026-12-09|07:20|128|82').count()).toBe(1);
    const s = await getSettings();
    expect(s.health.lastImportAt).toBe(NOW);
    expect(s.health.lastImportVia).toBe('export');

    const again = planHealthImport(batch(), await loadExisting(), { now: NOW + 1 });
    expect(again.total).toBe(0);

    await undo();
    expect((await db.body.toArray()).sort((a, b) => a.id.localeCompare(b.id))).toEqual([mine, steps].sort((a, b) => a.id.localeCompare(b.id)));
    expect(await db.healthDays.toArray()).toEqual([day]);
    expect(await db.healthWorkouts.count()).toBe(0);
  });

  it('Rückgängig entfernt neu angelegte Tage vollständig', async () => {
    const undo = await applyHealthImport(planHealthImport(batch(), none, { now: NOW }), 'export', NOW);
    expect(await db.healthDays.count()).toBe(1);
    await undo();
    expect(await db.healthDays.count()).toBe(0);
    expect(await db.body.count()).toBe(0);
  });
});
