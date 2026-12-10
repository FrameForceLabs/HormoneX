import type { BodyType, BodyValue, HealthSetup } from '../../db/types';

/**
 * Brücke zu Apple Health über die Kurzbefehle-App (Apple „Shortcuts“).
 * Eine Website kann Apple Health weder lesen noch schreiben. Ein Kurzbefehl auf dem iPhone kann es,
 * und Websites dürfen Kurzbefehle per Link starten: shortcuts://run-shortcut?name=…&input=text&text=…
 */
export const SHORTCUT_NAMES = {
  import: 'HX Health holen',
  weight: 'HX Gewicht',
  bp: 'HX Blutdruck',
  glucose: 'HX Blutzucker'
} as const satisfies Record<keyof HealthSetup, string>;

export type WriteType = 'weight' | 'bp' | 'glucose';
export const WRITE_TYPES: WriteType[] = ['weight', 'bp', 'glucose'];
export function isWriteType(t: BodyType): t is WriteType {
  return t === 'weight' || t === 'bp' || t === 'glucose';
}

/** Link, der einen Kurzbefehl startet. Text wird vollständig kodiert (Leerzeichen, Zeilenumbrüche, Doppelpunkte). */
export function shortcutUrl(name: string, text?: string): string {
  const base = `shortcuts://run-shortcut?name=${encodeURIComponent(name)}`;
  return text === undefined ? base : `${base}&input=text&text=${encodeURIComponent(text)}`;
}

/** Zahl so schreiben, wie das Gerät sie liest (Komma oder Punkt), ohne Tausendertrennzeichen */
export function deviceNumber(n: number, maxDec: number, locale?: string): string {
  return new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: maxDec }).format(n);
}

/**
 * Text, den der Kurzbefehl bekommt: eine Angabe pro Zeile, das Datum zuletzt.
 * Gewicht in kg (Dezimaltrennzeichen wie auf dem Gerät), Blutdruck oben und unten in mmHg,
 * Blutzucker in mg/dL (ganze Zahl). Ohne Uhrzeit wird 12:00 eingetragen.
 */
export function healthPayload(v: Pick<BodyValue, 'type' | 'date' | 'time' | 'value' | 'value2'>, locale?: string): string {
  const when = `${v.date} ${v.time || '12:00'}`;
  switch (v.type) {
    case 'weight': return [deviceNumber(v.value, 2, locale), when].join('\n');
    case 'bp': return [String(Math.round(v.value)), String(Math.round(v.value2 ?? 0)), when].join('\n');
    case 'glucose': return [String(Math.round(v.value)), when].join('\n');
    default: throw new Error(`Für ${v.type} gibt es keinen Kurzbefehl.`);
  }
}

export function sendUrl(v: BodyValue, locale?: string): string | null {
  if (!isWriteType(v.type)) return null;
  return shortcutUrl(SHORTCUT_NAMES[v.type], healthPayload(v, locale));
}

export type HealthState = 'imported' | 'sent' | 'open' | null;
/** Herkunft und Abgleich eines Körperwerts mit Apple Health */
export function healthState(v: Pick<BodyValue, 'type' | 'source' | 'hkAt'>): HealthState {
  if (v.source === 'health') return 'imported';
  if (!isWriteType(v.type)) return null;
  return v.hkAt ? 'sent' : 'open';
}
