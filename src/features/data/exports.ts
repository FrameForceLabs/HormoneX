import { db } from '../../db/db';
import { toCsv } from '../../lib/csv';
import { buildRange, STATUS_LABEL } from '../../lib/schedule';
import { addDays, maxDate } from '../../lib/date';
import { round } from '../../lib/num';
import { itemMacros } from '../../lib/nutrition';
import { allExercises } from '../../lib/training';
import { BODY_LABEL, MEAL_LABEL, ROUTE_LABEL, SET_TYPE_LABEL, SLOT_LABEL } from '../../db/types';
import { SITES } from '../../data/sites';

export type CsvArea = 'einnahmen' | 'koerper' | 'labor' | 'befinden' | 'training' | 'cardio' | 'ernaehrung' | 'health-tage' | 'health-workouts' | 'notizen';
export const CSV_AREAS: { value: CsvArea; label: string }[] = [
  { value: 'einnahmen', label: 'Einnahmen' }, { value: 'koerper', label: 'Körperwerte' }, { value: 'labor', label: 'Laborwerte' },
  { value: 'befinden', label: 'Befinden' }, { value: 'training', label: 'Trainingssätze' }, { value: 'cardio', label: 'Cardio' },
  { value: 'ernaehrung', label: 'Mahlzeiten' }, { value: 'health-tage', label: 'Apple Health: Ernährung je Tag' },
  { value: 'health-workouts', label: 'Apple Health: Workouts' }, { value: 'notizen', label: 'Notizen' }
];

const BODY_UNIT: Record<string, string> = { weight: 'kg', bodyfat: '%', bp: 'mmHg', rhr: 'bpm', sleep: 'h', steps: 'Schritte', glucose: 'mg/dL' };

