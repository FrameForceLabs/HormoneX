import { describe, expect, it } from 'vitest';
import { parseAmount, parseShortcutText } from './clip';

const T = '2026-12-10';

describe('Text aus dem Kurzbefehl „HX Health holen“', () => {
  it('Blöcke wie in der Anleitung: Ernährung je Tag summiert, Gewicht, Schritte mit Tausenderpunkt', () => {
    const text = [
      'HX1',
      '#kcal', '9. Dez. 2026 um 08:30', '9. Dez. 2026 um 13:00', '10. Dez. 2026 um 07:45', '--', '650', '900,5', '420',
      '#eiweiss g', '9. Dez. 2026 um 08:30', '--', '95,5',
      '#kohlenhydrate', '9. Dez. 2026 um 13:00', '--', '120',
      '#fett', '9. Dez. 2026 um 13:00', '--', '55,25',
      '#gewicht', 'Gestern um 07:30', 'Heute um 07:31', '--', '84,6 kg', '84,2 kg',
      '#schritte', '09.12.2026 09:00', '09.12.2026 17:00', '--', '4.000', '3.500'
    ].join('\n');
    const b = parseShortcutText(text, T);
    expect(b.via).toBe('kurzbefehl');
    expect(b.warnings).toEqual([]);
    expect(b.days).toEqual([
      { date: '2026-12-09', apps: ['Apple Health'], kcal: 1551, protein: 95.5, carbs: 120, fat: 55.3 },
      { date: '2026-12-10', apps: ['Apple Health'], kcal: 420 }
    ]);
    expect(b.body).toEqual([
      { type: 'weight', date: '2026-12-09', time: '07:30', value: 84.6, app: null },
      { type: 'weight', date: '2026-12-10', time: '07:31', value: 84.2, app: null },
      { type: 'steps', date: '2026-12-09', time: null, value: 7500, app: null }
    ]);
    expect(b.workouts).toEqual([]);
  });

  it('Zeilenformat, englische Namen aus mehreren Wörtern und Einheiten (kJ, lb, mmol/L, Anteil)', () => {
    const text = [
      '#Dietary Energy kJ', 'Dec 9, 2026 at 8:30 AM;2500', 'Dec 9, 2026 at 1:00 PM;0',
      '#Body Mass lb', 'Dec 9, 2026 at 7:30 AM;185.6',
      '#Blood Pressure', 'Dec 9, 2026 at 7:20 AM;128;82', '2026-12-10 07:25;125/80',
      '#Blood Glucose', '2026-12-09 07:15;5.4',
      '#Body Fat', '2026-12-09 07:30;0.183',
      '#Resting Heart Rate', 'yesterday;58'
    ].join('\r\n');
    const b = parseShortcutText(text, T);
    expect(b.warnings).toEqual([]);
    expect(b.days).toEqual([{ date: '2026-12-09', apps: ['Apple Health'], kcal: 598 }]);
    expect(b.body).toEqual([
      { type: 'weight', date: '2026-12-09', time: '07:30', value: 84.19, app: null },
      { type: 'glucose', date: '2026-12-09', time: '07:15', value: 97.3, app: null },
      { type: 'bodyfat', date: '2026-12-09', time: '07:30', value: 18.3, app: null },
      { type: 'rhr', date: '2026-12-09', time: null, value: 58, app: null },
      { type: 'bp', date: '2026-12-09', time: '07:20', value: 128, value2: 82, app: null },
      { type: 'bp', date: '2026-12-10', time: '07:25', value: 125, value2: 80, app: null }
    ]);
  });

  it('oberer und unterer Blutdruck in getrennten Abschnitten werden über Datum und Uhrzeit gepaart', () => {
    const text = ['#systolisch', '2026-12-08 07:00', '2026-12-09 07:00', '--', '130', '127', '#diastolisch', '2026-12-08 07:00', '--', '85'].join('\n');
    const b = parseShortcutText(text, T);
    expect(b.body).toEqual([{ type: 'bp', date: '2026-12-08', time: '07:00', value: 130, value2: 85, app: null }]);
    expect(b.warnings).toEqual(['1 Blutdruckwert ohne passenden oberen oder unteren Wert übersprungen.']);
  });

  it('Blutzucker: mg/dL laut Einheit bleibt, auch bei kleinen Werten; Tabulatoren als Trenner', () => {
    expect(parseShortcutText('#blutzucker mg/dL\n2026-12-09 07:15\t30\n2026-12-09 12:00\t95', T).body.map((x) => x.value)).toEqual([30, 95]);
    expect(parseShortcutText('#glukose\n2026-12-09 07:15|5,4 mmol/L', T).body.map((x) => x.value)).toEqual([97.3]);
    expect(parseShortcutText('#glukose\n2026-12-09 07:15|97', T).body.map((x) => x.value)).toEqual([97]);
  });

  it('Hinweise statt stiller Fehler: unbekannte Abschnitte, falsche Anzahl, Unlesbares, Zukunft', () => {
    const text = [
      'Kopfzeile ohne Abschnitt',
      '#kcal', '2026-12-08', '2026-12-09', '--', '2000',
      '#vitamin', '2026-12-09', '--', '5',
      '#gewicht', '2026-12-11', '2026-12-09', '2026-12-09', '--', '84', '1000', 'abc',
      '#eiweiss', '2026-12-07', '2026-12-08', '--', '0', '0'
    ].join('\n');
    const b = parseShortcutText(text, T);
    expect(b.body).toEqual([]);
    expect(b.days).toEqual([]);
    expect(b.warnings).toEqual([
      '1 Zeile vor dem ersten Abschnitt ignoriert.',
      'Abschnitt „#kcal“: 2 Daten, aber 1 Werte – übersprungen.',
      'Unbekannter Abschnitt „#vitamin“ übersprungen.',
      '2 Werte nicht lesbar oder außerhalb plausibler Grenzen – übersprungen.',
      '1 Wert mit Datum in der Zukunft übersprungen.'
    ]);
  });

  it('Blutdruck mit unterem Wert über dem oberen wird nicht übernommen', () => {
    const b = parseShortcutText('#blutdruck\n2026-12-09 07:00;80;120', T);
    expect(b.body).toEqual([]);
    expect(b.warnings).toEqual(['1 Wert nicht lesbar oder außerhalb plausibler Grenzen – übersprungen.']);
  });

  it('ohne Abschnitte gibt es einen verständlichen Hinweis', () => {
    const b = parseShortcutText('Hallo\nWelt', T);
    expect(b.body).toEqual([]);
    expect(b.warnings[0]).toMatch(/kein Abschnitt/);
  });
});

