import { parseNum } from '../num';
import type { ISODate } from '../date';
import { parseLooseDateTime } from './datetime';
import {
  DAY_LIMITS, HK_LIMITS, KJ_PER_KCAL, MGDL_PER_MMOL_HK, round,
  type DayKey, type HKBodySample, type HKBodyType, type HKDaySum, type HealthBatch
} from './model';

/**
 * Liest den Text, den der Kurzbefehl „HX Health holen“ in die Zwischenablage legt.
 *
 * Aufbau (Blöcke, so wie Kurzbefehle Listen in Text einsetzen):
 *   HX1
 *   #kcal
 *   <Startdaten, eines pro Zeile>
 *   --
 *   <Werte, einer pro Zeile>
 *   #eiweiss
 *   …
 * Alternativ pro Zeile „Datum;Wert“ (bzw. „Datum;oben;unten“ beim Blutdruck).
 * Zahlen mit Komma oder Punkt, Einheiten hinter dem Wert oder hinter dem Abschnittsnamen („#gewicht lb“).
 */
type Kind = DayKey | HKBodyType | 'sys' | 'dia';

const KEYS: Record<string, Kind> = {
  kcal: 'kcal', energie: 'kcal', nahrungsenergie: 'kcal', kalorien: 'kcal', energy: 'kcal', dietaryenergy: 'kcal', calories: 'kcal',
  eiweiss: 'protein', eiweis: 'protein', protein: 'protein',
  kohlenhydrate: 'carbs', kh: 'carbs', carbs: 'carbs', carbohydrates: 'carbs',
  fett: 'fat', fettgesamt: 'fat', fat: 'fat', totalfat: 'fat',
  schritte: 'steps', steps: 'steps',
  gewicht: 'weight', koerpergewicht: 'weight', weight: 'weight', bodymass: 'weight',
  koerperfett: 'bodyfat', koerperfettanteil: 'bodyfat', bodyfat: 'bodyfat', kfa: 'bodyfat',
  blutzucker: 'glucose', glukose: 'glucose', glucose: 'glucose', bloodglucose: 'glucose',
  ruhepuls: 'rhr', puls: 'rhr', rhr: 'rhr', restingheartrate: 'rhr', ruheherzfrequenz: 'rhr',
  blutdruck: 'bp', bp: 'bp', bloodpressure: 'bp',
  sys: 'sys', systolisch: 'sys', systolic: 'sys', oben: 'sys',
  dia: 'dia', diastolisch: 'dia', diastolic: 'dia', unten: 'dia'
};

function normKey(s: string): string {
  return s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z]/g, '');
}

interface Section { label: string; kind: Kind | null; unit: string; dates: string[]; values: string[]; phase: 'dates' | 'values' }
interface Amount { value: number; unit: string }

