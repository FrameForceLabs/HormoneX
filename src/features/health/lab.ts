import type { LabPanel, LabValue } from '../../db/types';
import { MARKER_BY_ID, MARKERS, canConvert, convert, rangeState, type RangeState } from '../../lib/units';

export const markerKey = (v: { markerId?: string | null; name: string }) => v.markerId ?? 'custom:' + v.name.trim().toLowerCase();
export function markerName(key: string, fallback?: string): string {
  if (key.startsWith('custom:')) return fallback ?? key.slice(7);
  return MARKER_BY_ID.get(key)?.name ?? fallback ?? key;
}
export function valueState(v: LabValue): RangeState {
  return rangeState(v.value, v.qualifier, { type: v.refType, low: v.refLow ?? null, high: v.refHigh ?? null });
}

/** Vorheriger Wert desselben Markers (älteres Panel) und Änderung, nur bei gleicher oder sicher umrechenbarer Einheit */
export function previousOf(v: LabValue, panelDate: string, all: LabValue[], panels: Map<string, LabPanel>):
  { prev: LabValue; prevDate: string; delta: number | null; comparable: boolean } | null {
  const key = markerKey(v);
  let best: { prev: LabValue; prevDate: string } | null = null;
  for (const o of all) {
    if (o.id === v.id || markerKey(o) !== key) continue;
    const p = panels.get(o.panelId);
    if (!p || p.status !== 'erfasst' || p.date >= panelDate) continue;
    if (!best || p.date > best.prevDate) best = { prev: o, prevDate: p.date };
  }
  if (!best) return null;
  const comparable = canConvert(v.markerId, best.prev.unit, v.unit);
  const conv = comparable ? convert(v.markerId, best.prev.value, best.prev.unit, v.unit) : null;
  const exact = v.qualifier === '=' && best.prev.qualifier === '=';
  return { ...best, comparable, delta: conv !== null && exact ? v.value - conv : null };
}

export { MARKERS };
