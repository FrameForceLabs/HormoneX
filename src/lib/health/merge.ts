import { db } from '../../db/db';
import { updateSettings } from '../../db/settings';
import type { BodyValue, HealthDay, HealthImportVia, HealthWorkout } from '../../db/types';
import { uid } from '../id';
import {
  IMPORT_CATEGORIES, round, type HKBodyType, type HealthBatch, type ImportCategory
} from './model';

/**
 * Abgleich: Was ist neu, was hat sich geändert, was ist schon da?
 * - Körperwerte: gleicher Typ, gleiches Datum, Uhrzeit höchstens 2 Minuten auseinander und praktisch gleicher Wert
 *   gilt als vorhanden – auch wenn der Wert ursprünglich in HormoneX erfasst und an Apple Health gesendet wurde.
 * - Schritte: ein Wert pro Tag; ein neuer Import aktualisiert den Tag. Von Hand erfasste Tage bleiben unverändert.
 * - Ernährung: Tageswerte werden ersetzt (der Tag in Apple Health kann sich seit dem letzten Import geändert haben).
 * - Workouts: gleiche Startzeit, Art und App gilt als vorhanden.
 */
const TOL: Record<HKBodyType, number> = { weight: 0.05, bodyfat: 0.15, bp: 0.5, glucose: 0.6, rhr: 0.5, steps: 0 };

export interface CategoryCount { neu: number; geaendert: number; vorhanden: number }
export interface ImportPlan {
  bodyAdd: BodyValue[];
  bodyUpdate: { before: BodyValue; after: BodyValue }[];
  daysPut: { before: HealthDay | null; after: HealthDay }[];
  workoutsAdd: HealthWorkout[];
  counts: Record<ImportCategory, CategoryCount>;
  total: number;
}
export interface Existing { body: BodyValue[]; days: HealthDay[]; workouts: HealthWorkout[] }

export function bodyExtKey(s: { type: string; date: string; time?: string | null; value: number; value2?: number | null }): string {
  if (s.type === 'steps') return `hk|steps|${s.date}`;
  return `hk|${s.type}|${s.date}|${s.time ?? ''}|${round(s.value, 2)}|${s.value2 ?? ''}`;
}
export function workoutId(w: { date: string; time: string | null; activity: string; app: string | null }): string {
  return `hk|${w.date}T${w.time ?? ''}|${w.activity}|${w.app ?? ''}`;
}
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
function close(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return true;
  return Math.abs(toMin(a) - toMin(b)) <= 2;
}

export function emptyCounts(): Record<ImportCategory, CategoryCount> {
  return Object.fromEntries(IMPORT_CATEGORIES.map((c) => [c, { neu: 0, geaendert: 0, vorhanden: 0 }])) as Record<ImportCategory, CategoryCount>;
}

/** Nur die Mengen je Bereich (für die Auswahl in der Vorschau) */
export function batchCounts(batch: HealthBatch): Record<ImportCategory, number> {
  const c = Object.fromEntries(IMPORT_CATEGORIES.map((k) => [k, 0])) as Record<ImportCategory, number>;
  for (const b of batch.body) c[b.type]++;
  c.nutrition = batch.days.length;
  c.workouts = batch.workouts.length;
  return c;
}

