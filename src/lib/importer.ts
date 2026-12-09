import { z } from 'zod';
import { parseLabValue, parseNum } from './num';
import { isISODate } from './date';
import { MARKERS, findUnit } from './units';
import type { BodyType } from '../db/types';

/**
 * Tabellen-Import (CSV/Excel) mit Spaltenzuordnung.
 * Alle Funktionen hier sind rein und getestet; das Schreiben in die Datenbank passiert in der Oberfläche.
 */
export type Cell = string | number | boolean | Date | null | undefined;
export type Grid = Cell[][];

const pad = (n: number) => String(n).padStart(2, '0');
function validYmd(y: number, m: number, d: number): string | null {
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d, 12);
  if (dt.getMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Datum aus Zelle: 2024-03-01, 01.03.2024, 1.3.24, 01/03/2024 (Tag zuerst), Excel-Datum oder -Seriennummer */
export function parseImportDate(v: Cell): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return null;
    // Tabellen-Bibliotheken liefern Kalenderdaten als UTC-Mitternacht
    return validYmd(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  }
  if (typeof v === 'number') {
    // Excel-Seriennummer (1900-System), plausibler Bereich 1950–2150
    if (v > 18264 && v < 91311) {
      const ms = Math.round((Math.floor(v) - 25569) * 86_400_000);
      const d = new Date(ms);
      return validYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    }
    return null;
  }
  if (typeof v !== 'string') return null;
  const s = v.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(s);
  if (m) return validYmd(+m[1]!, +m[2]!, +m[3]!);
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})(?:[ ,T].*)?$/.exec(s);
  if (m) {
    let y = +m[3]!;
    if (m[3]!.length === 2) y += y >= 70 ? 1900 : 2000;
    return validYmd(y, +m[2]!, +m[1]!);
  }
  return null;
}

