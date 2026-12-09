/**
 * Zahlen: Eingabe akzeptiert Komma und Punkt (84,2 = 84.2), Anzeige deutsch.
 * Ein einzelner Punkt oder ein einzelnes Komma ist immer Dezimaltrennzeichen.
 * Sind beide vorhanden, ist das letzte Zeichen das Dezimaltrennzeichen.
 */
export function parseNum(input: unknown): number | null {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/[\s  ']/g, '').replace(/^\+/, '').replace(/−/g, '-');
  if (s === '' || s === '-' ) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma >= 0 && lastDot >= 0) {
    const decSep = lastComma > lastDot ? ',' : '.';
    const thouSep = decSep === ',' ? '.' : ',';
    s = s.split(thouSep).join('').replace(decSep, '.');
  } else if (lastComma >= 0) {
    if ((s.match(/,/g) ?? []).length > 1) return null;
    s = s.replace(',', '.');
  } else if ((s.match(/\./g) ?? []).length > 1) {
    // 1.000.000 → Tausenderpunkte
    if (!/^-?\d{1,3}(\.\d{3})+$/.test(s)) return null;
    s = s.split('.').join('');
  }
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const fmtCache = new Map<string, Intl.NumberFormat>();
export function fmtNum(n: number | null | undefined, maxDec = 1, minDec = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  const key = `${maxDec}|${minDec}`;
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat('de-DE', { maximumFractionDigits: maxDec, minimumFractionDigits: minDec });
    fmtCache.set(key, f);
  }
  return f.format(n);
}

export function fmtSigned(n: number, maxDec = 1): string {
  if (Math.abs(n) < Math.pow(10, -maxDec) / 2) return '±0';
  return (n > 0 ? '+' : '−') + fmtNum(Math.abs(n), maxDec);
}

export function round(n: number, dec = 0): number {
  const f = Math.pow(10, dec);
  return Math.round((n + Number.EPSILON) * f) / f;
}

/** Wert wie gedruckt, z. B. "<0,5", "> 100", "12,3" */
export interface ParsedLabValue { qualifier: '<' | '>' | '='; value: number }
export function parseLabValue(raw: string): ParsedLabValue | null {
  const m = raw.trim().match(/^(<=|>=|<|>|≤|≥)?\s*(.+)$/);
  if (!m) return null;
  const q = m[1];
  const v = parseNum(m[2] ?? '');
  if (v === null) return null;
  const qualifier = q === '<' || q === '<=' || q === '≤' ? '<' : q === '>' || q === '>=' || q === '≥' ? '>' : '=';
  return { qualifier, value: v };
}

export function clamp(n: number, lo: number, hi: number) { return Math.min(hi, Math.max(lo, n)); }

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;
