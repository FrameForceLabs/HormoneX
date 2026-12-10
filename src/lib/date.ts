/**
 * Datums-Hilfen. Tage werden IMMER als lokales Datum "YYYY-MM-DD" gespeichert,
 * nie über toISOString() (das wäre UTC und kippt nachts den Tag).
 * Abstände werden in Kalendertagen gerechnet, nicht in 24-Stunden-Schritten.
 */
export type ISODate = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function localDate(d: Date = new Date()): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function localTime(d: Date = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function isISODate(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function parseDate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12, 0, 0, 0); // Mittag: robust gegen Zeitumstellung
}

/** Datum + Uhrzeit (lokal) als Date */
export function toDateTime(date: ISODate, time = '12:00'): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const [hh, mm] = time.split(':').map(Number) as [number, number];
  return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0);
}

export function addDays(s: ISODate, n: number): ISODate {
  const d = parseDate(s);
  d.setDate(d.getDate() + n); // Kalendertage
  return localDate(d);
}

export function addMonths(s: ISODate, n: number): ISODate {
  const d = parseDate(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return localDate(d);
}

const utcDay = (s: ISODate) => {
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** Ganze Kalendertage von a bis b (b − a), unabhängig von Zeitumstellungen */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round(utcDay(b) - utcDay(a));
}

/** ISO-Wochentag: 1 = Montag … 7 = Sonntag */
export function isoWeekday(s: ISODate): number {
  const g = parseDate(s).getDay();
  return g === 0 ? 7 : g;
}

export function startOfWeek(s: ISODate): ISODate {
  return addDays(s, 1 - isoWeekday(s));
}

export function startOfMonth(s: ISODate): ISODate {
  return s.slice(0, 8) + '01';
}

export function daysInRange(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  const n = diffDays(from, to);
  for (let i = 0; i <= n; i++) out.push(addDays(from, i));
  return out;
}

export function minDate(a: ISODate, b: ISODate) { return a < b ? a : b; }
export function maxDate(a: ISODate, b: ISODate) { return a > b ? a : b; }

const WD_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WD_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MON_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
export const ISO_WD_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** "Mittwoch, 9. Dezember" */
export function fmtLong(s: ISODate, withYear = false): string {
  const d = parseDate(s);
  return `${WD_LONG[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`;
}
/** "09.12.2026" */
export function fmtDate(s: ISODate): string {
  const [y, m, d] = s.split('-');
  return `${d}.${m}.${y}`;
}
/** "9. Dez." */
export function fmtShort(s: ISODate): string {
  const d = parseDate(s);
  return `${d.getDate()}. ${MON_SHORT[d.getMonth()]}`;
}
/** "Mi, 9. Dez." */
export function fmtWdShort(s: ISODate): string {
  const d = parseDate(s);
  return `${WD_SHORT[d.getDay()]}, ${d.getDate()}. ${MON_SHORT[d.getMonth()]}`;
}
export function fmtMonthYear(s: ISODate): string {
  const d = parseDate(s);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** relative Angabe: heute, gestern, vor 3 Tagen, in 2 Tagen */
export function relDays(from: ISODate, today: ISODate): string {
  const n = diffDays(from, today);
  if (n === 0) return 'heute';
  if (n === 1) return 'gestern';
  if (n === -1) return 'morgen';
  if (n > 1) return `vor ${n} Tagen`;
  return `in ${-n} Tagen`;
}

export function fmtDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

export function isValidTime(t: unknown): t is string {
  return typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

/** Zeitpunkt kurz: „heute, 14:32“ · „gestern, 08:10“ · „10.12.2026, 14:32“ (lokale Zeit) */
export function fmtWhen(ts: number | string, today: ISODate): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const day = localDate(d);
  const rel = relDays(day, today);
  return `${rel === 'heute' || rel === 'gestern' ? rel : fmtDate(day)}, ${localTime(d)}`;
}

/** Mit Präposition: „von heute, 14:32“ · „von gestern, 08:10“ · „vom 10.12.2026, 14:32“ */
export function fmtFromWhen(ts: number | string, today: ISODate): string {
  const w = fmtWhen(ts, today);
  if (!w) return '';
  return (w.startsWith('heute') || w.startsWith('gestern') ? 'von ' : 'vom ') + w;
}
