import { MEASURE_TYPES, type BodyType, type Settings } from '../db/types';
import { CM_PER_IN, KG_PER_LB, fmtNum } from './num';

/** 1 mmol/L Glukose entspricht 18,016 mg/dL (molare Masse 180,16 g/mol) */
export const MGDL_PER_MMOL = 18.016;

/** Plausibilitätsgrenzen in kanonischer Einheit (kg, cm, %, mmHg, bpm, h, Schritte, mg/dL). Keine Referenzbereiche. */
export const BODY_LIMITS: Record<BodyType, [number, number]> = {
  weight: [20, 400], bodyfat: [2, 70], waist: [20, 250], chest: [30, 250], arm: [10, 100], thigh: [20, 150], calf: [15, 90], hips: [30, 250], neck: [15, 80], shoulders: [50, 250],
  bp: [60, 260], rhr: [25, 220], sleep: [0, 24], steps: [0, 150000], glucose: [20, 600]
};
/** Grenzen für den unteren Blutdruckwert (mmHg) */
export const BP_DIA_LIMITS: [number, number] = [30, 160];

type UnitPrefs = Pick<Settings, 'units'>;
const isLength = (t: BodyType) => (MEASURE_TYPES as BodyType[]).includes(t);

export function bodyUnit(type: BodyType, s: UnitPrefs): string {
  if (type === 'weight') return s.units.weight;
  if (type === 'bodyfat') return '%';
  if (type === 'bp') return 'mmHg';
  if (type === 'rhr') return 'bpm';
  if (type === 'sleep') return 'h';
  if (type === 'steps') return 'Schritte';
  if (type === 'glucose') return s.units.glucose;
  return s.units.length;
}

/** Kanonischer Wert → Anzeige-Einheit */
export function bodyToDisplay(type: BodyType, v: number, s: UnitPrefs): number {
  if (type === 'weight') return s.units.weight === 'lb' ? v / KG_PER_LB : v;
  if (isLength(type)) return s.units.length === 'in' ? v / CM_PER_IN : v;
  if (type === 'glucose') return s.units.glucose === 'mmol/L' ? v / MGDL_PER_MMOL : v;
  return v;
}

/** Anzeige-Einheit → kanonischer Wert */
export function displayToBody(type: BodyType, v: number, s: UnitPrefs): number {
  if (type === 'weight') return s.units.weight === 'lb' ? v * KG_PER_LB : v;
  if (isLength(type)) return s.units.length === 'in' ? v * CM_PER_IN : v;
  if (type === 'glucose') return s.units.glucose === 'mmol/L' ? v * MGDL_PER_MMOL : v;
  return v;
}

/** Nachkommastellen der Anzeige */
export function bodyDecimals(type: BodyType, s: UnitPrefs): number {
  if (type === 'bp' || type === 'rhr' || type === 'steps') return 0;
  if (type === 'glucose') return s.units.glucose === 'mmol/L' ? 1 : 0;
  return 1;
}

/** Ein Körperwert als Text in der Anzeige-Einheit, z. B. „84,2 kg“ oder „120/80 mmHg“ */
export function fmtBody(type: BodyType, v: number, v2: number | null | undefined, s: UnitPrefs, withUnit = true): string {
  const unit = withUnit ? ` ${bodyUnit(type, s)}` : '';
  if (type === 'bp') return `${fmtNum(v, 0)}/${fmtNum(v2 ?? 0, 0)}${unit}`;
  const dec = bodyDecimals(type, s);
  const minDec = type === 'glucose' && dec === 1 ? 1 : 0;
  return `${fmtNum(bodyToDisplay(type, v, s), dec, minDec)}${unit}`;
}
