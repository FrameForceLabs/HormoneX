import { describe, expect, it } from 'vitest';
import { parseNum, parseLabValue, fmtNum, fmtSigned } from './num';
import { addDays, addMonths, diffDays, isoWeekday, isISODate, startOfWeek, fmtLong, relDays } from './date';
import { canConvert, convert, rangeState, findUnit, MARKER_BY_ID, factorLabel } from './units';
import { buildDay, perWeekDays, weeklySums, buildRange, versionAt, frequencyLabel } from './schedule';
import type { Dose, Entry, EntryVersion } from '../db/types';
import { buildIcs } from './ics';
import { toCsv } from './csv';
import { encryptText, decryptText } from './crypto';
import { plates } from './calc';

describe('Zahlen', () => {
  it('nimmt Komma und Punkt an', () => {
    expect(parseNum('84,2')).toBe(84.2);
    expect(parseNum('84.2')).toBe(84.2);
    expect(parseNum(' 1.234,5 ')).toBe(1234.5);
    expect(parseNum('1,234.5')).toBe(1234.5);
    expect(parseNum('1.000.000')).toBe(1000000);
    expect(parseNum('abc')).toBeNull();
    expect(parseNum('')).toBeNull();
    expect(parseNum('1,2,3')).toBeNull();
    expect(parseNum('-3,5')).toBe(-3.5);
  });
  it('zeigt deutsch an', () => {
    expect(fmtNum(84.2)).toBe('84,2');
    expect(fmtNum(2900, 0)).toBe('2.900');
    expect(fmtSigned(-0.4)).toBe('−0,4');
    expect(fmtSigned(0)).toBe('±0');
  });
  it('liest Laborwerte wie gedruckt', () => {
    expect(parseLabValue('<0,5')).toEqual({ qualifier: '<', value: 0.5 });
    expect(parseLabValue('> 100')).toEqual({ qualifier: '>', value: 100 });
    expect(parseLabValue('12,3')).toEqual({ qualifier: '=', value: 12.3 });
    expect(parseLabValue('n.b.')).toBeNull();
  });
});

describe('Datum', () => {
  it('rechnet in Kalendertagen', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(diffDays('2026-03-01', '2026-04-01')).toBe(31);
    expect(diffDays('2026-10-01', '2026-11-01')).toBe(31);
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
  });
  it('Wochentage und Formate', () => {
    expect(isoWeekday('2026-12-09')).toBe(3); // Mittwoch
    expect(startOfWeek('2026-12-09')).toBe('2026-12-07');
    expect(fmtLong('2026-12-09')).toBe('Mittwoch, 9. Dezember');
    expect(isISODate('2026-02-30')).toBe(false);
    expect(relDays('2026-12-06', '2026-12-09')).toBe('vor 3 Tagen');
  });
});

describe('Einheiten', () => {
  it('erkennt Aliasse und lehnt Unsicheres ab', () => {
    expect(canConvert('lh', 'IU/L', 'mIU/mL')).toBe(true);
    expect(convert('lh', 5, 'IU/L', 'mIU/mL')).toBe(5);
    expect(canConvert('lpa', 'nmol/L', 'mg/dL')).toBe(false);
    expect(canConvert(null, 'mg', 'g')).toBe(false);
    expect(canConvert(null, 'ng/dL', 'ng/dl')).toBe(true);
    expect(findUnit(MARKER_BY_ID.get('testo')!, 'ng/dl')?.unit).toBe('ng/dL');
    expect(findUnit(MARKER_BY_ID.get('tsh')!, 'uIU/mL')?.unit).toBe('mU/L');
  });
  it('HbA1c nichtlinear, Formel sichtbar', () => {
    expect(Math.round(convert('hba1c', 6.5, '%', 'mmol/mol')!)).toBe(48);
    expect(convert('hba1c', 48, 'mmol/mol', '%')!).toBeCloseTo(6.54, 2);
    expect(factorLabel('hba1c', '%', 'mmol/mol')).toBe('(% − 2,15) × 10,929');
  });
  it('Referenz wie gedruckt bewerten, nur wenn eindeutig', () => {
    expect(rangeState(15, '=', { type: 'range', low: 8.6, high: 29 })).toBe('innerhalb');
    expect(rangeState(35, '=', { type: 'range', low: 8.6, high: 29 })).toBe('oberhalb');
    expect(rangeState(0.4, '<', { type: 'lt', high: 1 })).toBe('innerhalb');
    expect(rangeState(0.5, '<', { type: 'range', low: 0.1, high: 1 })).toBeNull();
    expect(rangeState(5, '=', { type: 'none' })).toBeNull();
  });
});

const entry = (id: string, start: string, end?: string): Entry => ({ id, name: id, kind: 'supplement', startDate: start, endDate: end ?? null, createdAt: 1 });
const version = (entryId: string, validFrom: string, dose: number, extra: Partial<EntryVersion> = {}): EntryVersion => ({
  id: `${entryId}-${validFrom}`, entryId, validFrom, dose, unit: 'mg', frequency: { type: 'daily' }, slots: ['morgens'], route: 'oral', createdAt: 1, ...extra
});

