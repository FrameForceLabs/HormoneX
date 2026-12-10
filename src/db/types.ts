import type { ISODate } from '../lib/date';

export type Slot = 'morgens' | 'mittags' | 'abends' | 'nachts';
export const SLOTS: Slot[] = ['morgens', 'mittags', 'abends', 'nachts'];
export const SLOT_LABEL: Record<Slot, string> = { morgens: 'Morgens', mittags: 'Mittags', abends: 'Abends', nachts: 'Nachts' };

export type PhaseType = 'TRT' | 'Blast' | 'Cruise' | 'Pause' | 'Supplements';
export const PHASE_TYPES: PhaseType[] = ['TRT', 'Blast', 'Cruise', 'Pause', 'Supplements'];
export interface Phase { id: string; name: string; type: PhaseType; start: ISODate; end?: ISODate | null; note?: string; createdAt: number }

export type EntryKind = 'substanz' | 'supplement';
export type Route = 'im' | 'sc' | 'oral' | 'transdermal' | 'nasal' | 'sonstige';
export const ROUTES: Route[] = ['im', 'sc', 'oral', 'transdermal', 'nasal', 'sonstige'];
export const ROUTE_LABEL: Record<Route, string> = { im: 'intramuskulär (i.m.)', sc: 'subkutan (s.c.)', oral: 'oral', transdermal: 'transdermal', nasal: 'nasal', sonstige: 'sonstige' };
export const ROUTE_SHORT: Record<Route, string> = { im: 'i.m.', sc: 's.c.', oral: 'oral', transdermal: 'Gel', nasal: 'nasal', sonstige: '–' };
export const isInjection = (r: Route) => r === 'im' || r === 'sc';

export type DoseUnit = 'mg' | 'µg' | 'IE' | 'ml' | 'g' | 'Stück';
export const DOSE_UNITS: DoseUnit[] = ['mg', 'µg', 'IE', 'ml', 'g', 'Stück'];

export type Frequency =
  | { type: 'daily' }
  | { type: 'everyN'; n: number; anchor: ISODate }
  | { type: 'weekdays'; days: number[] } // ISO 1 = Mo … 7 = So
  | { type: 'perWeek'; n: number };

/** Konzentration laut Etikett – nur Dokumentation, HormoneX rechnet damit nichts um */
export type ConcUnit = 'mg/ml' | 'µg/ml' | 'IE/ml';
export const CONC_UNITS: ConcUnit[] = ['mg/ml', 'µg/ml', 'IE/ml'];

export interface Entry {
  id: string; name: string; abbr?: string; kind: EntryKind; category?: string;
  startDate: ISODate; endDate?: ISODate | null; phaseId?: string | null;
  halfLifeDays?: number | null; halfLifeSource?: string; note?: string; createdAt: number;
  concentration?: number | null; concUnit?: ConcUnit | null;
}
/** volumeMl: selbst dokumentiertes Volumen je Einnahme (z. B. von der Spritze abgelesen), keine Umrechnung */
export interface EntryVersion {
  id: string; entryId: string; validFrom: ISODate; dose: number; unit: DoseUnit;
  frequency: Frequency; slots: Slot[]; route: Route; note?: string; createdAt: number;
  volumeMl?: number | null;
}

export type DoseStatus = 'open' | 'taken' | 'skipped';
/** Einnahme. Geplante werden berechnet und erst bei einer Aktion gespeichert. planKey ist eindeutig. */
export interface Dose {
  id: string; entryId: string; planKey: string; plannedDate?: ISODate | null; plannedSlot?: Slot | null;
  date: ISODate; time?: string | null; slot: Slot; status: DoseStatus; amount: number; unit: DoseUnit;
  route: Route; site?: string | null; extra: boolean; note?: string; updatedAt: number;
}

export interface StackItem { name: string; abbr?: string; kind: EntryKind; category?: string; dose: number; unit: DoseUnit; frequency: Frequency; slots: Slot[]; route: Route; volumeMl?: number | null; concentration?: number | null; concUnit?: ConcUnit | null }
export interface Stack { id: string; name: string; items: StackItem[]; createdAt: number }

export type RefType = 'range' | 'lt' | 'gt' | 'none';
export interface LabPlanItem { markerKey: string; name: string; price: number | null }
export interface LabPanel {
  id: string; status: 'geplant' | 'erfasst'; date: ISODate; time?: string | null; lab?: string; fasting?: boolean | null;
  note?: string; plan?: LabPlanItem[]; createdAt: number;
}
export interface LabValue {
  id: string; panelId: string; markerId?: string | null; name: string; raw: string; qualifier: '<' | '>' | '=';
  value: number; unit: string; refType: RefType; refLow?: number | null; refHigh?: number | null; refRaw?: string; createdAt: number;
}
export interface MarkerPrice { markerKey: string; price: number }
export interface CustomMarker { id: string; name: string; unit: string; category: string }
export interface Attachment { id: string; ownerId: string; name: string; mime: string; blob: Blob; createdAt: number }

