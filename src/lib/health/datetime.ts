import { addDays, localDate, localTime, type ISODate } from '../date';

const MONTHS: Record<string, number> = {
  jan: 1, januar: 1, january: 1, feb: 2, februar: 2, february: 2, mär: 3, märz: 3, maerz: 3, mrz: 3, mar: 3, march: 3,
  apr: 4, april: 4, mai: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, november: 11, dez: 12, dezember: 12, dec: 12, december: 12
};

const pad = (n: number) => String(n).padStart(2, '0');

function makeDate(y: number, m: number, d: number): ISODate | null {
  if (y < 100) y += 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Uhrzeit aus einem Rest-Text: „08:00“, „um 8:05“, „at 8:05 PM“, „8:05 nachm.“ */
function timeFrom(rest: string): string | null {
  const m = /(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm|a\.\s?m\.|p\.\s?m\.|vorm\.|nachm\.)?/i.exec(rest);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ap = (m[3] ?? '').toLowerCase().replace(/[\s.]/g, '');
  if (ap === 'pm' || ap === 'nachm') { if (h < 12) h += 12; } else if ((ap === 'am' || ap === 'vorm') && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

/**
 * Datum (und Uhrzeit) in den Formaten, die Kurzbefehle je nach Einstellung ausgeben:
 * ISO 8601 (mit oder ohne Zeitzone), 10.12.2026, 10.12.26, „10. Dez. 2026 um 08:00“, „Dec 10, 2026 at 8:00 AM“,
 * „10 Dec 2026“, „Heute um 08:00“, „Gestern“. Zeitzonen werden in die Ortszeit des Geräts umgerechnet.
 */
export function parseLooseDateTime(raw: string, today: ISODate): { date: ISODate; time: string | null } | null {
  const s = raw.replace(/[  ]/g, ' ').trim();
  if (!s) return null;

  const rel = /^(heute|gestern|vorgestern|today|yesterday)\b(.*)$/i.exec(s);
  if (rel) {
    const w = rel[1]!.toLowerCase();
    const back = w === 'heute' || w === 'today' ? 0 : w === 'vorgestern' ? 2 : 1;
    return { date: addDays(today, -back), time: timeFrom(rel[2] ?? '') };
  }

  const isoZ = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})$/.exec(s);
  if (isoZ) {
    if (!makeDate(Number(isoZ[1]), Number(isoZ[2]), Number(isoZ[3]))) return null;
    const off = isoZ[7]!;
    const norm = `${isoZ[1]}-${isoZ[2]}-${isoZ[3]}T${isoZ[4]}:${isoZ[5]}:${isoZ[6] ?? '00'}${off === 'Z' ? 'Z' : off.length === 5 ? `${off.slice(0, 3)}:${off.slice(3)}` : off}`;
    const d = new Date(norm);
    if (Number.isNaN(d.getTime())) return null;
    return { date: localDate(d), time: localTime(d) };
  }

  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ,]+(.*))?$/.exec(s);
  if (iso) {
    const date = makeDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    return date ? { date, time: timeFrom(iso[4] ?? '') } : null;
  }

  const dmy = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?!\d)(.*)$/.exec(s);
  if (dmy) {
    const date = makeDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    return date ? { date, time: timeFrom(dmy[4] ?? '') } : null;
  }

  const dMonY = /^(\d{1,2})\.?\s+([A-Za-zÄÖÜäöü]+)\.?,?\s+(\d{4})(?!\d)(.*)$/.exec(s);
  if (dMonY) {
    const m = MONTHS[dMonY[2]!.toLowerCase()];
    const date = m ? makeDate(Number(dMonY[3]), m, Number(dMonY[1])) : null;
    return date ? { date, time: timeFrom(dMonY[4] ?? '') } : null;
  }

  const monDY = /^([A-Za-zÄÖÜäöü]+)\.?\s+(\d{1,2}),?\s+(\d{4})(?!\d)(.*)$/.exec(s);
  if (monDY) {
    const m = MONTHS[monDY[1]!.toLowerCase()];
    const date = m ? makeDate(Number(monDY[3]), m, Number(monDY[2])) : null;
    return date ? { date, time: timeFrom(monDY[4] ?? '') } : null;
  }
  return null;
}
