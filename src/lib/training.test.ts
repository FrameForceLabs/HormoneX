import { describe, expect, it } from 'vitest';
import { nextPlanDay, records, setsPerMuscle, volume } from './training';
import { BUILTIN_EXERCISES } from '../data/exercises';
import type { Plan, WorkSet, Workout } from '../db/types';
import { startGoals, sumMacros } from './nutrition';
import { DEFAULT_SETTINGS } from '../db/settings';

const set = (p: Partial<WorkSet>): WorkSet => ({ id: Math.random().toString(), workoutId: 'w', exerciseId: 'x-bankdruecken-lh', order: 0, weight: 100, reps: 5, rir: 2, type: 'arbeit', done: true, ...p });

describe('Training', () => {
  it('mindestens 100 Übungen mit Muskelgruppe und Gerät, eindeutige IDs', () => {
    expect(BUILTIN_EXERCISES.length).toBeGreaterThanOrEqual(100);
    expect(new Set(BUILTIN_EXERCISES.map((e) => e.id)).size).toBe(BUILTIN_EXERCISES.length);
    expect(BUILTIN_EXERCISES.every((e) => e.muscle && e.equipment)).toBe(true);
  });
  it('Volumen und Rekorde nur aus erledigten Arbeitssätzen', () => {
    const s = [set({}), set({ type: 'aufwaermen', weight: 60 }), set({ done: false, weight: 200 }), set({ weight: 90, reps: 8 })];
    expect(volume(s)).toBe(100 * 5 + 90 * 8);
    const r = records(s);
    expect(r.maxWeight).toBe(100);
    expect(Math.round(r.maxE1rm! * 10) / 10).toBe(116.7);
  });
  it('Sätze pro Muskel mit Nebenmuskeln halb', () => {
    const m = setsPerMuscle([set({}), set({})], new Map(BUILTIN_EXERCISES.map((e) => [e.id, e])));
    expect(m.get('Brust')).toBe(2);
    expect(m.get('Trizeps')).toBe(1);
  });
  it('nächster Plantag rotiert', () => {
    const plan: Plan = { id: 'p', name: 'PPL', createdAt: 1, days: [{ id: 'a', name: 'Push', exercises: [] }, { id: 'b', name: 'Pull', exercises: [] }] };
    const w: Workout = { id: 'w', date: '2026-12-08', name: 'Push', planId: 'p', planDayId: 'b', status: 'fertig', startedAt: 1, exerciseOrder: [] };
    expect(nextPlanDay([plan], [])!.day.name).toBe('Push');
    expect(nextPlanDay([plan], [w])!.day.name).toBe('Push');
  });
});

describe('Ernährung', () => {
  it('Makros je 100 g korrekt skaliert', () => {
    expect(sumMacros([{ grams: 150, per100: { kcal: 100, protein: 10, carbs: 5, fat: 2 } }])).toEqual({ kcal: 150, protein: 15, carbs: 7.5, fat: 3 });
  });
  it('Startwerte mit sichtbarer Formel', () => {
    const s = { ...DEFAULT_SETTINGS, profile: { sex: 'm' as const, birthYear: new Date().getFullYear() - 30, heightCm: 180, pal: 1.5 } };
    const g = startGoals(s, 85)!;
    expect(g.bmr).toBe(1830);
    expect(g.goal.kcal).toBe(2750);
    expect(g.explanation[0]).toContain('= 1830 kcal');
  });
});
