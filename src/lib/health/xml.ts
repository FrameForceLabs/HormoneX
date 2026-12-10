import type { ISODate } from '../date';
import {
  DAY_LIMITS, HK_LIMITS, KJ_PER_KCAL, MGDL_PER_MMOL_HK, activityLabel, round,
  type DayKey, type HKBodySample, type HKDaySum, type HKWorkoutRec, type HealthBatch
} from './model';

/**
 * Liest die export.xml aus „Alle Gesundheitsdaten exportieren“ (Apple Health) stückweise.
 * Nur Datum und Werte der benötigten Typen werden behalten; alles andere wird übersprungen.
 *
 * Einträge innerhalb von <Correlation> (Blutdruck, Lebensmittel) können in manchen Exporten zusätzlich
 * auf oberster Ebene stehen. Damit nichts doppelt zählt, gilt je identischem Eintrag die größere Anzahl
 * aus „oben“ und „verschachtelt“ – nicht die Summe.
 */
const HK = 'HKQuantityTypeIdentifier';
const SINGLE: Record<string, 'weight' | 'bodyfat' | 'glucose' | 'rhr'> = {
  [`${HK}BodyMass`]: 'weight', [`${HK}BodyFatPercentage`]: 'bodyfat', [`${HK}BloodGlucose`]: 'glucose', [`${HK}RestingHeartRate`]: 'rhr'
};
const NUTRITION: Record<string, DayKey> = {
  [`${HK}DietaryEnergyConsumed`]: 'kcal', [`${HK}DietaryProtein`]: 'protein', [`${HK}DietaryCarbohydrates`]: 'carbs', [`${HK}DietaryFatTotal`]: 'fat'
};
const STEPS = `${HK}StepCount`;
const SYS = `${HK}BloodPressureSystolic`;
const DIA = `${HK}BloodPressureDiastolic`;
const ACTIVE_ENERGY = `${HK}ActiveEnergyBurned`;

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decode(s: string): string {
  if (!s.includes('&')) return s;
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTITY[e.toLowerCase()] ?? _;
  });
}
function attr(tag: string, name: string): string | null {
  const i = tag.indexOf(` ${name}="`);
  if (i < 0) return null;
  const start = i + name.length + 3;
  const end = tag.indexOf('"', start);
  return end < 0 ? null : decode(tag.slice(start, end));
}
/** Zahl aus einem Attribut; fehlt es, ist das Ergebnis NaN (nicht 0) */
function num(v: string | null): number {
  return v === null || v.trim() === '' ? NaN : Number(v);
}
/** „2026-12-09 08:00:00 +0100“ → Datum und Uhrzeit so, wie sie auf dem Gerät galten */
function splitStamp(v: string | null): { date: ISODate; time: string } | null {
  const m = v ? /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/.exec(v) : null;
  return m ? { date: m[1]!, time: `${m[2]}:${m[3]}` } : null;
}
function minutesBetween(a: string | null, b: string | null): number | null {
  const p = (v: string | null) => {
    const m = v ? /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):?(\d{2})?\s*([+-]\d{2})(\d{2})?/.exec(v) : null;
    if (!m) return null;
    const off = (Number(m[7]) * 60 + Math.sign(Number(m[7]) || 1) * Number(m[8] ?? 0)) * 60000;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)) - off;
  };
  const x = p(a); const y = p(b);
  return x === null || y === null ? null : (y - x) / 60000;
}

interface NutMeta { kind: DayKey; date: ISODate; value: number; app: string }
interface OpenWorkout { rec: HKWorkoutRec; kcalStat: number | null }

export interface ScanOptions { from?: ISODate | null; today: ISODate }

export class HealthXmlScanner {
  private buf = '';
  private inCorrelation = false;
  private sawHealthData = false;
  private workout: OpenWorkout | null = null;
  private singles = new Map<string, HKBodySample>();
  private bp = new Map<string, { date: ISODate; time: string; sys?: number; dia?: number; app: string }>();
  private steps = new Map<ISODate, Map<string, number>>();
  private nutTop = new Map<string, number>();
  private nutNested = new Map<string, number>();
  private nutMeta = new Map<string, NutMeta>();
  private workouts: HKWorkoutRec[] = [];
  private outOfRange = 0;
  records = 0;

  constructor(private opts: ScanOptions) {}

  private inRange(date: ISODate): boolean {
    return date <= this.opts.today && (!this.opts.from || date >= this.opts.from);
  }

