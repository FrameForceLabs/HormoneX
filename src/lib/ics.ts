/** .ics-Export (RFC 5545). Texte ohne Gesundheitsdetails, wenn neutral gewünscht. */
export interface IcsEvent { uid: string; date: string; time?: string | null; durationMin?: number; title: string; description?: string; alarmMin?: number | null }

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = (line: string) => {
  const out: string[] = [];
  let l = line;
  while (l.length > 74) { out.push(l.slice(0, 74)); l = ' ' + l.slice(74); }
  out.push(l);
  return out.join('\r\n');
};

export function buildIcs(events: IcsEvent[], calName = 'HormoneX'): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HormoneX//Logbuch//DE', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(calName)}`];
  for (const e of events) {
    const d = e.date.replace(/-/g, '');
    lines.push('BEGIN:VEVENT', `UID:${e.uid}@hormonex.local`, `DTSTAMP:${stamp}`);
    if (e.time) {
      // lokale "floating" Zeit: bleibt bei Zeitumstellung korrekt
      lines.push(`DTSTART:${d}T${e.time.replace(':', '')}00`, `DURATION:PT${e.durationMin ?? 15}M`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${d}`);
    }
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.description) lines.push(`DESCRIPTION:${esc(e.description)}`);
    if (e.alarmMin !== null && e.alarmMin !== undefined) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${e.alarmMin}M`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
