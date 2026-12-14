/**
 * Filter für die Transaktionsliste. Dieselben Filter bietet später
 * GET /api/transaktionen?von=…&bis=…&kategorie=…&suche=… im Backend.
 */
import { addDays, startOfDay } from './format';
import { channelOf, inRange, monthRange, type Range } from './stats';
import type { CategoryId, Channel, Transaction, TxKind } from './types';

export type Period = 'monat' | 'vormonat' | '30' | '90' | 'alle';

export interface Filters {
  query: string;
  kind: 'alle' | TxKind;
  channels: Channel[];
  categories: CategoryId[];
  period: Period;
  /** Betrag in Euro (ohne Vorzeichen) */
  min?: number;
  max?: number;
}

export const EMPTY_FILTERS: Filters = { query: '', kind: 'alle', channels: [], categories: [], period: 'alle' };

export const PERIOD_LABEL: Record<Period, string> = {
  monat: 'Dieser Monat',
  vormonat: 'Letzter Monat',
  '30': 'Letzte 30 Tage',
  '90': 'Letzte 90 Tage',
  alle: 'Alles'
};

export function periodRange(p: Period, today: Date): Range | null {
  const t = startOfDay(today);
  switch (p) {
    case 'monat':
      return { from: new Date(t.getFullYear(), t.getMonth(), 1), to: t };
    case 'vormonat':
      return monthRange(new Date(t.getFullYear(), t.getMonth() - 1, 1));
    case '30':
      return { from: addDays(t, -29), to: t };
    case '90':
      return { from: addDays(t, -89), to: t };
    default:
      return null;
  }
}

/** Kleinschreibung + Umlaute vereinfachen, damit „sued“ auch „SÜD“ findet */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export function applyFilters(txs: Transaction[], f: Filters, today: Date, categoryName: (id: CategoryId) => string = (id) => id): Transaction[] {
  const range = periodRange(f.period, today);
  const q = normalize(f.query.trim());
  return txs.filter((t) => {
    if (f.kind !== 'alle' && t.kind !== f.kind) return false;
    if (f.channels.length && !f.channels.includes(channelOf(t))) return false;
    if (f.categories.length && (!t.category || !f.categories.includes(t.category))) return false;
    if (range && !inRange(t, range)) return false;
    const abs = Math.abs(t.amount) / 100;
    if (f.min !== undefined && abs < f.min) return false;
    if (f.max !== undefined && abs > f.max) return false;
    if (q) {
      const hay = normalize(`${t.merchant} ${t.merchantRaw} ${t.note ?? ''} ${t.category ? categoryName(t.category) : ''}`);
      if (!q.split(/\s+/).every((part) => hay.includes(part))) return false;
    }
    return true;
  });
}

export function activeFilterCount(f: Filters): number {
  return (
    (f.kind !== 'alle' ? 1 : 0) +
    f.channels.length +
    f.categories.length +
    (f.period !== 'alle' ? 1 : 0) +
    (f.min !== undefined ? 1 : 0) +
    (f.max !== undefined ? 1 : 0)
  );
}
