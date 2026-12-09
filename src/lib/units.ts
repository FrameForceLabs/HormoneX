/**
 * Laborwerte: Marker-Katalog mit sicheren Einheiten-Umrechnungen.
 * WICHTIG: Hier stehen bewusst KEINE Referenzbereiche. Bereiche gehören zu Labor,
 * Marker und Einheit und werden nur so erfasst, wie sie auf dem Befund stehen.
 *
 * Jede Einheit hat einen Faktor k = "Einheiten pro Basis-Einheit".
 * Umrechnung u1 → u2:  v2 = v1 / k1 · k2   (sichtbarer Faktor: k2 / k1)
 * Nichtlineare Umrechnungen (HbA1c) haben eigene Funktionen.
 */
export type MarkerCategory =
  | 'Hormone' | 'Blutbild' | 'Lipide' | 'Leber' | 'Niere' | 'Stoffwechsel'
  | 'Schilddrüse' | 'Vitamine & Mineralien' | 'Herz & Gefäße' | 'Sonstige';

export interface UnitDef {
  unit: string;
  k?: number; // linear: Einheiten pro Basis
  toBase?: (v: number) => number; // nichtlinear
  fromBase?: (v: number) => number;
  formula?: string; // Anzeige der nichtlinearen Formel (von Basis zu dieser Einheit)
  dec: number; // Anzeigedezimalen
}

export interface MarkerDef {
  id: string;
  name: string;
  short?: string;
  category: MarkerCategory;
  units: UnitDef[]; // units[0] = Basis
  aliases?: Record<string, string>; // gleichwertige Schreibweisen → Einheit
  note?: string;
}

const lin = (unit: string, k: number, dec: number): UnitDef => ({ unit, k, dec });