  push(text: string): void {
    const buf = this.buf + text;
    let pos = 0;
    for (;;) {
      const lt = buf.indexOf('<', pos);
      if (lt < 0) { pos = buf.length; break; }
      const gt = buf.indexOf('>', lt + 1);
      if (gt < 0) { pos = lt; break; }
      this.tag(buf, lt, gt);
      pos = gt + 1;
    }
    this.buf = buf.slice(pos);
  }

  private tag(buf: string, lt: number, gt: number): void {
    const c = buf.charCodeAt(lt + 1);
    if (c === 47 /* / */) {
      if (buf.startsWith('</Correlation', lt)) this.inCorrelation = false;
      else if (buf.startsWith('</Workout>', lt)) this.closeWorkout();
      return;
    }
    if (c === 82 /* R */ && buf.startsWith('<Record ', lt)) { this.records++; this.record(buf.slice(lt, gt + 1)); return; }
    if (c === 67 /* C */ && buf.startsWith('<Correlation ', lt)) { this.inCorrelation = buf.charCodeAt(gt - 1) !== 47; return; }
    if (c === 87 /* W */) {
      if (buf.startsWith('<Workout ', lt)) {
        this.openWorkout(buf.slice(lt, gt + 1));
        if (buf.charCodeAt(gt - 1) === 47) this.closeWorkout();
      } else if (this.workout && buf.startsWith('<WorkoutStatistics ', lt)) {
        const t = buf.slice(lt, gt + 1);
        if (attr(t, 'type') === ACTIVE_ENERGY) {
          const sum = num(attr(t, 'sum'));
          // Gesamtwert des Workouts ist der größte (Teilaktivitäten haben eigene, kleinere Summen)
          if (Number.isFinite(sum)) this.workout.kcalStat = Math.max(this.workout.kcalStat ?? 0, /kj/i.test(attr(t, 'unit') ?? '') ? sum / KJ_PER_KCAL : sum);
        }
      }
      return;
    }
    if (c === 72 /* H */ && buf.startsWith('<HealthData', lt)) this.sawHealthData = true;
  }

  private record(tag: string): void {
    const type = attr(tag, 'type');
    if (!type) return;
    const single = SINGLE[type];
    const nut = NUTRITION[type];
    const isBp = type === SYS || type === DIA;
    if (!single && !nut && !isBp && type !== STEPS) return;
    const startRaw = attr(tag, 'startDate');
    const st = splitStamp(startRaw);
    if (!st || !this.inRange(st.date)) return;
    const value = num(attr(tag, 'value'));
    if (!Number.isFinite(value)) return;
    const unit = attr(tag, 'unit') ?? '';
    const app = attr(tag, 'sourceName') ?? '';

    if (type === STEPS) {
      if (this.inCorrelation) return;
      const day = this.steps.get(st.date) ?? new Map<string, number>();
      day.set(app, (day.get(app) ?? 0) + value);
      this.steps.set(st.date, day);
      return;
    }
    if (nut) {
      const v = nut === 'kcal' && /kj/i.test(unit) ? value / KJ_PER_KCAL : value;
      const key = `${type}|${app}|${startRaw}|${attr(tag, 'endDate')}|${value}|${unit}`;
      const counts = this.inCorrelation ? this.nutNested : this.nutTop;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      if (!this.nutMeta.has(key)) this.nutMeta.set(key, { kind: nut, date: st.date, value: v, app });
      return;
    }
    if (isBp) {
      const key = `${startRaw}|${app}`;
      const e = this.bp.get(key) ?? { date: st.date, time: st.time, app };
      if (type === SYS) e.sys = value; else e.dia = value;
      this.bp.set(key, e);
      return;
    }
    // Gewicht, Körperfett, Blutzucker, Ruhepuls
    let v = value;
    if (single === 'weight') { if (/^lb/i.test(unit)) v = value * 0.45359237; else if (unit === 'g') v = value / 1000; else if (unit === 'st') v = value * 6.35029318; }
    if (single === 'bodyfat' && v <= 1) v *= 100;
    if (single === 'glucose' && /^mmol/i.test(unit)) v *= MGDL_PER_MMOL_HK;
    const [lo, hi] = HK_LIMITS[single!];
    if (v < lo || v > hi) { this.outOfRange++; return; }
    const sample: HKBodySample = { type: single!, date: st.date, time: st.time, value: round(v, single === 'weight' ? 2 : single === 'rhr' ? 0 : 1), app: app || null };
    const key = `${single}|${startRaw}|${app}|${value}`;
    if (!this.singles.has(key)) this.singles.set(key, sample);
  }

