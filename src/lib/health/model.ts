import type { HealthImportVia } from '../../db/types';
import type { ISODate } from '../date';

/** Normalisierte Daten aus Apple Health – egal ob über Kurzbefehl oder Export-Datei gelesen */
export type HKBodyType = 'weight' | 'bodyfat' | 'bp' | 'glucose' | 'rhr' | 'steps';
export const HK_BODY_TYPES: HKBodyType[] = ['weight', 'bodyfat', 'bp', 'glucose', 'rhr', 'steps'];

/** Kanonische Einheiten wie in HormoneX: kg, %, mmHg, mg/dL, bpm, Schritte (Schritte: ein Wert pro Tag) */
export interface HKBodySample { type: HKBodyType; date: ISODate; time: string | null; value: number; value2?: number | null; app?: string | null }
export interface HKDaySum { date: ISODate; kcal?: number | null; protein?: number | null; carbs?: number | null; fat?: number | null; apps: string[] }
export interface HKWorkoutRec { date: ISODate; time: string | null; activity: string; label: string; minutes: number; kcal: number | null; app: string | null }
export interface HealthBatch { via: HealthImportVia; body: HKBodySample[]; days: HKDaySum[]; workouts: HKWorkoutRec[]; warnings: string[] }

export type ImportCategory = HKBodyType | 'nutrition' | 'workouts';
export const IMPORT_CATEGORIES: ImportCategory[] = ['nutrition', 'workouts', 'weight', 'bodyfat', 'bp', 'glucose', 'rhr', 'steps'];
export const CATEGORY_LABEL: Record<ImportCategory, string> = {
  nutrition: 'Ernährung (Tageswerte)', workouts: 'Workouts', weight: 'Gewicht', bodyfat: 'Körperfett', bp: 'Blutdruck',
  glucose: 'Blutzucker', rhr: 'Ruhepuls', steps: 'Schritte'
};

/** Plausible Bereiche (kanonisch) – nur gegen Lese- und Einheitenfehler, keine Bewertung */
export const HK_LIMITS: Record<HKBodyType, [number, number]> = {
  weight: [20, 400], bodyfat: [2, 70], bp: [60, 260], glucose: [20, 600], rhr: [25, 220], steps: [1, 150000]
};
export const DAY_LIMITS = { kcal: [1, 20000], protein: [0, 1000], carbs: [0, 2000], fat: [0, 1000] } as const;
export type DayKey = keyof typeof DAY_LIMITS;

export const MGDL_PER_MMOL_HK = 18.016;
export const KJ_PER_KCAL = 4.184;

/** Deutsche Bezeichnungen der häufigsten Workout-Arten aus Apple Health */
const ACTIVITY_LABEL: Record<string, string> = {
  TraditionalStrengthTraining: 'Krafttraining', FunctionalStrengthTraining: 'Funktionelles Krafttraining', HighIntensityIntervalTraining: 'HIIT',
  CoreTraining: 'Core-Training', CrossTraining: 'Cross-Training', MixedCardio: 'Gemischtes Cardio', Running: 'Laufen', Walking: 'Gehen',
  Hiking: 'Wandern', Cycling: 'Radfahren', Swimming: 'Schwimmen', Rowing: 'Rudern', Elliptical: 'Crosstrainer', StairClimbing: 'Treppensteigen',
  Stairs: 'Treppen', StepTraining: 'Step-Training', JumpRope: 'Seilspringen', Yoga: 'Yoga', Pilates: 'Pilates', Flexibility: 'Beweglichkeit',
  Cooldown: 'Cool-down', Boxing: 'Boxen', Kickboxing: 'Kickboxen', MartialArts: 'Kampfsport', Dance: 'Tanzen', Climbing: 'Klettern',
  Soccer: 'Fußball', Basketball: 'Basketball', Tennis: 'Tennis', Badminton: 'Badminton', TableTennis: 'Tischtennis', Golf: 'Golf',
  WaterFitness: 'Wasserfitness', Barre: 'Barre', Other: 'Sonstiges'
};
export function activityLabel(activity: string): string {
  const key = activity.replace(/^HKWorkoutActivityType/, '');
  return ACTIVITY_LABEL[key] ?? key.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function round(n: number, dec: number): number {
  const f = 10 ** dec;
  return Math.round(n * f) / f;
}