/** CSV eines Bereichs. Einnahmen enthalten auch vergangene unbestätigte Plan-Einnahmen – ausdrücklich als „unbestätigt“. */
export async function buildCsv(area: CsvArea, today: string): Promise<{ csv: string; rows: number }> {
  switch (area) {
    case 'einnahmen': {
      const [entries, versions, doses] = await Promise.all([db.entries.toArray(), db.versions.toArray(), db.doses.toArray()]);
      if (!entries.length) return { csv: toCsv(['Datum'], []), rows: 0 };
      const first = entries.reduce((m, e) => (e.startDate < m ? e.startDate : m), today);
      const from = maxDate(first, addDays(today, -365 * 5));
      const lastPlanned = doses.reduce((m, d) => (d.date > m ? d.date : m), today);
      const days = buildRange(from, lastPlanned, today, { entries, versions, doses });
      const siteName = new Map(SITES.map((s) => [s.id, s.label]));
      const rows: (string | number | null)[][] = [];
      for (const [date, items] of days) {
        for (const it of items) {
          if (date > today && !it.stored) continue; // Zukunft nur, wenn bereits bearbeitet
          rows.push([date, it.time, SLOT_LABEL[it.slot], it.name, it.amount, it.unit, ROUTE_LABEL[it.route], it.site ? siteName.get(it.site) ?? it.site : null, STATUS_LABEL[it.display], it.extra ? 'Einzeldosis' : 'Plan', it.note ?? null]);
        }
      }
      return { csv: toCsv(['Datum', 'Uhrzeit', 'Tageszeit', 'Eintrag', 'Menge', 'Einheit', 'Anwendung', 'Stelle', 'Status', 'Art', 'Notiz'], rows), rows: rows.length };
    }
    case 'koerper': {
      const rows = (await db.body.orderBy('date').toArray()).map((b) => [
        b.date, b.time ?? null, BODY_LABEL[b.type], round(b.value, 2), b.type === 'bp' ? b.value2 ?? null : null, BODY_UNIT[b.type] ?? 'cm', b.method ?? null, b.note ?? null,
        b.source === 'health' ? `Apple Health${b.sourceApp ? ` (${b.sourceApp})` : ''}` : 'HormoneX', b.source !== 'health' && b.hkAt ? 'ja' : null
      ]);
      return { csv: toCsv(['Datum', 'Uhrzeit', 'Art', 'Wert', 'Wert 2 (diastolisch)', 'Einheit', 'Methode / Messzeitpunkt', 'Notiz', 'Herkunft', 'An Apple Health gesendet'], rows), rows: rows.length };
    }
    case 'labor': {
      const panels = new Map((await db.labPanels.toArray()).map((p) => [p.id, p]));
      const vals = await db.labValues.toArray();
      const rows = vals.map((v) => ({ v, p: panels.get(v.panelId) })).filter((x) => x.p).sort((a, b) => a.p!.date.localeCompare(b.p!.date))
        .map(({ v, p }) => [p!.date, p!.time ?? null, p!.lab ?? null, v.name, v.raw, v.unit, v.refRaw ?? (v.refType === 'range' ? `${v.refLow}–${v.refHigh}` : v.refType === 'lt' ? `< ${v.refHigh}` : v.refType === 'gt' ? `> ${v.refLow}` : null), p!.fasting === true ? 'nüchtern' : p!.fasting === false ? 'nicht nüchtern' : null]);
      return { csv: toCsv(['Datum', 'Uhrzeit', 'Labor', 'Marker', 'Wert (wie gedruckt)', 'Einheit', 'Referenz laut Befund', 'Nüchtern'], rows), rows: rows.length };
    }
    case 'befinden': {
      const rows = (await db.checkins.orderBy('date').toArray()).map((c) => [c.date, c.time ?? null, c.mood ?? null, c.energy ?? null, c.sleep ?? null, c.libido ?? null, c.irritability ?? null, c.acne ?? null, c.water ?? null, c.hair ?? null, c.breast ?? null, c.erMorning ?? null, c.erForenoon ?? null, c.erEvening ?? null, c.erSex ?? null, c.note ?? null]);
      return { csv: toCsv(['Datum', 'Uhrzeit', 'Stimmung (1–5)', 'Energie (1–5)', 'Schlaf (1–5)', 'Libido (1–5)', 'Reizbarkeit (1–5)', 'Akne (0–3)', 'Wasser (0–3)', 'Haare (0–3)', 'Brust (0–3)', 'Erektion morgens (0–4)', 'vormittags', 'abends', 'Sex', 'Notiz'], rows), rows: rows.length };
    }
    case 'training': {
      const [workouts, sets, custom] = await Promise.all([db.workouts.toArray(), db.sets.toArray(), db.exercises.toArray()]);
      const wById = new Map(workouts.map((w) => [w.id, w]));
      const exName = new Map(allExercises(custom).map((e) => [e.id, e.name]));
      const rows = sets.filter((s) => s.done && wById.has(s.workoutId))
        .sort((a, b) => wById.get(a.workoutId)!.date.localeCompare(wById.get(b.workoutId)!.date) || a.workoutId.localeCompare(b.workoutId) || a.order - b.order)
        .map((s) => { const w = wById.get(s.workoutId)!; return [w.date, w.name, exName.get(s.exerciseId) ?? s.exerciseId, s.order + 1, SET_TYPE_LABEL[s.type], s.weight, s.reps, s.rir]; });
      return { csv: toCsv(['Datum', 'Training', 'Übung', 'Satz', 'Satztyp', 'Gewicht (kg)', 'Wiederholungen', 'RIR'], rows), rows: rows.length };
    }
    case 'cardio': {
      const rows = (await db.cardio.orderBy('date').toArray()).map((c) => [c.date, c.kind, c.minutes, c.distanceKm ?? null, c.kcal ?? null, c.avgHr ?? null]);
      return { csv: toCsv(['Datum', 'Art', 'Minuten', 'Strecke (km)', 'kcal', 'Ø Puls'], rows), rows: rows.length };
    }
    case 'ernaehrung': {
      const rows = (await db.mealItems.orderBy('date').toArray()).map((m) => { const x = itemMacros(m); return [m.date, MEAL_LABEL[m.meal], m.name, m.grams, round(x.kcal, 0), round(x.protein, 1), round(x.carbs, 1), round(x.fat, 1)]; });
      return { csv: toCsv(['Datum', 'Mahlzeit', 'Lebensmittel', 'Menge (g)', 'kcal', 'Eiweiß (g)', 'Kohlenhydrate (g)', 'Fett (g)'], rows), rows: rows.length };
    }
    case 'health-tage': {
      const rows = (await db.healthDays.orderBy('date').toArray()).map((h) => [h.date, h.kcal ?? null, h.protein ?? null, h.carbs ?? null, h.fat ?? null, (h.sources ?? []).join(', ') || null, h.via === 'export' ? 'Health-Export' : 'Kurzbefehl']);
      return { csv: toCsv(['Datum', 'kcal', 'Eiweiß (g)', 'Kohlenhydrate (g)', 'Fett (g)', 'Quelle in Apple Health', 'Übernommen per'], rows), rows: rows.length };
    }
    case 'health-workouts': {
      const rows = (await db.healthWorkouts.orderBy('date').toArray()).map((w) => [w.date, w.time ?? null, w.label, w.minutes, w.kcal ?? null, w.source ?? null]);
      return { csv: toCsv(['Datum', 'Uhrzeit', 'Art', 'Minuten', 'kcal', 'App'], rows), rows: rows.length };
    }
    case 'notizen': {
      const rows = (await db.notes.orderBy('date').toArray()).map((n) => [n.date, n.text]);
      return { csv: toCsv(['Datum', 'Text'], rows), rows: rows.length };
    }
  }
}