  private openWorkout(tag: string): void {
    const st = splitStamp(attr(tag, 'startDate'));
    if (!st || !this.inRange(st.date)) { this.workout = null; return; }
    const activity = (attr(tag, 'workoutActivityType') ?? 'HKWorkoutActivityTypeOther').replace(/^HKWorkoutActivityType/, '');
    let minutes = num(attr(tag, 'duration'));
    const du = attr(tag, 'durationUnit') ?? 'min';
    if (Number.isFinite(minutes)) minutes = du === 's' ? minutes / 60 : du === 'h' || du === 'hr' ? minutes * 60 : minutes;
    else minutes = minutesBetween(attr(tag, 'startDate'), attr(tag, 'endDate')) ?? 0;
    const total = num(attr(tag, 'totalEnergyBurned'));
    const totalKcal = Number.isFinite(total) ? (/kj/i.test(attr(tag, 'totalEnergyBurnedUnit') ?? '') ? total / KJ_PER_KCAL : total) : null;
    this.workout = {
      rec: { date: st.date, time: st.time, activity, label: activityLabel(activity), minutes: Math.round(minutes), kcal: totalKcal, app: attr(tag, 'sourceName') || null },
      kcalStat: null
    };
  }

  private closeWorkout(): void {
    const w = this.workout;
    this.workout = null;
    if (!w) return;
    const kcal = w.kcalStat ?? w.rec.kcal;
    if (w.rec.minutes <= 0 || w.rec.minutes > 1440) { this.outOfRange++; return; }
    this.workouts.push({ ...w.rec, kcal: kcal !== null && kcal > 0 ? Math.round(kcal) : null });
  }

  finish(): HealthBatch {
    this.push('');
    if (!this.sawHealthData) throw new Error('Diese Datei ist kein Apple-Health-Export (export.xml).');
    const body: HKBodySample[] = [...this.singles.values()];
    let incomplete = 0;
    for (const e of this.bp.values()) {
      if (e.sys === undefined || e.dia === undefined) { incomplete++; continue; }
      if (e.sys < HK_LIMITS.bp[0] || e.sys > HK_LIMITS.bp[1] || e.dia < 30 || e.dia > 160 || e.dia >= e.sys) { this.outOfRange++; continue; }
      body.push({ type: 'bp', date: e.date, time: e.time, value: Math.round(e.sys), value2: Math.round(e.dia), app: e.app || null });
    }
    // Schritte: Apple Health entfernt Überschneidungen (iPhone + Uhr) selbst; im Export stehen alle Quellen.
    // Als Tageswert gilt deshalb die Quelle mit den meisten Schritten an diesem Tag.
    for (const [date, perApp] of this.steps) {
      let best = ''; let max = 0;
      for (const [app, n] of perApp) if (n > max) { max = n; best = app; }
      if (max >= 1 && max <= HK_LIMITS.steps[1]) body.push({ type: 'steps', date, time: null, value: Math.round(max), app: best || null });
    }
    const days = new Map<ISODate, HKDaySum>();
    for (const [key, meta] of this.nutMeta) {
      const n = Math.max(this.nutTop.get(key) ?? 0, this.nutNested.get(key) ?? 0);
      const d: HKDaySum = days.get(meta.date) ?? { date: meta.date, apps: [] };
      d[meta.kind] = (d[meta.kind] ?? 0) + meta.value * n;
      if (meta.app && !d.apps.includes(meta.app)) d.apps.push(meta.app);
      days.set(meta.date, d);
    }
    const dayList: HKDaySum[] = [];
    for (const d of days.values()) {
      const out: HKDaySum = { date: d.date, apps: d.apps.sort() };
      let ok = false;
      for (const k of ['kcal', 'protein', 'carbs', 'fat'] as DayKey[]) {
        const v = d[k];
        if (v === undefined || v === null) continue;
        if (v < DAY_LIMITS[k][0] || v > DAY_LIMITS[k][1]) { this.outOfRange++; continue; }
        out[k] = round(v, k === 'kcal' ? 0 : 1); ok = true;
      }
      if (ok) dayList.push(out);
    }
    const warnings: string[] = [];
    if (incomplete) warnings.push(`${incomplete} Blutdruckwert${incomplete === 1 ? '' : 'e'} ohne oberen oder unteren Wert übersprungen.`);
    if (this.outOfRange) warnings.push(`${this.outOfRange} Wert${this.outOfRange === 1 ? '' : 'e'} außerhalb plausibler Grenzen übersprungen.`);
    body.sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
    return { via: 'export', body, days: dayList.sort((a, b) => a.date.localeCompare(b.date)), workouts: this.workouts.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), warnings };
  }
}