/** Uhrzeit aus Zelle oder aus einem Datum-mit-Zeit-Text */
export function parseImportTime(v: Cell): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) {
    const h = v.getUTCHours(); const mi = v.getUTCMinutes();
    return h === 0 && mi === 0 ? null : `${pad(h)}:${pad(mi)}`;
  }
  if (typeof v === 'number' && v >= 0 && v < 1) {
    const total = Math.round(v * 1440);
    return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`;
  }
  const m = /(?:^|[ T])(\d{1,2})[:.](\d{2})(?::\d{2})?(?:\s*Uhr)?$/i.exec(String(v).trim());
  if (!m) return null;
  const h = +m[1]!; const mi = +m[2]!;
  return h < 24 && mi < 60 ? `${pad(h)}:${pad(mi)}` : null;
}

export function cellText(v: Cell): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return parseImportDate(v) ?? '';
  return String(v).trim();
}

export function cellNum(v: Cell): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  return parseNum(v.replace(/\s*(kg|lb|lbs|cm|in|%|mmhg|bpm)$/i, ''));
}

/** Referenz wie gedruckt: "8,64 – 29,0", "< 5,0", "> 30" oder "bis 5" */
export function parseRefText(raw: string): { refType: 'range' | 'lt' | 'gt' | 'none'; refLow: number | null; refHigh: number | null } {
  const s = raw.trim().replace(/\s+/g, ' ');
  if (!s) return { refType: 'none', refLow: null, refHigh: null };
  let m = /^(?:<|≤|<=|bis|kleiner als)\s*([\d.,]+)$/i.exec(s);
  if (m) { const n = parseNum(m[1]!); return n === null ? none() : { refType: 'lt', refLow: null, refHigh: n }; }
  m = /^(?:>|≥|>=|ab|größer als)\s*([\d.,]+)$/i.exec(s);
  if (m) { const n = parseNum(m[1]!); return n === null ? none() : { refType: 'gt', refLow: n, refHigh: null }; }
  m = /^([\d.,]+)\s*(?:-|–|—|bis)\s*([\d.,]+)$/i.exec(s);
  if (m) {
    const a = parseNum(m[1]!); const b = parseNum(m[2]!);
    if (a !== null && b !== null && a <= b) return { refType: 'range', refLow: a, refHigh: b };
  }
  return none();
}
const none = () => ({ refType: 'none' as const, refLow: null, refHigh: null });

export function matchMarker(name: string): string | null {
  const n = name.trim().toLowerCase();
  if (!n) return null;
  for (const m of MARKERS) {
    if (m.name.toLowerCase() === n || m.short?.toLowerCase() === n || m.id === n) return m.id;
  }
  return null;
}

/** Erste Zeile als Überschriften; leere Zeilen entfernt */
export function splitHeader(grid: Grid, hasHeader: boolean): { headers: string[]; rows: Grid } {
  const clean = grid.filter((r) => r.some((c) => cellText(c) !== ''));
  const width = Math.max(0, ...clean.map((r) => r.length));
  if (!hasHeader) return { headers: Array.from({ length: width }, (_, i) => `Spalte ${i + 1}`), rows: clean };
  const [h, ...rows] = clean;
  return { headers: Array.from({ length: width }, (_, i) => cellText(h?.[i]) || `Spalte ${i + 1}`), rows };
}

/** Spalte anhand typischer Überschriften vorschlagen */
export function guessColumn(headers: string[], words: string[]): number {
  const lower = headers.map((h) => h.toLowerCase());
  for (const w of words) {
    const i = lower.findIndex((h) => h === w);
    if (i >= 0) return i;
  }
  for (const w of words) {
    const i = lower.findIndex((h) => h.includes(w));
    if (i >= 0) return i;
  }
  return -1;
}

export interface RowError { row: number; message: string }

// ---------- Körperwerte ----------
export interface BodyMapping { date: number; time: number; value: number; value2: number; note: number }
export interface BodyImportRow { date: string; time: string | null; value: number; value2: number | null; note?: string }

const BODY_LIMITS: Record<BodyType, [number, number]> = {
  weight: [20, 400], bodyfat: [2, 70], waist: [20, 250], chest: [30, 250], arm: [10, 100], thigh: [20, 150], calf: [15, 90], hips: [30, 250], neck: [15, 80], shoulders: [50, 250],
  bp: [60, 260], rhr: [25, 220], sleep: [0, 24], steps: [0, 150000]
};

/**
 * Zeilen in kanonische Körperwerte übersetzen (kg, cm). factor rechnet die Datei-Einheit um
 * (z. B. lb → kg: 0,45359237). Grenzen gelten nach der Umrechnung.
 */
export function buildBodyRows(rows: Grid, map: BodyMapping, type: BodyType, factor = 1, today?: string): { ok: (BodyImportRow & { line: number })[]; errors: RowError[] } {
  const ok: (BodyImportRow & { line: number })[] = [];
  const errors: RowError[] = [];
  const [lo, hi] = BODY_LIMITS[type];
  const schema = z.object({
    date: z.string().refine(isISODate, 'Datum nicht erkannt').refine((d) => !today || d <= today, 'Datum liegt in der Zukunft'),
    time: z.string().nullable(),
    value: z.number().min(lo, `Wert unter ${lo}`).max(hi, `Wert über ${hi}`),
    value2: z.number().min(30).max(200).nullable(),
    note: z.string().max(500).optional()
  });
  rows.forEach((r, i) => {
    const dateCell = map.date >= 0 ? r[map.date] : null;
    const raw = map.value >= 0 ? cellNum(r[map.value]) : null;
    const raw2 = map.value2 >= 0 ? cellNum(r[map.value2]) : null;
    const cand = {
      date: parseImportDate(dateCell) ?? '',
      time: (map.time >= 0 ? parseImportTime(r[map.time]) : null) ?? parseImportTime(dateCell),
      value: raw === null ? NaN : Math.round(raw * factor * 100) / 100,
      value2: type === 'bp' ? raw2 : null,
      note: map.note >= 0 ? cellText(r[map.note]) || undefined : undefined
    };
    if (Number.isNaN(cand.value)) { errors.push({ row: i + 1, message: 'Kein Zahlenwert' }); return; }
    if (type === 'bp' && cand.value2 === null) { errors.push({ row: i + 1, message: 'Unterer Blutdruckwert fehlt' }); return; }
    const p = schema.safeParse(cand);
    if (!p.success) { errors.push({ row: i + 1, message: p.error.issues[0]?.message ?? 'Ungültig' }); return; }
    ok.push({ ...p.data, line: i + 1 });
  });
  return { ok, errors };
}

// ---------- Laborwerte ----------
export interface LabMapping { date: number; name: number; value: number; unit: number; ref: number; lab: number }
export interface LabImportRow { date: string; name: string; markerId: string | null; raw: string; qualifier: '<' | '>' | '='; value: number; unit: string; refRaw: string; refType: 'range' | 'lt' | 'gt' | 'none'; refLow: number | null; refHigh: number | null; lab: string }

export function buildLabRows(rows: Grid, map: LabMapping, today?: string): { ok: (LabImportRow & { line: number })[]; errors: RowError[] } {
  const ok: (LabImportRow & { line: number })[] = [];
  const errors: RowError[] = [];
  rows.forEach((r, i) => {
    const line = i + 1;
    const date = parseImportDate(map.date >= 0 ? r[map.date] : null);
    if (!date) { errors.push({ row: line, message: 'Datum nicht erkannt' }); return; }
    if (today && date > today) { errors.push({ row: line, message: 'Datum liegt in der Zukunft' }); return; }
    const name = cellText(map.name >= 0 ? r[map.name] : null);
    if (!name) { errors.push({ row: line, message: 'Marker fehlt' }); return; }
    const rawCell = map.value >= 0 ? r[map.value] : null;
    const raw = typeof rawCell === 'number' ? String(rawCell).replace('.', ',') : cellText(rawCell);
    const pv = parseLabValue(raw);
    if (!pv) { errors.push({ row: line, message: 'Wert nicht erkannt' }); return; }
    const unit = cellText(map.unit >= 0 ? r[map.unit] : null);
    if (!unit) { errors.push({ row: line, message: 'Einheit fehlt' }); return; }
    const markerId = matchMarker(name);
    const m = markerId ? MARKERS.find((x) => x.id === markerId) : undefined;
    const knownUnit = m ? findUnit(m, unit) : null;
    const refRaw = cellText(map.ref >= 0 ? r[map.ref] : null);
    const ref = parseRefText(refRaw);
    ok.push({
      line, date, name: m && knownUnit ? m.name : name, markerId: knownUnit ? markerId : null, raw, qualifier: pv.qualifier, value: pv.value,
      unit: knownUnit?.unit ?? unit, refRaw, ...ref, lab: cellText(map.lab >= 0 ? r[map.lab] : null)
    });
  });
  return { ok, errors };
}