/** Zahl mit optionaler Einheit; mehrdeutige Tausenderpunkte werden über plausible Bereiche aufgelöst */
export function parseAmount(raw: string, kind: Kind): Amount | null {
  const s = raw.replace(/[  ]/g, ' ').trim();
  const m = /^([+-]?[\d.,' ]*\d)\s*(.*)$/.exec(s);
  if (!m) return null;
  const tok = m[1]!.replace(/[ ']/g, '');
  const unit = m[2]!.trim();
  const primary = parseNum(tok);
  const thousands = /^\d{1,3}([.,]\d{3})+$/.test(tok) ? Number(tok.replace(/[.,]/g, '')) : null;
  if (primary === null && thousands === null) return null;
  let value = primary ?? thousands!;
  if (thousands !== null && primary !== null && thousands !== primary) {
    if (kind === 'steps') value = thousands;
    else if (kind === 'kcal') value = primary < 50 ? thousands : primary;
    else {
      const lim = limitsFor(kind);
      const inRange = (n: number) => n >= lim[0] && n <= lim[1];
      value = inRange(primary) ? primary : inRange(thousands) ? thousands : primary;
    }
  }
  return { value, unit };
}

function limitsFor(kind: Kind): readonly [number, number] {
  if (kind === 'sys') return HK_LIMITS.bp;
  if (kind === 'dia') return [30, 160];
  if (kind in DAY_LIMITS) return DAY_LIMITS[kind as DayKey];
  return HK_LIMITS[kind as HKBodyType];
}

/** „#Body Mass lb“ → Typ Gewicht, Einheit lb: die längste Wortfolge am Anfang, die ein bekannter Name ist */
function sectionHead(raw: string): { label: string; kind: Kind | null; unit: string } {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  for (let n = words.length; n >= 1; n--) {
    const kind = KEYS[normKey(words.slice(0, n).join(''))];
    if (kind) return { label: words.slice(0, n).join(' '), kind, unit: words.slice(n).join(' ') };
  }
  return { label: words.join(' '), kind: null, unit: '' };
}

function splitLine(line: string): string[] | null {
  if (line.includes(';')) return line.split(';').map((x) => x.trim());
  if (line.includes('\t')) return line.split('\t').map((x) => x.trim());
  if (line.includes('|')) return line.split('|').map((x) => x.trim());
  return null;
}

export function parseShortcutText(text: string, today: ISODate): HealthBatch {
  const warnings: string[] = [];
  const sections: Section[] = [];
  let cur: Section | null = null;
  let stray = 0;
  for (const rawLine of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.replace(/[  ]/g, ' ').trim();
    if (!line || /^hx\s*1$/i.test(line)) continue;
    if (line.startsWith('#')) {
      cur = { ...sectionHead(line.slice(1)), dates: [], values: [], phase: 'dates' };
      sections.push(cur);
      continue;
    }
    if (/^[-–—=]{2,}$/.test(line)) { if (cur) cur.phase = 'values'; continue; }
    if (!cur) { stray++; continue; }
    (cur.phase === 'dates' ? cur.dates : cur.values).push(line);
  }
  if (!sections.length) {
    return { via: 'kurzbefehl', body: [], days: [], workouts: [], warnings: ['Im Text wurde kein Abschnitt wie „#kcal“ gefunden. Ist der Kurzbefehl „HX Health holen“ wie in der Anleitung aufgebaut?'] };
  }
  if (stray) warnings.push(`${stray} Zeile${stray === 1 ? '' : 'n'} vor dem ersten Abschnitt ignoriert.`);

  const days = new Map<ISODate, HKDaySum>();
  const steps = new Map<ISODate, number>();
  const body: HKBodySample[] = [];
  const bpParts = new Map<string, { date: ISODate; time: string | null; sys?: number; dia?: number }>();
  let bad = 0; let future = 0;

  for (const sec of sections) {
    if (!sec.kind) { warnings.push(`Unbekannter Abschnitt „#${sec.label}“ übersprungen.`); continue; }
    let pairs: [string, string, string?][] = [];
    if (!sec.values.length && sec.dates.length && sec.dates.every((l) => splitLine(l))) {
      pairs = sec.dates.map((l) => { const p = splitLine(l)!; return [p[0] ?? '', p[1] ?? '', p[2]]; });
    } else if (sec.dates.length !== sec.values.length) {
      warnings.push(`Abschnitt „#${sec.label}“: ${sec.dates.length} Daten, aber ${sec.values.length} Werte – übersprungen.`);
      continue;
    } else {
      pairs = sec.dates.map((d, i) => [d, sec.values[i]!]);
    }
    const kind = sec.kind;
    const parsed: { date: ISODate; time: string | null; a: Amount; b?: Amount | null }[] = [];
    for (const [d, v, v2] of pairs) {
      const dt = parseLooseDateTime(d, today);
      const bpSplit = kind === 'bp' ? /^(\d+)\s*[/:]\s*(\d+)/.exec(v) : null;
      const a = bpSplit ? { value: Number(bpSplit[1]), unit: 'mmHg' } : parseAmount(v, kind === 'bp' ? 'sys' : kind);
      const b = kind === 'bp' ? (bpSplit ? { value: Number(bpSplit[2]), unit: 'mmHg' } : v2 ? parseAmount(v2, 'dia') : null) : null;
      if (!dt || !a || (kind === 'bp' && !b)) { bad++; continue; }
      if (dt.date > today) { future++; continue; }
      parsed.push({ date: dt.date, time: dt.time, a, b });
    }
    const unitHint = (sec.unit || parsed.find((p) => p.a.unit)?.a.unit || '').toLowerCase();

    if (kind === 'kcal' || kind === 'protein' || kind === 'carbs' || kind === 'fat') {
      const perDay = new Map<ISODate, number>();
      for (const p of parsed) {
        let v = p.a.value;
        if (kind === 'kcal' && /kj/.test((p.a.unit || unitHint).toLowerCase())) v /= KJ_PER_KCAL;
        perDay.set(p.date, (perDay.get(p.date) ?? 0) + v);
      }
      for (const [date, v] of perDay) {
        const [lo, hi] = DAY_LIMITS[kind];
        if (v === 0) continue; // „fehlende Tage auffüllen“ liefert Nullen
        if (v < lo || v > hi) { bad++; continue; }
        const day = days.get(date) ?? { date, apps: ['Apple Health'] };
        day[kind] = round(v, kind === 'kcal' ? 0 : 1);
        days.set(date, day);
      }
      continue;
    }
    if (kind === 'steps') {
      for (const p of parsed) steps.set(p.date, (steps.get(p.date) ?? 0) + p.a.value);
      continue;
    }
    if (kind === 'sys' || kind === 'dia') {
      for (const p of parsed) {
        const key = `${p.date}|${p.time ?? ''}`;
        const e = bpParts.get(key) ?? { date: p.date, time: p.time };
        e[kind] = p.a.value;
        bpParts.set(key, e);
      }
      continue;
    }
    if (kind === 'bp') {
      for (const p of parsed) {
        const key = `${p.date}|${p.time ?? ''}`;
        bpParts.set(key, { date: p.date, time: p.time, sys: p.a.value, dia: p.b!.value });
      }
      continue;
    }
    // Einzelwerte: Gewicht, Körperfett, Blutzucker, Ruhepuls
    const mmol = kind === 'glucose' && (/mmol/.test(unitHint) || (!/mg/.test(unitHint) && parsed.length > 0 && Math.max(...parsed.map((p) => p.a.value)) < 35));
    for (const p of parsed) {
      const u = (p.a.unit || unitHint).toLowerCase();
      let v = p.a.value;
      if (kind === 'weight') { if (/lb|pfund/.test(u)) v *= 0.45359237; else if (/^g\b|gramm/.test(u)) v /= 1000; }
      if (kind === 'bodyfat' && v <= 1) v *= 100;
      if (kind === 'glucose' && mmol) v *= MGDL_PER_MMOL_HK;
      const [lo, hi] = HK_LIMITS[kind];
      if (v < lo || v > hi) { bad++; continue; }
      body.push({ type: kind, date: p.date, time: p.time, value: round(v, kind === 'weight' ? 2 : kind === 'rhr' ? 0 : 1), app: null });
    }
  }

  for (const [date, v] of steps) {
    if (v <= 0) continue;
    if (v > HK_LIMITS.steps[1]) { bad++; continue; }
    body.push({ type: 'steps', date, time: null, value: Math.round(v), app: null });
  }
  let incomplete = 0;
  for (const p of bpParts.values()) {
    if (p.sys === undefined || p.dia === undefined) { incomplete++; continue; }
    if (p.sys < HK_LIMITS.bp[0] || p.sys > HK_LIMITS.bp[1] || p.dia < 30 || p.dia > 160 || p.dia >= p.sys) { bad++; continue; }
    body.push({ type: 'bp', date: p.date, time: p.time, value: Math.round(p.sys), value2: Math.round(p.dia), app: null });
  }
  if (incomplete) warnings.push(`${incomplete} Blutdruckwert${incomplete === 1 ? '' : 'e'} ohne passenden oberen oder unteren Wert übersprungen.`);
  if (bad) warnings.push(`${bad} Wert${bad === 1 ? '' : 'e'} nicht lesbar oder außerhalb plausibler Grenzen – übersprungen.`);
  if (future) warnings.push(`${future} Wert${future === 1 ? '' : 'e'} mit Datum in der Zukunft übersprungen.`);
  return { via: 'kurzbefehl', body, days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)), workouts: [], warnings };
}
