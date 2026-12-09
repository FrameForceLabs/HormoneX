import { round } from './num';

/** e1RM nach Epley; nur für 2–12 Wiederholungen. 1 Wiederholung = Gewicht. */
export function e1rm(weight: number, reps: number): number | null {
  if (!(weight > 0) || !Number.isInteger(reps) || reps < 1) return null;
  if (reps === 1) return weight;
  if (reps > 12) return null;
  return weight * (1 + reps / 30);
}

export type Sex = 'm' | 'w';
/** Grundumsatz nach Mifflin-St Jeor (kcal/Tag) */
export function bmrMifflin(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'm' ? 5 : -161);
}
export const MIFFLIN_FORMULA = 'Grundumsatz = 10 × Gewicht (kg) + 6,25 × Größe (cm) − 5 × Alter (Jahre) + 5 (Mann) bzw. − 161 (Frau)';

export interface FfmiResult { leanKg: number; ffmi: number; normalized: number }
/** FFMI = fettfreie Masse / Größe² ; normalisiert auf 1,80 m: + 6,1 × (1,8 − Größe) */
export function ffmi(weightKg: number, heightCm: number, bodyFatPct: number): FfmiResult | null {
  if (!(weightKg > 0) || !(heightCm > 0) || bodyFatPct < 0 || bodyFatPct >= 100) return null;
  const h = heightCm / 100;
  const leanKg = weightKg * (1 - bodyFatPct / 100);
  const f = leanKg / (h * h);
  return { leanKg, ffmi: f, normalized: f + 6.1 * (1.8 - h) };
}

export const DEFAULT_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
export interface PlateResult { perSide: number[]; achieved: number; remainder: number }
/** Scheibenrechner: gierig von schwer nach leicht, je Seite */
export function plates(target: number, bar = 20, available: number[] = DEFAULT_PLATES): PlateResult | null {
  if (!(target >= bar)) return null;
  let side = round((target - bar) / 2, 4);
  const perSide: number[] = [];
  const sorted = [...available].filter((p) => p > 0).sort((a, b) => b - a);
  for (const p of sorted) {
    while (side + 1e-9 >= p) {
      perSide.push(p);
      side = round(side - p, 4);
    }
  }
  const achieved = bar + 2 * perSide.reduce((a, b) => a + b, 0);
  return { perSide, achieved: round(achieved, 3), remainder: round(target - achieved, 3) };
}

/**
 * Rechenmodell (KEIN Blutspiegel): C(t) = Σ Dᵢ · 0,5^((t − tᵢ) / HWZ)
 * nur aus bestätigten Einnahmen; Aufnahmephase wird nicht abgebildet.
 * t, tᵢ in Millisekunden, HWZ in Tagen.
 */
export function modelAmount(doses: { t: number; amount: number }[], halfLifeDays: number, t: number): number {
  if (!(halfLifeDays > 0)) return 0;
  const hl = halfLifeDays * 86_400_000;
  let sum = 0;
  for (const d of doses) {
    if (d.t <= t) sum += d.amount * Math.pow(0.5, (t - d.t) / hl);
  }
  return sum;
}

/** Gleitender Mittelwert über die letzten n Kalendertage (inkl. heute), Tage mit Werten */
export function rollingMean(points: { date: string; value: number }[], date: string, n: number, diff: (a: string, b: string) => number): number | null {
  const vals = points.filter((p) => { const d = diff(p.date, date); return d >= 0 && d < n; }).map((p) => p.value);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function epleyLabel() { return 'e1RM = Gewicht × (1 + Wiederholungen / 30), gültig für 2–12 Wiederholungen'; }
