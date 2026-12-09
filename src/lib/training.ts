import type { Exercise, Muscle, Plan, PlanDay, WorkSet, Workout } from '../db/types';
import { e1rm } from './calc';
import { BUILTIN_EXERCISES } from '../data/exercises';

export function allExercises(custom: Exercise[]): Exercise[] {
  return [...BUILTIN_EXERCISES, ...custom].sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/** Nächster Plantag: nach dem zuletzt beendeten Training dieses Plans */
export function nextPlanDay(plans: Plan[], workouts: Workout[]): { plan: Plan; day: PlanDay } | null {
  const done = workouts.filter((w) => w.status === 'fertig' && w.planId).sort((a, b) => b.startedAt - a.startedAt);
  const last = done[0];
  const plan = (last && plans.find((p) => p.id === last.planId)) ?? plans[0];
  if (!plan || !plan.days.length) return null;
  if (!last || last.planId !== plan.id) return { plan, day: plan.days[0]! };
  const idx = plan.days.findIndex((d) => d.id === last.planDayId);
  return { plan, day: plan.days[(idx + 1) % plan.days.length]! };
}

export function workSets(sets: WorkSet[]): WorkSet[] {
  return sets.filter((s) => s.done && s.type !== 'aufwaermen' && (s.reps ?? 0) > 0);
}
export function volume(sets: WorkSet[]): number {
  return workSets(sets).reduce((a, s) => a + (s.weight ?? 0) * (s.reps ?? 0), 0);
}
export function bestE1rm(sets: WorkSet[]): number | null {
  let best: number | null = null;
  for (const s of workSets(sets)) {
    const v = s.weight && s.reps ? e1rm(s.weight, s.reps) : null;
    if (v !== null && (best === null || v > best)) best = v;
  }
  return best;
}

/** Arbeitssätze je Muskel: Hauptmuskel zählt 1, Nebenmuskeln 0,5 */
export function setsPerMuscle(sets: WorkSet[], exById: Map<string, Exercise>): Map<Muscle, number> {
  const m = new Map<Muscle, number>();
  for (const s of workSets(sets)) {
    const ex = exById.get(s.exerciseId);
    if (!ex) continue;
    m.set(ex.muscle, (m.get(ex.muscle) ?? 0) + 1);
    for (const sec of ex.secondary ?? []) m.set(sec, (m.get(sec) ?? 0) + 0.5);
  }
  return m;
}

export interface Records { maxWeight: number | null; maxE1rm: number | null; maxReps: number | null; maxVolumeSet: number | null }
export function records(sets: WorkSet[]): Records {
  const ws = workSets(sets);
  const r: Records = { maxWeight: null, maxE1rm: null, maxReps: null, maxVolumeSet: null };
  for (const s of ws) {
    const w = s.weight ?? 0; const reps = s.reps ?? 0;
    if (w > 0 && (r.maxWeight === null || w > r.maxWeight)) r.maxWeight = w;
    if (r.maxReps === null || reps > r.maxReps) r.maxReps = reps;
    const v = w * reps; if (v > 0 && (r.maxVolumeSet === null || v > r.maxVolumeSet)) r.maxVolumeSet = v;
    const e = w > 0 ? e1rm(w, reps) : null; if (e !== null && (r.maxE1rm === null || e > r.maxE1rm)) r.maxE1rm = e;
  }
  return r;
}

export const PPL_TEMPLATE: { name: string; days: { name: string; ex: string[] }[] } = {
  name: 'Push / Pull / Beine',
  days: [
    { name: 'Push', ex: ['x-bankdruecken-lh', 'x-schraegbank-kh', 'x-schulterdruecken-kh', 'x-seitheben-kh', 'x-trizepsdruecken-seil', 'x-overhead-kabel'] },
    { name: 'Pull', ex: ['x-klimmzug', 'x-rudern-lh', 'x-latzug-eng', 'x-facepull', 'x-curl-sz', 'x-hammercurl'] },
    { name: 'Beine', ex: ['x-kniebeuge', 'x-rum-kreuzheben', 'x-beinpresse', 'x-beinbeuger-sitzend', 'x-beinstrecker', 'x-wadenheben-stehend'] }
  ]
};
