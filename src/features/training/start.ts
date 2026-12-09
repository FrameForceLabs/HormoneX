import { db } from '../../db/db';
import type { Plan, PlanDay, WorkSet } from '../../db/types';
import { uid } from '../../lib/id';

/** Letzte Arbeitsgewichte je Übung (für Vorbelegung und "letzte Leistung") */
export async function lastSetsFor(exerciseId: string, excludeWorkout?: string): Promise<WorkSet[]> {
  const sets = await db.sets.where('exerciseId').equals(exerciseId).toArray();
  const done = sets.filter((s) => s.done && s.workoutId !== excludeWorkout);
  if (!done.length) return [];
  const byW = new Map<string, WorkSet[]>();
  for (const s of done) { const a = byW.get(s.workoutId); if (a) a.push(s); else byW.set(s.workoutId, [s]); }
  let best: { t: number; sets: WorkSet[] } | null = null;
  for (const [, arr] of byW) {
    const t = Math.max(...arr.map((s) => s.completedAt ?? 0));
    if (!best || t > best.t) best = { t, sets: arr };
  }
  return (best?.sets ?? []).sort((a, b) => a.order - b.order);
}

/** Workout starten. Läuft bereits eines, wird dieses zurückgegeben (kein zweites aktives). */
export async function startWorkout(date: string, plan?: Plan | null, day?: PlanDay | null): Promise<string> {
  const active = await db.workouts.where('status').equals('aktiv').first();
  if (active) return active.id;
  const id = uid();
  const sets: WorkSet[] = [];
  const order: string[] = [];
  for (const pe of day?.exercises ?? []) {
    order.push(pe.exerciseId);
    const last = await lastSetsFor(pe.exerciseId);
    const lastWork = last.filter((s) => s.type === 'arbeit');
    for (let i = 0; i < Math.max(1, pe.sets); i++) {
      const ref = lastWork[i] ?? lastWork[lastWork.length - 1];
      sets.push({ id: uid(), workoutId: id, exerciseId: pe.exerciseId, order: i, weight: ref?.weight ?? null, reps: null, rir: null, type: 'arbeit', done: false, completedAt: null });
    }
  }
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.workouts.add({ id, date, name: day?.name ?? 'Freies Training', planId: plan?.id ?? null, planDayId: day?.id ?? null, status: 'aktiv', startedAt: Date.now(), endedAt: null, restUntil: null, exerciseOrder: order });
    await db.sets.bulkAdd(sets);
  });
  return id;
}