describe('Zahlen mit Komma, Punkt und Tausendertrennzeichen', () => {
  it('löst mehrdeutige Schreibweisen über plausible Bereiche auf', () => {
    expect(parseAmount('1.250', 'kcal')?.value).toBe(1250);
    expect(parseAmount('1,250', 'kcal')?.value).toBe(1250);
    expect(parseAmount('1.234,5', 'kcal')?.value).toBe(1234.5);
    expect(parseAmount('2.500', 'steps')?.value).toBe(2500);
    expect(parseAmount('12,345', 'steps')?.value).toBe(12345);
    expect(parseAmount('12 345', 'steps')?.value).toBe(12345);
    expect(parseAmount('84.200', 'weight')?.value).toBe(84.2);
    expect(parseAmount('120.000', 'protein')?.value).toBe(120);
  });

  it('trennt Wert und Einheit und lehnt Unlesbares ab', () => {
    expect(parseAmount('84,6 kg', 'weight')).toEqual({ value: 84.6, unit: 'kg' });
    expect(parseAmount('5,4 mmol/L', 'glucose')).toEqual({ value: 5.4, unit: 'mmol/L' });
    expect(parseAmount('abc', 'kcal')).toBeNull();
    expect(parseAmount('', 'kcal')).toBeNull();
  });
});