describe('Einnahmen', () => {
  const entries = [entry('Magnesium', '2026-12-01')];
  const versions = [version('Magnesium', '2026-12-01', 400, { slots: ['abends'] }), version('Magnesium', '2026-12-08', 300, { slots: ['abends'] })];

  it('nichts gilt als genommen, bevor es bestätigt ist; Vergangenes heißt unbestätigt', () => {
    const past = buildDay('2026-12-05', '2026-12-09', { entries, versions, doses: [] });
    expect(past).toHaveLength(1);
    expect(past[0]!.status).toBe('open');
    expect(past[0]!.display).toBe('unconfirmed');
    const today = buildDay('2026-12-09', '2026-12-09', { entries, versions, doses: [] });
    expect(today[0]!.display).toBe('open');
  });
  it('Änderungen gelten ab Datum, Historie bleibt', () => {
    expect(versionAt(versions, '2026-12-07')!.dose).toBe(400);
    expect(versionAt(versions, '2026-12-08')!.dose).toBe(300);
    expect(buildDay('2026-12-07', '2026-12-09', { entries, versions, doses: [] })[0]!.amount).toBe(400);
  });
  it('gespeicherte Einnahme ersetzt Plan ohne Duplikat; verschobene Tageszeit', () => {
    const d: Dose = { id: 'x', entryId: 'Magnesium', planKey: 'Magnesium|2026-12-09|abends', plannedDate: '2026-12-09', plannedSlot: 'abends', date: '2026-12-09', slot: 'morgens', time: '07:10', status: 'taken', amount: 300, unit: 'mg', route: 'oral', extra: false, updatedAt: 1 };
    const day = buildDay('2026-12-09', '2026-12-09', { entries, versions, doses: [d] });
    expect(day).toHaveLength(1);
    expect(day[0]!.slot).toBe('morgens');
    expect(day[0]!.display).toBe('taken');
  });
  it('Einzeldosis erscheint zusätzlich', () => {
    const d: Dose = { id: 'e', entryId: 'Magnesium', planKey: 'extra|e', date: '2026-12-09', slot: 'mittags', status: 'taken', amount: 100, unit: 'mg', route: 'oral', extra: true, updatedAt: 1 };
    expect(buildDay('2026-12-09', '2026-12-09', { entries, versions, doses: [d] })).toHaveLength(2);
  });
  it('Ende des Eintrags beendet den Plan', () => {
    const e2 = [entry('Magnesium', '2026-12-01', '2026-12-03')];
    expect(buildDay('2026-12-04', '2026-12-09', { entries: e2, versions, doses: [] })).toHaveLength(0);
  });
  it('X-mal pro Woche gleichmäßig verteilt; Wochentage', () => {
    expect(perWeekDays(2)).toEqual([1, 4]);
    expect(perWeekDays(3)).toEqual([1, 3, 5]);
    expect(perWeekDays(7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(frequencyLabel({ type: 'weekdays', days: [5, 1] })).toBe('Mo, Fr');
  });
  it('Wochensummen je Einheit, nie gemischt', () => {
    const ents = [entry('A', '2026-12-07')];
    const vers = [version('A', '2026-12-07', 10), version('A', '2026-12-10', 1, { unit: 'ml' })];
    const range = buildRange('2026-12-07', '2026-12-13', '2026-12-13', { entries: ents, versions: vers, doses: [] });
    const sums = weeklySums(range);
    expect(sums).toHaveLength(2);
    expect(sums.find((s) => s.unit === 'mg')!.planned).toBe(30);
    expect(sums.find((s) => s.unit === 'ml')!.planned).toBe(4);
    expect(sums.every((s) => s.taken === 0)).toBe(true);
  });
});

describe('Export-Formate', () => {
  it('ICS mit lokaler Zeit und Erinnerung', () => {
    const ics = buildIcs([{ uid: '1', date: '2026-12-09', time: '08:00', title: 'Erinnerung', alarmMin: 0 }]);
    expect(ics).toContain('DTSTART:20261209T080000');
    expect(ics).toContain('BEGIN:VALARM');
  });
  it('CSV mit Semikolon und Dezimalkomma', () => {
    expect(toCsv(['a', 'b'], [[1.5, 'x;y']])).toBe('﻿a;b\r\n1,5;"x;y"');
  });
  it('Verschlüsselung AES-GCM rund', async () => {
    const env = await encryptText('geheim', 'pw', 1000);
    expect(await decryptText(env, 'pw')).toBe('geheim');
    await expect(decryptText(env, 'falsch')).rejects.toThrow('Passwort');
  });
  it('Scheibenrechner meldet Rest', () => {
    expect(plates(101, 20)!.remainder).toBe(1);
    expect(plates(10, 20)).toBeNull();
  });
});
