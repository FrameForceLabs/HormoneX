import { CM_PER_IN, KG_PER_LB, fmtNum } from './num';
import type { Settings } from '../db/types';

/** Gewicht/Länge werden kanonisch in kg/cm gespeichert und je nach Einstellung angezeigt. */
export function wUnit(s: Settings) { return s.units.weight; }
export function lUnit(s: Settings) { return s.units.length; }
export function kgToDisplay(kg: number, s: Settings) { return s.units.weight === 'lb' ? kg / KG_PER_LB : kg; }
export function displayToKg(v: number, s: Settings) { return s.units.weight === 'lb' ? v * KG_PER_LB : v; }
export function cmToDisplay(cm: number, s: Settings) { return s.units.length === 'in' ? cm / CM_PER_IN : cm; }
export function displayToCm(v: number, s: Settings) { return s.units.length === 'in' ? v * CM_PER_IN : v; }
export function fmtKg(kg: number | null | undefined, s: Settings, dec = 1) {
  if (kg === null || kg === undefined) return '–';
  return `${fmtNum(kgToDisplay(kg, s), dec)} ${s.units.weight}`;
}
export function fmtCm(cm: number | null | undefined, s: Settings, dec = 1) {
  if (cm === null || cm === undefined) return '–';
  return `${fmtNum(cmToDisplay(cm, s), dec)} ${s.units.length}`;
}
export function ageFrom(s: Settings): number | null {
  return s.profile.birthYear ? new Date().getFullYear() - s.profile.birthYear : null;
}
