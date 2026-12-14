/**
 * Formatierung für Deutschland: Beträge wie „1.234,56 €“, Datumsangaben auf Deutsch.
 * Alle Beträge kommen als Cent (ganze Zahl) herein.
 */

const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const euroRound = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0
});
const percentFmt = new Intl.NumberFormat('de-DE', { style: 'percent', maximumFractionDigits: 0 });

/** Echtes Minuszeichen (U+2212) – sieht in Beträgen sauberer aus als der Bindestrich. */
export const MINUS = '−';

export type SignMode = 'none' | 'auto' | 'always';

/**
 * Formatiert Cent als Euro-Betrag.
 * - sign 'none': immer ohne Vorzeichen (1.234,56 €)
 * - sign 'auto': nur Minus bei negativen Werten
 * - sign 'always': + oder − (für Einnahmen/Ausgaben in Listen)
 */
export function formatEuro(cents: number, opts: { sign?: SignMode; round?: boolean } = {}): string {
  const { sign = 'auto', round = false } = opts;
  const value = Math.abs(cents) / 100;
  const body = (round ? euroRound : euro).format(round ? Math.round(value) : value);
  if (sign === 'none' || cents === 0) return body;
  if (cents < 0) return MINUS + body;
  return sign === 'always' ? '+' + body : body;
}

/** Kompakte Achsen-Beschriftung: 0 €, 500 €, 1.000 € … */
export function formatEuroAxis(cents: number): string {
  return euroRound.format(Math.round(cents / 100));
}

/** 0.123 → „12 %“ */
export function formatPercent(ratio: number): string {
  return percentFmt.format(ratio);
}

// ---------------------------------------------------------------- Datum

const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const MONTHS_LONG = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember'
];
export const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export function weekdayLong(d: Date): string {
  return WEEKDAYS_LONG[d.getDay()]!;
}
export function weekdayShort(d: Date): string {
  return WEEKDAYS_SHORT[d.getDay()]!;
}

/** Datum aus ISO-Text (lokale Zeit) */
export function parseLocal(iso: string): Date {
  // „2026-12-14“ würde sonst als UTC gelesen – wir wollen lokale Zeit.
  return iso.length <= 10 ? new Date(iso + 'T00:00:00') : new Date(iso);
}

/** Datum → „2026-12-14“ (lokal) */
export function isoDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Datum → „2026-12-14T09:41:00“ (lokal, ohne Zeitzone) */
export function isoLocal(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${isoDay(d)}T${hh}:${mm}:${ss}`;
}

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + days);
  return r;
}

/** Ganze Kalendertage zwischen zwei Daten (b − a) */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);
}

/** „Heute“, „Gestern“ oder „Freitag, 11. Dezember“ */
export function formatDayHeading(d: Date, today: Date): string {
  const diff = daysBetween(d, today);
  if (diff === 0) return 'Heute';
  if (diff === 1) return 'Gestern';
  const base = `${weekdayLong(d)}, ${d.getDate()}. ${MONTHS_LONG[d.getMonth()]}`;
  return d.getFullYear() === today.getFullYear() ? base : `${base} ${d.getFullYear()}`;
}

/** „14.12.2026“ */
export function formatDate(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

/** „14. Dez.“ */
export function formatDateShort(d: Date): string {
  return `${d.getDate()}. ${MONTHS_SHORT[d.getMonth()]}.`.replace('Mai.', 'Mai');
}

/** „09:41“ */
export function formatTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** „heute“, „morgen“, „in 3 Tagen“, „vor 2 Tagen“ */
export function formatRelativeDays(target: Date, today: Date): string {
  const diff = daysBetween(today, target);
  if (diff === 0) return 'heute';
  if (diff === 1) return 'morgen';
  if (diff === -1) return 'gestern';
  if (diff > 1) return `in ${diff} Tagen`;
  return `vor ${-diff} Tagen`;
}

/** „gerade eben“, „vor 5 Min.“, „vor 3 Std.“, „gestern, 03:00“ */
export function formatAgo(then: Date, now: Date): string {
  const mins = Math.round((now.getTime() - then.getTime()) / 60_000);
  if (mins < 1) return 'gerade eben';
  if (mins < 60) return `vor ${mins} Min.`;
  const hours = Math.floor(mins / 60);
  if (hours < 12 && daysBetween(then, now) === 0) return `vor ${hours} Std.`;
  const d = daysBetween(then, now);
  if (d === 0) return `heute, ${formatTime(then)}`;
  if (d === 1) return `gestern, ${formatTime(then)}`;
  return `${formatDate(then)}, ${formatTime(then)}`;
}

export function greeting(now: Date): string {
  const h = now.getHours();
  if (h < 5) return 'Gute Nacht';
  if (h < 11) return 'Guten Morgen';
  if (h < 18) return 'Guten Tag';
  return 'Guten Abend';
}

/** Monatsschlüssel „2026-12“ */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthName(d: Date): string {
  return MONTHS_LONG[d.getMonth()]!;
}

export function daysInMonth(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}
