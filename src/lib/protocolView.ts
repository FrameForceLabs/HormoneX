import { addDays, diffDays, type ISODate } from './date';
import type { Dose, Entry, EntryVersion } from '../db/types';
import { buildDay, type DayItem } from './schedule';

/**
 * Dokumentiertes Volumen einer Einnahme in ml – HormoneX rechnet nie aus Menge und Konzentration um.
 * Einheit ml: die Menge selbst. Sonst nur, wenn die Version ein Volumen dokumentiert und Menge und Einheit der Einnahme unverändert sind.
 */
export function docVolume(it: Pick<DayItem, 'amount' | 'unit' | 'versionId'>, versionsById: Map<string, EntryVersion>): number | null {
  if (it.unit === 'ml') return it.amount > 0 ? it.amount : null;
  const v = it.versionId ? versionsById.get(it.versionId) : undefined;
  if (!v || !v.volumeMl || !(v.volumeMl > 0)) return null;
  return v.dose === it.amount && v.unit === it.unit ? v.volumeMl : null;
}

/** Nächste offene Plan-Einnahme eines Eintrags ab heute. Zeigt nur den eigenen Plan, empfiehlt nichts. */
export function nextDue(entry: Entry, versions: EntryVersion[], doses: Dose[], today: ISODate, horizon = 120): DayItem | null {
  const input = { entries: [entry], versions, doses: doses.filter((d) => d.entryId === entry.id) };
  for (let i = 0; i <= horizon; i++) {
    const d = addDays(today, i);
    if (entry.endDate && d > entry.endDate) return null;
    const open = buildDay(d, today, input).find((x) => x.status === 'open' && !x.extra);
    if (open) return open;
  }
  return null;
}

/** Zuletzt dokumentierte Injektionsstelle eines Eintrags (nur bestätigte Einnahmen) */
export function lastSiteFor(entryId: string, doses: Dose[]): { site: string; date: ISODate } | null {
  let best: Dose | null = null;
  for (const d of doses) {
    if (d.entryId !== entryId || d.status !== 'taken' || !d.site) continue;
    if (!best || d.date > best.date || (d.date === best.date && (d.time ?? '') > (best.time ?? ''))) best = d;
  }
  return best ? { site: best.site!, date: best.date } : null;
}

/** Aktualität einer Stelle für das Leuchten der Körperkarte: 1 = heute, 0 = vor `span` Tagen oder nie. Reine Darstellung. */
export function siteHeat(last: ISODate | undefined, today: ISODate, span = 28): number {
  if (!last) return 0;
  const age = diffDays(last, today);
  if (age < 0) return 1;
  return Math.max(0, 1 - age / span);
}
