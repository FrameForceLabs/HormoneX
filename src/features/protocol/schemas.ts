import { z } from 'zod';
import { isISODate } from '../../lib/date';
import { CONC_UNITS, DOSE_UNITS, PHASE_TYPES, ROUTES, SLOTS } from '../../db/types';

const isoDate = z.string().refine(isISODate, 'Bitte ein gültiges Datum wählen.');
export const frequencySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('daily') }),
  z.object({ type: z.literal('everyN'), n: z.number().int('Bitte eine ganze Zahl.').min(2, 'Mindestens alle 2 Tage – für täglich bitte „täglich“ wählen.').max(90, 'Höchstens alle 90 Tage.'), anchor: isoDate }),
  z.object({ type: z.literal('weekdays'), days: z.array(z.number().int().min(1).max(7)).min(1, 'Bitte mindestens einen Wochentag wählen.') }),
  z.object({ type: z.literal('perWeek'), n: z.number().int('Bitte eine ganze Zahl.').min(1, 'Mindestens 1× pro Woche.').max(7, 'Höchstens 7× pro Woche.') })
]);

export const versionSchema = z.object({
  validFrom: isoDate,
  dose: z.number({ error: 'Bitte eine Menge eingeben.' }).positive('Die Menge muss größer als 0 sein.').max(100000, 'Bitte die Menge prüfen.'),
  unit: z.enum(DOSE_UNITS as [string, ...string[]]),
  frequency: frequencySchema,
  slots: z.array(z.enum(SLOTS as [string, ...string[]])).min(1, 'Bitte mindestens eine Tageszeit wählen.'),
  route: z.enum(ROUTES as [string, ...string[]]),
  volumeMl: z.number().positive('Das Volumen muss größer als 0 sein.').max(50, 'Bitte das Volumen prüfen (höchstens 50 ml).').nullable().optional()
});

/** Konzentration laut Etikett (optional, nur Dokumentation) */
export const concSchema = z.object({
  concentration: z.number().positive('Die Konzentration muss größer als 0 sein.').max(100000, 'Bitte die Konzentration prüfen.').nullable(),
  concUnit: z.enum(CONC_UNITS as [string, ...string[]]).nullable()
});

export const entrySchema = z.object({
  name: z.string().trim().min(1, 'Bitte einen Namen eingeben.').max(80, 'Höchstens 80 Zeichen.'),
  abbr: z.string().trim().max(16, 'Höchstens 16 Zeichen.').optional(),
  kind: z.enum(['substanz', 'supplement']),
  startDate: isoDate
});

export const phaseSchema = z.object({
  name: z.string().trim().min(1, 'Bitte einen Namen eingeben.').max(60),
  type: z.enum(PHASE_TYPES as [string, ...string[]]),
  start: isoDate,
  end: isoDate.nullable()
}).refine((p) => !p.end || p.end >= p.start, { message: 'Das Ende liegt vor dem Start.', path: ['end'] });

export function firstError(r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }): Record<string, string> {
  const out: Record<string, string> = {};
  if (r.success || !r.error) return out;
  for (const i of r.error.issues) { const k = String(i.path[0] ?? '_'); if (!out[k]) out[k] = i.message; }
  return out;
}
