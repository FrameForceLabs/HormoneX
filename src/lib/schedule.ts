import { addDays, diffDays, isoWeekday, type ISODate } from './date';
import type { Dose, DoseStatus, DoseUnit, Entry, EntryVersion, Frequency, Route, Slot } from '../db/types';
import { SLOTS } from '../db/types';

/** Verteilung für "X-mal pro Woche": gleichmäßig ab Montag (ISO-Wochentage) */
export function perWeekDays(n: number): number[] {
  const k = Math.max(1, Math.min(7, Math.round(n)));
  return Array.from({ length: k }, (_, i) => Math.floor((i * 7) / k) + 1);
}

export function matchesFrequency(f: Frequency, date: ISODate): boolean {
  switch (f.type) {
    case 'daily': return true;
    case 'everyN': {
      const d = diffDays(f.anchor, date);
      return d >= 0 && d % Math.max(1, f.n) === 0;
    }
    case 'weekdays': return f.days.includes(isoWeekday(date));
    case 'perWeek': return perWeekDays(f.n).includes(isoWeekday(date));
  }
}

const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export function frequencyLabel(f: Frequency): string {
  switch (f.type) {
    case 'daily': return 'täglich';
    case 'everyN': return f.n === 1 ? 'täglich' : `alle ${f.n} Tage`;
    case 'weekdays': return [...f.days].sort().map((d) => WD[d - 1]).join(', ');
    case 'perWeek': return `${f.n}× pro Woche (${perWeekDays(f.n).map((d) => WD[d - 1]).join(', ')})`;
  }
}

/** Gültige Version zu einem Datum (jüngste mit gültigAb ≤ Datum) */
export function versionAt(versions: EntryVersion[], date: ISODate): EntryVersion | null {
  let best: EntryVersion | null = null;
  for (const v of versions) {
    if (v.validFrom <= date && (!best || v.validFrom > best.validFrom || (v.validFrom === best.validFrom && v.createdAt > best.createdAt))) best = v;
  }
  return best;
}

export function isEntryActive(e: Entry, date: ISODate): boolean {
  return e.startDate <= date && (!e.endDate || date <= e.endDate);
}

export const planKey = (entryId: string, date: ISODate, slot: Slot) => `${entryId}|${date}|${slot}`;

export type DayStatus = DoseStatus | 'unconfirmed';
export interface DayItem {
  key: string; // planKey oder extra-ID
  entryId: string; versionId: string | null; name: string; abbr?: string;
  plannedDate: ISODate | null; plannedSlot: Slot | null;
  date: ISODate; slot: Slot; time: string | null; amount: number; unit: DoseUnit; route: Route;
  status: DoseStatus; display: DayStatus; site: string | null; extra: boolean; stored: Dose | null; note?: string;
}

export interface PlanInput { entries: Entry[]; versions: EntryVersion[]; doses: Dose[] }

export function groupVersions(versions: EntryVersion[]): Map<string, EntryVersion[]> {
  const m = new Map<string, EntryVersion[]>();
  for (const v of versions) {
    const arr = m.get(v.entryId);
    if (arr) arr.push(v); else m.set(v.entryId, [v]);
  }
  return m;
}

/** Berechnete (nicht gespeicherte) Plan-Einnahmen eines Tages */
export function plannedFor(date: ISODate, entries: Entry[], byEntry: Map<string, EntryVersion[]>): Omit<DayItem, 'status' | 'display' | 'site' | 'stored'>[] {
  const out: Omit<DayItem, 'status' | 'display' | 'site' | 'stored'>[] = [];
  for (const e of entries) {
    if (!isEntryActive(e, date)) continue;
    const v = versionAt(byEntry.get(e.id) ?? [], date);
    if (!v || !(v.dose > 0) || !matchesFrequency(v.frequency, date)) continue;
    for (const slot of v.slots) {
      out.push({
        key: planKey(e.id, date, slot), entryId: e.id, versionId: v.id, name: e.name, abbr: e.abbr,
        plannedDate: date, plannedSlot: slot, date, slot, time: null, amount: v.dose, unit: v.unit, route: v.route, extra: false
      });
    }
  }
  return out;
}

/**
 * Tagesansicht: Plan + gespeicherte Einnahmen. Gespeicherte überschreiben den Plan (gleicher planKey).
 * Vergangene offene Einträge erscheinen als "unbestätigt" – nie als genommen.
 */