export const MARKERS: MarkerDef[] = [
  // Hormone
  { id: 'testo', name: 'Testosteron gesamt', short: 'TT', category: 'Hormone',
    units: [lin('nmol/L', 1, 1), lin('ng/dL', 28.84, 1), lin('ng/mL', 0.2884, 2)] },
  { id: 'ftesto', name: 'Freies Testosteron', short: 'FT', category: 'Hormone',
    units: [lin('pmol/L', 1, 0), lin('pg/mL', 1 / 3.467, 1), lin('ng/dL', 1 / 34.67, 2), lin('nmol/L', 0.001, 3)] },
  { id: 'e2', name: 'Östradiol', short: 'E2', category: 'Hormone',
    units: [lin('pg/mL', 1, 1), lin('pmol/L', 3.671, 1)], aliases: { 'ng/l': 'pg/mL' } },
  { id: 'shbg', name: 'SHBG', category: 'Hormone', units: [lin('nmol/L', 1, 1)] },
  { id: 'lh', name: 'LH', category: 'Hormone', units: [lin('IU/L', 1, 1)], aliases: { 'miu/ml': 'IU/L', 'u/l': 'IU/L', 'mu/ml': 'IU/L' } },
  { id: 'fsh', name: 'FSH', category: 'Hormone', units: [lin('IU/L', 1, 1)], aliases: { 'miu/ml': 'IU/L', 'u/l': 'IU/L', 'mu/ml': 'IU/L' } },
  { id: 'prl', name: 'Prolaktin', category: 'Hormone', units: [lin('ng/mL', 1, 1)], aliases: { 'µg/l': 'ng/mL' },
    note: 'Umrechnung in mIU/L hängt vom Test-Standard ab und wird deshalb nicht angeboten.' },
  { id: 'dht', name: 'Dihydrotestosteron', short: 'DHT', category: 'Hormone',
    units: [lin('ng/dL', 1, 1), lin('pg/mL', 10, 0), lin('nmol/L', 0.03443, 2)] },
  { id: 'prog', name: 'Progesteron', category: 'Hormone', units: [lin('ng/mL', 1, 2), lin('nmol/L', 3.18, 2)] },
  { id: 'dheas', name: 'DHEA-S', category: 'Hormone', units: [lin('µg/dL', 1, 0), lin('µmol/L', 0.02714, 2)] },
  { id: 'cortisol', name: 'Cortisol', category: 'Hormone', units: [lin('µg/dL', 1, 1), lin('nmol/L', 27.59, 0)] },
  { id: 'igf1', name: 'IGF-1', category: 'Hormone', units: [lin('ng/mL', 1, 0), lin('nmol/L', 0.1307, 1)], aliases: { 'µg/l': 'ng/mL' } },
  { id: 'psa', name: 'PSA gesamt', category: 'Hormone', units: [lin('ng/mL', 1, 2)], aliases: { 'µg/l': 'ng/mL' } },
  // Blutbild
  { id: 'hkt', name: 'Hämatokrit', short: 'HKT', category: 'Blutbild', units: [lin('%', 1, 1), lin('L/L', 0.01, 3)] },
  { id: 'hb', name: 'Hämoglobin', short: 'Hb', category: 'Blutbild', units: [lin('g/dL', 1, 1), lin('g/L', 10, 0), lin('mmol/L', 0.6206, 1)] },
  { id: 'ery', name: 'Erythrozyten', category: 'Blutbild', units: [lin('/pL', 1, 2)], aliases: { 'mio/µl': '/pL', 't/l': '/pL', '10^12/l': '/pL' } },
  { id: 'leuko', name: 'Leukozyten', category: 'Blutbild', units: [lin('/nL', 1, 1)], aliases: { 'g/l': '/nL', '10^9/l': '/nL', 'tsd/µl': '/nL' } },
  { id: 'thrombo', name: 'Thrombozyten', category: 'Blutbild', units: [lin('/nL', 1, 0)], aliases: { 'g/l': '/nL', '10^9/l': '/nL', 'tsd/µl': '/nL' } },
  { id: 'ferritin', name: 'Ferritin', category: 'Blutbild', units: [lin('ng/mL', 1, 0)], aliases: { 'µg/l': 'ng/mL' } },
  // Lipide
  { id: 'chol', name: 'Gesamtcholesterin', category: 'Lipide', units: [lin('mmol/L', 1, 2), lin('mg/dL', 38.67, 0)] },
  { id: 'ldl', name: 'LDL-Cholesterin', short: 'LDL', category: 'Lipide', units: [lin('mmol/L', 1, 2), lin('mg/dL', 38.67, 0)] },
  { id: 'hdl', name: 'HDL-Cholesterin', short: 'HDL', category: 'Lipide', units: [lin('mmol/L', 1, 2), lin('mg/dL', 38.67, 0)] },
  { id: 'tg', name: 'Triglyceride', short: 'TG', category: 'Lipide', units: [lin('mmol/L', 1, 2), lin('mg/dL', 88.57, 0)] },
  { id: 'lpa', name: 'Lipoprotein(a)', short: 'Lp(a)', category: 'Lipide', units: [lin('nmol/L', 1, 0)],
    note: 'mg/dL und nmol/L sind bei Lp(a) nicht sicher umrechenbar; bitte immer in derselben Einheit vergleichen.' },
  { id: 'apob', name: 'Apolipoprotein B', short: 'ApoB', category: 'Lipide', units: [lin('mg/dL', 1, 0), lin('g/L', 0.01, 2)] },
  // Leber
  { id: 'alt', name: 'ALT (GPT)', category: 'Leber', units: [lin('U/L', 1, 0), lin('µkat/L', 1 / 60, 2)] },
  { id: 'ast', name: 'AST (GOT)', category: 'Leber', units: [lin('U/L', 1, 0), lin('µkat/L', 1 / 60, 2)] },
  { id: 'ggt', name: 'GGT', category: 'Leber', units: [lin('U/L', 1, 0), lin('µkat/L', 1 / 60, 2)] },
  { id: 'bili', name: 'Bilirubin gesamt', category: 'Leber', units: [lin('mg/dL', 1, 2), lin('µmol/L', 17.1, 1)] },
  { id: 'albumin', name: 'Albumin', category: 'Leber', units: [lin('g/dL', 1, 1), lin('g/L', 10, 0)] },
  // Niere
  { id: 'krea', name: 'Kreatinin', category: 'Niere', units: [lin('mg/dL', 1, 2), lin('µmol/L', 88.42, 0)] },
  { id: 'egfr', name: 'eGFR', category: 'Niere', units: [lin('mL/min/1,73m²', 1, 0)], aliases: { 'ml/min': 'mL/min/1,73m²', 'ml/min/1.73m²': 'mL/min/1,73m²' } },
  { id: 'harnstoff', name: 'Harnstoff', category: 'Niere', units: [lin('mg/dL', 1, 0), lin('mmol/L', 0.1665, 1)] },
  { id: 'uric', name: 'Harnsäure', category: 'Niere', units: [lin('mg/dL', 1, 1), lin('µmol/L', 59.48, 0)] },
  { id: 'kalium', name: 'Kalium', category: 'Niere', units: [lin('mmol/L', 1, 1)], aliases: { 'meq/l': 'mmol/L' } },
  { id: 'natrium', name: 'Natrium', category: 'Niere', units: [lin('mmol/L', 1, 0)], aliases: { 'meq/l': 'mmol/L' } },
  // Stoffwechsel
  { id: 'glu', name: 'Glukose nüchtern', category: 'Stoffwechsel', units: [lin('mmol/L', 1, 1), lin('mg/dL', 18.016, 0)] },
  { id: 'hba1c', name: 'HbA1c', category: 'Stoffwechsel', units: [
      { unit: '%', k: 1, dec: 1 },
      { unit: 'mmol/mol', toBase: (v) => v / 10.929 + 2.15, fromBase: (v) => (v - 2.15) * 10.929, formula: '(% − 2,15) × 10,929', dec: 0 }
    ] },
  { id: 'insulin', name: 'Insulin nüchtern', category: 'Stoffwechsel', units: [lin('µU/mL', 1, 1)], aliases: { 'mu/l': 'µU/mL', 'µiu/ml': 'µU/mL' } },
  { id: 'ck', name: 'Kreatinkinase (CK)', category: 'Stoffwechsel', units: [lin('U/L', 1, 0), lin('µkat/L', 1 / 60, 2)] },
  // Schilddrüse
  { id: 'tsh', name: 'TSH', category: 'Schilddrüse', units: [lin('mU/L', 1, 2)], aliases: { 'µiu/ml': 'mU/L', 'miu/l': 'mU/L', 'µu/ml': 'mU/L' } },
  { id: 'ft4', name: 'fT4', category: 'Schilddrüse', units: [lin('ng/dL', 1, 2), lin('pmol/L', 12.87, 1)] },
  { id: 'ft3', name: 'fT3', category: 'Schilddrüse', units: [lin('pg/mL', 1, 2), lin('pmol/L', 1.536, 1)] },
  // Vitamine & Mineralien
  { id: 'vitd', name: '25-OH-Vitamin D', category: 'Vitamine & Mineralien', units: [lin('ng/mL', 1, 1), lin('nmol/L', 2.496, 1)], aliases: { 'µg/l': 'ng/mL' } },
  { id: 'b12', name: 'Vitamin B12', category: 'Vitamine & Mineralien', units: [lin('pg/mL', 1, 0), lin('pmol/L', 0.7378, 0)], aliases: { 'ng/l': 'pg/mL' } },
  { id: 'mg', name: 'Magnesium', category: 'Vitamine & Mineralien', units: [lin('mmol/L', 1, 2), lin('mg/dL', 2.431, 2)] },
  { id: 'zink', name: 'Zink', category: 'Vitamine & Mineralien', units: [lin('µg/dL', 1, 0), lin('µmol/L', 0.153, 1)] },
  // Herz & Gefäße
  { id: 'hcy', name: 'Homocystein', category: 'Herz & Gefäße', units: [lin('µmol/L', 1, 1)] },
  { id: 'crp', name: 'CRP (hochsensitiv)', short: 'hsCRP', category: 'Herz & Gefäße', units: [lin('mg/L', 1, 1), lin('mg/dL', 0.1, 2)] }
];