export type BodyType = 'weight' | 'bodyfat' | 'waist' | 'chest' | 'arm' | 'thigh' | 'calf' | 'hips' | 'neck' | 'shoulders' | 'bp' | 'rhr' | 'sleep' | 'steps' | 'glucose';
export const MEASURE_TYPES: BodyType[] = ['waist', 'chest', 'arm', 'thigh', 'calf', 'hips', 'neck', 'shoulders'];
export const BODY_LABEL: Record<BodyType, string> = {
  weight: 'Gewicht', bodyfat: 'Körperfett', waist: 'Taille', chest: 'Brust', arm: 'Oberarm', thigh: 'Oberschenkel', calf: 'Wade',
  hips: 'Hüfte', neck: 'Nacken', shoulders: 'Schultern', bp: 'Blutdruck', rhr: 'Ruhepuls', sleep: 'Schlaf', steps: 'Schritte', glucose: 'Blutzucker'
};
export const BF_METHODS = ['Caliper', 'BIA-Waage', 'DEXA', 'Maßband (Navy)', 'Schätzung', 'Sonstige'] as const;
/** Messzeitpunkt beim Blutzucker (nur Dokumentation, keine Bewertung) */
export const GLUCOSE_CONTEXT = ['nüchtern', 'vor dem Essen', 'nach dem Essen', 'vor dem Schlafen', 'sonstiger Zeitpunkt'] as const;
/**
 * Körperwert, kanonisch gespeichert: kg, cm, %, mmHg, bpm, Stunden, Schritte, Blutzucker in mg/dL.
 * source: 'health' = aus Apple Health übernommen (sourceApp = App, die den Wert dort eingetragen hat).
 * hkAt: Zeitpunkt, zu dem bestätigt wurde, dass ein in HormoneX erfasster Wert in Apple Health eingetragen ist.
 * extKey: Schlüssel gegen Doppelimporte.
 */
export interface BodyValue {
  id: string; type: BodyType; date: ISODate; time?: string | null; value: number; value2?: number | null; method?: string; note?: string; createdAt: number;
  source?: 'health' | null; sourceApp?: string | null; hkAt?: number | null; extKey?: string | null;
}

export type Scale5 = 1 | 2 | 3 | 4 | 5;
export interface CheckIn {
  id: string; date: ISODate; time?: string | null;
  mood?: Scale5 | null; energy?: Scale5 | null; sleep?: Scale5 | null; libido?: Scale5 | null; irritability?: Scale5 | null;
  acne?: number | null; water?: number | null; hair?: number | null; breast?: number | null; // 0–3
  erMorning?: number | null; erForenoon?: number | null; erEvening?: number | null; erSex?: number | null; // 0–4
  note?: string; createdAt: number;
}

export type Pose = 'vorne' | 'seite' | 'hinten' | 'sonstige';
export interface Photo { id: string; date: ISODate; pose: Pose; blob: Blob; thumb: Blob; note?: string; createdAt: number }
export interface Note { id: string; date: ISODate; text: string; createdAt: number; updatedAt: number }

export type Muscle = 'Brust' | 'Rücken' | 'Schultern' | 'Bizeps' | 'Trizeps' | 'Unterarme' | 'Quadrizeps' | 'Beinbeuger' | 'Gesäß' | 'Waden' | 'Bauch' | 'Nacken' | 'Adduktoren' | 'Ganzkörper';
export const MUSCLES: Muscle[] = ['Brust', 'Rücken', 'Schultern', 'Bizeps', 'Trizeps', 'Unterarme', 'Quadrizeps', 'Beinbeuger', 'Gesäß', 'Waden', 'Bauch', 'Nacken', 'Adduktoren', 'Ganzkörper'];
export type Equipment = 'Langhantel' | 'Kurzhantel' | 'Kabelzug' | 'Maschine' | 'Körpergewicht' | 'Kettlebell' | 'SZ-Stange' | 'Multipresse' | 'Band' | 'Sonstiges';
export const EQUIPMENT: Equipment[] = ['Langhantel', 'Kurzhantel', 'Kabelzug', 'Maschine', 'Körpergewicht', 'Kettlebell', 'SZ-Stange', 'Multipresse', 'Band', 'Sonstiges'];
export interface Exercise { id: string; name: string; muscle: Muscle; secondary?: Muscle[]; equipment: Equipment; custom?: boolean }
export interface PlanExercise { exerciseId: string; sets: number; repsMin: number; repsMax: number; restSec: number }
export interface PlanDay { id: string; name: string; exercises: PlanExercise[] }
export interface Plan { id: string; name: string; days: PlanDay[]; createdAt: number }
export interface Workout {
  id: string; date: ISODate; name: string; planId?: string | null; planDayId?: string | null;
  status: 'aktiv' | 'fertig'; startedAt: number; endedAt?: number | null; restUntil?: number | null; restTotal?: number | null;
  exerciseOrder: string[]; note?: string;
}
export type SetType = 'aufwaermen' | 'arbeit' | 'drop';
export const SET_TYPE_LABEL: Record<SetType, string> = { aufwaermen: 'Aufwärmsatz', arbeit: 'Arbeitssatz', drop: 'Dropsatz' };
export interface WorkSet {
  id: string; workoutId: string; exerciseId: string; order: number; weight: number | null; reps: number | null; rir: number | null;
  type: SetType; done: boolean; completedAt?: number | null;
}
export interface Cardio { id: string; date: ISODate; kind: string; minutes: number; distanceKm?: number | null; kcal?: number | null; avgHr?: number | null; createdAt: number }