export function buildDay(date: ISODate, today: ISODate, input: PlanInput, byEntry = groupVersions(input.versions)): DayItem[] {
  const entryById = new Map(input.entries.map((e) => [e.id, e]));
  const storedByKey = new Map(input.doses.map((d) => [d.planKey, d]));
  const items: DayItem[] = [];
  const seen = new Set<string>();
  const finalize = (it: Omit<DayItem, 'display'>): DayItem => ({
    ...it,
    display: it.status === 'open' && it.date < today ? 'unconfirmed' : it.status
  });

  for (const p of plannedFor(date, input.entries, byEntry)) {
    const s = storedByKey.get(p.key);
    seen.add(p.key);
    if (s) {
      if (s.date !== date) continue; // an anderen Tag verschoben
      items.push(finalize({ ...p, slot: s.slot, time: s.time ?? null, amount: s.amount, unit: s.unit, route: s.route, status: s.status, site: s.site ?? null, stored: s, note: s.note }));
    } else {
      items.push(finalize({ ...p, status: 'open', site: null, stored: null }));
    }
  }
  // gespeicherte Einnahmen dieses Tages, die nicht aus dem heutigen Plan stammen (Einzeldosen, verschobene)
  for (const s of input.doses) {
    if (s.date !== date || seen.has(s.planKey)) continue;
    const e = entryById.get(s.entryId);
    // Plan-Einnahme, deren Plan nicht mehr existiert, aber bestätigt wurde: anzeigen; offene ohne Plan: weglassen
    if (!s.extra && s.status === 'open' && s.plannedDate === date) continue;
    items.push(finalize({
      key: s.planKey, entryId: s.entryId, versionId: null, name: e?.name ?? 'Gelöschter Eintrag', abbr: e?.abbr,
      plannedDate: s.plannedDate ?? null, plannedSlot: s.plannedSlot ?? null, date: s.date, slot: s.slot, time: s.time ?? null,
      amount: s.amount, unit: s.unit, route: s.route, status: s.status, site: s.site ?? null, extra: s.extra, stored: s, note: s.note
    }));
  }
  const slotIdx = (s: Slot) => SLOTS.indexOf(s);
  items.sort((a, b) => slotIdx(a.slot) - slotIdx(b.slot) || (a.time ?? '').localeCompare(b.time ?? '') || a.name.localeCompare(b.name, 'de'));
  return items;
}

export function buildRange(from: ISODate, to: ISODate, today: ISODate, input: PlanInput): Map<ISODate, DayItem[]> {
  const byEntry = groupVersions(input.versions);
  const dosesByDate = new Map<ISODate, Dose[]>();
  for (const d of input.doses) {
    const arr = dosesByDate.get(d.date);
    if (arr) arr.push(d); else dosesByDate.set(d.date, [d]);
  }
  // verschobene Einnahmen müssen am Ursprungstag ausgeblendet werden → alle Dosen mit plannedDate im Bereich mitgeben
  const out = new Map<ISODate, DayItem[]>();
  const n = diffDays(from, to);
  for (let i = 0; i <= n; i++) {
    const d = addDays(from, i);
    const rel = input.doses.filter((x) => x.date === d || x.plannedDate === d);
    out.set(d, buildDay(d, today, { entries: input.entries, versions: input.versions, doses: rel }, byEntry));
  }
  return out;
}

export interface Adherence { taken: number; skipped: number; open: number; unconfirmed: number; total: number }
export function adherence(items: DayItem[]): Adherence {
  const a: Adherence = { taken: 0, skipped: 0, open: 0, unconfirmed: 0, total: items.length };
  for (const it of items) {
    if (it.display === 'taken') a.taken++;
    else if (it.display === 'skipped') a.skipped++;
    else if (it.display === 'unconfirmed') a.unconfirmed++;
    else a.open++;
  }
  return a;
}

/** Wochensummen je Eintrag UND Einheit; verschiedene Einheiten werden nie addiert */
export interface WeeklySum { entryId: string; name: string; unit: DoseUnit; planned: number; taken: number }
export function weeklySums(days: Map<ISODate, DayItem[]>): WeeklySum[] {
  const m = new Map<string, WeeklySum>();
  for (const items of days.values()) {
    for (const it of items) {
      const k = `${it.entryId}|${it.unit}`;
      let s = m.get(k);
      if (!s) { s = { entryId: it.entryId, name: it.name, unit: it.unit, planned: 0, taken: 0 }; m.set(k, s); }
      if (!it.extra) s.planned += it.amount;
      if (it.status === 'taken') s.taken += it.amount;
    }
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

export const STATUS_LABEL: Record<DayStatus, string> = { open: 'offen', taken: 'genommen', skipped: 'ausgelassen', unconfirmed: 'unbestätigt' };
