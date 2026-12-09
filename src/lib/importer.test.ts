import { describe, expect, it } from 'vitest';
import { buildBodyRows, buildLabRows, guessColumn, parseImportDate, parseImportTime, parseRefText, splitHeader } from './importer';
import { KG_PER_LB } from './num';

describe('Import: Datum und Zeit', () => {
  it('erkennt gängige Formate', () => {
    expect(parseImportDate('2024-03-01')).toBe('2024-03-01');
    expect(parseImportDate('01.03.2024')).toBe('2024-03-01');
    expect(parseImportDate('1.3.24')).toBe('2024-03-01');
    expect(parseImportDate('01/03/2024')).toBe('2024-03-01');
    expect(parseImportDate('2024-03-01 07:30')).toBe('2024-03-01');
    expect(parseImportDate(new Date(Date.UTC(2024, 2, 1)))).toBe('2024-03-01');
    expect(parseImportDate(45352)).toBe('2024-03-01'); // Excel-Seriennummer
  });
  it('lehnt Unsinn ab', () => {
    expect(parseImportDate('31.02.2024')).toBeNull();
    expect(parseImportDate('abc')).toBeNull();
    expect(parseImportDate(84.2)).toBeNull();
  });
  it('liest Uhrzeiten', () => {
    expect(parseImportTime('07:05')).toBe('07:05');
    expect(parseImportTime('01.03.2024 7.30 Uhr')).toBe('07:30');
    expect(parseImportTime(0.5)).toBe('12:00');
    expect(parseImportTime('25:00')).toBeNull();
  });
});

describe('Import: Referenz wie gedruckt', () => {
  it('Spanne, kleiner, größer, sonst keine', () => {
    expect(parseRefText('8,64 – 29,0')).toEqual({ refType: 'range', refLow: 8.64, refHigh: 29 });
    expect(parseRefText('< 5,0')).toEqual({ refType: 'lt', refLow: null, refHigh: 5 });
    expect(parseRefText('>30')).toEqual({ refType: 'gt', refLow: 30, refHigh: null });
    expect(parseRefText('siehe Befund').refType).toBe('none');
    expect(parseRefText('10 - 5').refType).toBe('none');
  });
});

describe('Import: Körperwerte', () => {
  const grid = [['Datum', 'Gewicht (lb)', 'Notiz'], ['01.03.2024', '185,6', 'morgens'], ['02.03.2024', 'x', ''], ['', '', ''], ['2099-01-01', '180', '']];
  it('ordnet Spalten zu, rechnet um und meldet Fehler je Zeile', () => {
    const { headers, rows } = splitHeader(grid, true);
    expect(headers).toEqual(['Datum', 'Gewicht (lb)', 'Notiz']);
    expect(rows).toHaveLength(3); // Leerzeile entfernt
    const map = { date: guessColumn(headers, ['datum', 'date']), time: -1, value: guessColumn(headers, ['gewicht', 'weight']), value2: -1, note: guessColumn(headers, ['notiz']) };
    expect(map).toEqual({ date: 0, time: -1, value: 1, value2: -1, note: 2 });
    const res = buildBodyRows(rows, map, 'weight', KG_PER_LB, '2026-12-09');
    expect(res.ok).toHaveLength(1);
    expect(res.ok[0]).toMatchObject({ date: '2024-03-01', value: 84.19, note: 'morgens' });
    expect(res.errors.map((e) => e.message)).toEqual(['Kein Zahlenwert', 'Datum liegt in der Zukunft']);
  });
  it('Blutdruck braucht beide Werte', () => {
    const res = buildBodyRows([['2024-03-01', 120, 80], ['2024-03-02', 125, null]], { date: 0, time: -1, value: 1, value2: 2, note: -1 }, 'bp');
    expect(res.ok).toHaveLength(1);
    expect(res.errors[0]?.message).toBe('Unterer Blutdruckwert fehlt');
  });
});

describe('Import: Laborwerte', () => {
  it('übernimmt Wert und Referenz wie gedruckt und erkennt Marker nur mit bekannter Einheit', () => {
    const rows = [
      ['01.03.2024', 'Testosteron gesamt', '18,4', 'nmol/L', '8,64 - 29,0', 'Labor A'],
      ['01.03.2024', 'Östradiol', '<20', 'pg/mL', '', 'Labor A'],
      ['01.03.2024', 'Testosteron gesamt', '5', 'Fantasie', '', ''],
      ['01.03.2024', 'Ferritin', 'abc', 'ng/mL', '', '']
    ];
    const res = buildLabRows(rows, { date: 0, name: 1, value: 2, unit: 3, ref: 4, lab: 5 });
    expect(res.ok).toHaveLength(3);
    expect(res.ok[0]).toMatchObject({ markerId: 'testo', value: 18.4, qualifier: '=', refType: 'range', refLow: 8.64, refHigh: 29, refRaw: '8,64 - 29,0', lab: 'Labor A' });
    expect(res.ok[1]).toMatchObject({ markerId: 'e2', value: 20, qualifier: '<', refType: 'none' });
    expect(res.ok[2]).toMatchObject({ markerId: null, unit: 'Fantasie' });
    expect(res.errors).toEqual([{ row: 4, message: 'Wert nicht erkannt' }]);
  });
});