export interface Per100 { kcal: number; protein: number; carbs: number; fat: number; fiber?: number | null; sugar?: number | null; salt?: number | null }
export interface Food { id: string; name: string; brand?: string; barcode?: string | null; per100: Per100; servingG?: number | null; source: 'eigen' | 'openfoodfacts' | 'rezept'; favorite: boolean; lastUsed?: number; recipeId?: string | null; createdAt: number }
export interface RecipeItem { foodId: string; name: string; grams: number; per100: Per100 }
export interface Recipe { id: string; name: string; items: RecipeItem[]; totalGrams: number; createdAt: number }
export type Meal = 'fruehstueck' | 'mittag' | 'abend' | 'snack';
export const MEALS: Meal[] = ['fruehstueck', 'mittag', 'abend', 'snack'];
export const MEAL_LABEL: Record<Meal, string> = { fruehstueck: 'Frühstück', mittag: 'Mittagessen', abend: 'Abendessen', snack: 'Snacks' };
export interface MealItem { id: string; date: ISODate; meal: Meal; foodId?: string | null; name: string; grams: number; per100: Per100; createdAt: number }
export interface WaterLog { id: string; date: ISODate; ml: number; createdAt: number }

/** Tageswerte aus Apple Health (z. B. von YAZIO dort eingetragen). Ein Import ersetzt die Werte des Tages. */
export interface HealthDay {
  date: ISODate; kcal?: number | null; protein?: number | null; carbs?: number | null; fat?: number | null;
  sources?: string[]; via: HealthImportVia; importedAt: number;
}
/** Workout aus Apple Health (z. B. von Lyfta dort eingetragen). Nur Anzeige, keine Sätze. */
export interface HealthWorkout {
  id: string; date: ISODate; time?: string | null; activity: string; label: string; minutes: number;
  kcal?: number | null; source?: string | null; importedAt: number;
}
export type HealthImportVia = 'kurzbefehl' | 'export';
/** Kurzbefehle, die auf dem iPhone eingerichtet wurden (bestätigt durch die Person) */
export interface HealthSetup { import: boolean; weight: boolean; bp: boolean; glucose: boolean }
export interface DayType { date: ISODate; type: 'training' | 'ruhe' }
/**
 * Gerätewechsel (iPhone ↔ iPad über eine verschlüsselte Datei). Gilt nur für dieses Gerät:
 * wird nicht ins Backup geschrieben und beim Ersetzen nie überschrieben.
 */
export interface DeviceSync {
  /** Passwort wurde schon einmal festgelegt → danach Feld „aktuelles Passwort“ (Schlüsselbund, Face ID) */
  savedOnce: boolean;
  /** Name im Schlüsselbund (Benutzername im Formular), damit Safari das Passwort zuordnet */
  account: string;
  /** Fotos und Anhänge mitnehmen */
  includeMedia: boolean;
  /** Prüfwert des Passworts (PBKDF2), damit ein Tippfehler auffällt. Kein Klartext. */
  pwCheck: { hash: string; salt: string } | null;
  lastExportAt: number | null;
  lastExportId: string | null;
  lastImportAt: number | null;
  lastImportId: string | null;
  /** exportedAt der zuletzt geladenen Datei (ISO) */
  lastImportFileAt: string | null;
  lastImportFrom: string | null;
  /** Zeitpunkt, zu dem dieses Gerät zuletzt genau dem Stand der Datei entsprach */
  cleanAt: number | null;
}

export interface Macro { kcal: number; protein: number; carbs: number; fat: number }
export interface Settings {
  key: 'app';
  onboarded: boolean; ageConfirmedAt?: number | null;
  modules: { training: boolean; nutrition: boolean; protocol: boolean; health: boolean; lab: boolean; photos: boolean; timeline: boolean; calendar: boolean; notes: boolean };
  checkinExtras: { sideEffects: boolean; erection: boolean };
  units: { weight: 'kg' | 'lb'; length: 'cm' | 'in'; glucose: 'mg/dL' | 'mmol/L' };
  slotTimes: Record<Slot, string>;
  profile: { sex: 'm' | 'w' | null; birthYear: number | null; heightCm: number | null; pal: number };
  goals: { training: Macro; rest: Macro } | null;
  waterGoalMl: number;
  labRangeHint: boolean;
  blurThumbs: boolean;
  pin: { hash: string; salt: string; len?: number } | null;
  lockAfterMin: number;
  restDefaultSec: number; barKg: number; platesKg: number[];
  persisted?: boolean | null;
  lastBackupAt?: number | null;
  health: { setup: HealthSetup; lastImportAt: number | null; lastImportVia: HealthImportVia | null };
  deviceSync: DeviceSync;
  schemaNote?: string;
}