export const MARKER_BY_ID = new Map(MARKERS.map((m) => [m.id, m]));

export function normUnitKey(u: string): string {
  return u.trim().toLowerCase().replace(/μ/g, 'µ').replace(/^u(?=[a-z])/, 'µ').replace(/\s+/g, '').replace(/,/g, '.');
}

/** Liefert die Einheiten-Definition (inkl. Aliasse) oder null */
export function findUnit(marker: MarkerDef, unit: string): UnitDef | null {
  const key = normUnitKey(unit);
  const direct = marker.units.find((u) => normUnitKey(u.unit) === key);
  if (direct) return direct;
  if (marker.aliases) {
    for (const [alias, target] of Object.entries(marker.aliases)) {
      if (normUnitKey(alias) === key) return marker.units.find((u) => u.unit === target) ?? null;
    }
  }
  return null;
}

function toBase(u: UnitDef, v: number): number {
  if (u.toBase) return u.toBase(v);
  return v / (u.k ?? 1);
}
function fromBase(u: UnitDef, v: number): number {
  if (u.fromBase) return u.fromBase(v);
  return v * (u.k ?? 1);
}

/** Sicher umrechenbar? Gleiche Einheit (inkl. Alias) oder beide im Katalog des Markers. */
export function canConvert(markerId: string | null | undefined, from: string, to: string): boolean {
  if (normUnitKey(from) === normUnitKey(to)) return true;
  if (!markerId) return false;
  const m = MARKER_BY_ID.get(markerId);
  if (!m) return false;
  return !!findUnit(m, from) && !!findUnit(m, to);
}