export function planHealthImport(batch: HealthBatch, existing: Existing, opts: { now: number; categories?: Set<ImportCategory> }): ImportPlan {
  const want = (c: ImportCategory) => !opts.categories || opts.categories.has(c);
  const counts = emptyCounts();
  const bodyAdd: BodyValue[] = [];
  const bodyUpdate: ImportPlan['bodyUpdate'] = [];
  const byKey = new Map<string, BodyValue>();
  const byTypeDate = new Map<string, BodyValue[]>();
  const index = (b: BodyValue) => {
    if (b.extKey) byKey.set(b.extKey, b);
    const k = `${b.type}|${b.date}`;
    const a = byTypeDate.get(k); if (a) a.push(b); else byTypeDate.set(k, [b]);
  };
  existing.body.forEach(index);

  for (const s of batch.body) {
    if (!want(s.type)) continue;
    const c = counts[s.type];
    const extKey = bodyExtKey(s);
    const known = byKey.get(extKey);
    if (s.type === 'steps') {
      if (known) {
        if (known.value !== s.value) { const after = { ...known, value: s.value, sourceApp: s.app ?? known.sourceApp ?? null }; bodyUpdate.push({ before: known, after }); byKey.set(extKey, after); c.geaendert++; }
        else c.vorhanden++;
        continue;
      }
      if ((byTypeDate.get(`steps|${s.date}`) ?? []).some((b) => b.source !== 'health')) { c.vorhanden++; continue; }
    } else {
      if (known) { c.vorhanden++; continue; }
      const same = (byTypeDate.get(`${s.type}|${s.date}`) ?? []).some((b) => close(b.time, s.time) && Math.abs(b.value - s.value) <= TOL[s.type] && (s.type !== 'bp' || Math.abs((b.value2 ?? 0) - (s.value2 ?? 0)) <= 0.5));
      if (same) { c.vorhanden++; continue; }
    }
    const row: BodyValue = {
      id: uid(), type: s.type, date: s.date, time: s.time, value: s.value, value2: s.type === 'bp' ? s.value2 ?? null : null,
      createdAt: opts.now, source: 'health', sourceApp: s.app ?? null, extKey
    };
    bodyAdd.push(row); index(row); c.neu++;
  }

  const daysPut: ImportPlan['daysPut'] = [];
  if (want('nutrition')) {
    const oldDays = new Map(existing.days.map((d) => [d.date, d]));
    for (const d of batch.days) {
      const before = oldDays.get(d.date) ?? null;
      const fields = { kcal: d.kcal, protein: d.protein, carbs: d.carbs, fat: d.fat };
      const defined = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined && v !== null));
      if (before && Object.entries(defined).every(([k, v]) => before[k as keyof typeof fields] === v)) { counts.nutrition.vorhanden++; continue; }
      const after: HealthDay = { ...(before ?? {}), ...defined, date: d.date, sources: d.apps.length ? [...d.apps] : before?.sources ?? [], via: batch.via, importedAt: opts.now };
      daysPut.push({ before, after });
      if (before) counts.nutrition.geaendert++; else counts.nutrition.neu++;
    }
  }

  const workoutsAdd: HealthWorkout[] = [];
  if (want('workouts')) {
    const known = new Set(existing.workouts.map((w) => w.id));
    for (const w of batch.workouts) {
      const id = workoutId(w);
      if (known.has(id)) { counts.workouts.vorhanden++; continue; }
      known.add(id);
      workoutsAdd.push({ id, date: w.date, time: w.time, activity: w.activity, label: w.label, minutes: w.minutes, kcal: w.kcal, source: w.app, importedAt: opts.now });
      counts.workouts.neu++;
    }
  }
  const total = bodyAdd.length + bodyUpdate.length + daysPut.length + workoutsAdd.length;
  return { bodyAdd, bodyUpdate, daysPut, workoutsAdd, counts, total };
}

export async function loadExisting(): Promise<Existing> {
  const [body, days, workouts] = await Promise.all([
    db.body.where('type').anyOf(['weight', 'bodyfat', 'bp', 'glucose', 'rhr', 'steps']).toArray(),
    db.healthDays.toArray(),
    db.healthWorkouts.toArray()
  ]);
  return { body, days, workouts };
}

/** Übernimmt den Plan in einer Transaktion und liefert eine Funktion zum Rückgängigmachen */
export async function applyHealthImport(plan: ImportPlan, via: HealthImportVia, now: number): Promise<() => Promise<void>> {
  await db.transaction('rw', [db.body, db.healthDays, db.healthWorkouts, db.settings], async () => {
    if (plan.bodyAdd.length) await db.body.bulkAdd(plan.bodyAdd);
    if (plan.bodyUpdate.length) await db.body.bulkPut(plan.bodyUpdate.map((u) => u.after));
    if (plan.daysPut.length) await db.healthDays.bulkPut(plan.daysPut.map((d) => d.after));
    if (plan.workoutsAdd.length) await db.healthWorkouts.bulkAdd(plan.workoutsAdd);
    await updateSettings((s) => ({ health: { ...s.health, lastImportAt: now, lastImportVia: via } }));
  });
  return async () => {
    await db.transaction('rw', [db.body, db.healthDays, db.healthWorkouts], async () => {
      await db.body.bulkDelete(plan.bodyAdd.map((b) => b.id));
      if (plan.bodyUpdate.length) await db.body.bulkPut(plan.bodyUpdate.map((u) => u.before));
      for (const d of plan.daysPut) { if (d.before) await db.healthDays.put(d.before); else await db.healthDays.delete(d.after.date); }
      await db.healthWorkouts.bulkDelete(plan.workoutsAdd.map((w) => w.id));
    });
  };
}
