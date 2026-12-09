import type { Macro, MealItem, Per100, Settings } from '../db/types';
import { bmrMifflin } from './calc';
import { round } from './num';

export function itemMacros(i: { grams: number; per100: Per100 }): Macro {
  const f = i.grams / 100;
  return { kcal: i.per100.kcal * f, protein: i.per100.protein * f, carbs: i.per100.carbs * f, fat: i.per100.fat * f };
}
export function sumMacros(items: { grams: number; per100: Per100 }[]): Macro {
  return items.reduce<Macro>((a, i) => { const m = itemMacros(i); return { kcal: a.kcal + m.kcal, protein: a.protein + m.protein, carbs: a.carbs + m.carbs, fat: a.fat + m.fat }; }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}
/** kcal aus Makros (4/4/9) zur Plausibilitätsprüfung */
export function kcalFromMacros(p: number, c: number, f: number) { return p * 4 + c * 4 + f * 9; }

export interface StartGoals { bmr: number; tdee: number; goal: Macro; explanation: string[] }
/** Startwerte: Grundumsatz × Aktivitätsfaktor; Eiweiß 2 g/kg, Fett 25 % der kcal, Rest Kohlenhydrate. Alles änderbar. */
export function startGoals(s: Settings, weightKg: number | null): StartGoals | null {
  const p = s.profile;
  if (!p.sex || !p.birthYear || !p.heightCm || !weightKg) return null;
  const age = new Date().getFullYear() - p.birthYear;
  const bmr = bmrMifflin(p.sex, weightKg, p.heightCm, age);
  const tdee = bmr * p.pal;
  const kcal = round(tdee / 10, 0) * 10;
  const protein = round(weightKg * 2, 0);
  const fat = round((kcal * 0.25) / 9, 0);
  const carbs = Math.max(0, round((kcal - protein * 4 - fat * 9) / 4, 0));
  return {
    bmr, tdee, goal: { kcal, protein, carbs, fat },
    explanation: [
      `Grundumsatz = 10 × ${round(weightKg, 1)} + 6,25 × ${p.heightCm} − 5 × ${age} ${p.sex === 'm' ? '+ 5' : '− 161'} = ${round(bmr, 0)} kcal`,
      `Gesamtumsatz = Grundumsatz × Aktivitätsfaktor ${String(p.pal).replace('.', ',')} = ${round(tdee, 0)} kcal`,
      `Eiweiß 2 g je kg Körpergewicht, Fett 25 % der Kalorien, Rest Kohlenhydrate`
    ]
  };
}

export type DayKind = 'training' | 'ruhe';
export function goalFor(s: Settings, kind: DayKind): Macro | null {
  if (!s.goals) return null;
  return kind === 'training' ? s.goals.training : s.goals.rest;
}

export function groupByDate(items: MealItem[]): Map<string, MealItem[]> {
  const m = new Map<string, MealItem[]>();
  for (const i of items) { const a = m.get(i.date); if (a) a.push(i); else m.set(i.date, [i]); }
  return m;
}