export function convert(markerId: string | null | undefined, value: number, from: string, to: string): number | null {
  if (normUnitKey(from) === normUnitKey(to)) return value;
  if (!markerId) return null;
  const m = MARKER_BY_ID.get(markerId);
  if (!m) return null;
  const a = findUnit(m, from);
  const b = findUnit(m, to);
  if (!a || !b) return null;
  if (a === b) return value;
  return fromBase(b, toBase(a, value));
}

/** Sichtbarer Faktor als Text, z. B. "× 28,84" oder Formel */
export function factorLabel(markerId: string, from: string, to: string): string | null {
  const m = MARKER_BY_ID.get(markerId);
  if (!m) return null;
  const a = findUnit(m, from);
  const b = findUnit(m, to);
  if (!a || !b) return null;
  if (a === b) return '× 1';
  if (a.k !== undefined && b.k !== undefined && !a.toBase && !b.toBase) {
    const f = b.k / a.k;
    return '× ' + new Intl.NumberFormat('de-DE', { maximumSignificantDigits: 5 }).format(f);
  }
  if (b.formula) return b.formula;
  if (a.formula) return `Umkehrung von ${a.formula}`;
  return null;
}

export function unitDecimals(markerId: string | null | undefined, unit: string): number {
  if (!markerId) return 2;
  const m = MARKER_BY_ID.get(markerId);
  const u = m ? findUnit(m, unit) : null;
  return u?.dec ?? 2;
}

/** Referenz wie gedruckt auswerten. Nur wenn eindeutig bestimmbar, sonst null. */
export type RefType = 'range' | 'lt' | 'gt' | 'none';
export interface Ref { type: RefType; low?: number | null; high?: number | null }
export type RangeState = 'innerhalb' | 'unterhalb' | 'oberhalb' | null;
export function rangeState(value: number, qualifier: '<' | '>' | '=', ref: Ref): RangeState {
  if (ref.type === 'none') return null;
  const lo = ref.low ?? null;
  const hi = ref.high ?? null;
  if (qualifier === '<') {
    // Wert liegt unter "value": nur bewertbar, wenn eindeutig
    if (hi !== null && value <= hi && (lo === null || ref.type === 'lt')) return 'innerhalb';
    if (lo !== null && value <= lo) return 'unterhalb';
    return null;
  }
  if (qualifier === '>') {
    if (hi !== null && value >= hi) return 'oberhalb';
    if (lo !== null && value >= lo && (hi === null || ref.type === 'gt')) return 'innerhalb';
    return null;
  }
  if (ref.type === 'range' && lo !== null && hi !== null) return value < lo ? 'unterhalb' : value > hi ? 'oberhalb' : 'innerhalb';
  if (ref.type === 'lt' && hi !== null) return value < hi ? 'innerhalb' : 'oberhalb';
  if (ref.type === 'gt' && lo !== null) return value > lo ? 'innerhalb' : 'unterhalb';
  return null;
}

export function refLabel(ref: Ref, unit: string, fmt: (n: number) => string): string {
  if (ref.type === 'range' && ref.low != null && ref.high != null) return `${fmt(ref.low)}–${fmt(ref.high)} ${unit}`;
  if (ref.type === 'lt' && ref.high != null) return `< ${fmt(ref.high)} ${unit}`;
  if (ref.type === 'gt' && ref.low != null) return `> ${fmt(ref.low)} ${unit}`;
  return 'ohne Referenz';
}
