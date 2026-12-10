import { describe, expect, it } from 'vitest';
import { parseLooseDateTime as p } from './datetime';

const T = '2026-12-10';

describe('Datum und Uhrzeit aus Kurzbefehlen', () => {
  it('relative Angaben wie „Heute um 08:05“', () => {
    expect(p('heute', T)).toEqual({ date: '2026-12-10', time: null });
    expect(p('Heute um 08:05', T)).toEqual({ date: '2026-12-10', time: '08:05' });
    expect(p('Gestern, 21:30', T)).toEqual({ date: '2026-12-09', time: '21:30' });
    expect(p('Vorgestern um 7:00', T)).toEqual({ date: '2026-12-08', time: '07:00' });
    expect(p('Yesterday at 9:15 PM', T)).toEqual({ date: '2026-12-09', time: '21:15' });
    expect(p('Today at 12:05 AM', T)).toEqual({ date: '2026-12-10', time: '00:05' });
  });

  it('ISO 8601 ohne Zeitzone bleibt, wie es ist', () => {
    expect(p('2026-12-09', T)).toEqual({ date: '2026-12-09', time: null });
    expect(p('2026-12-09 07:30', T)).toEqual({ date: '2026-12-09', time: '07:30' });
    expect(p('2026-12-09T07:30:15', T)).toEqual({ date: '2026-12-09', time: '07:30' });
  });

  it('ISO 8601 mit Zeitzone wird in Ortszeit umgerechnet (Winter- und Sommerzeit)', () => {
    expect(p('2026-12-09T06:30:00Z', T)).toEqual({ date: '2026-12-09', time: '07:30' });
    expect(p('2026-12-09T06:30:00.000Z', T)).toEqual({ date: '2026-12-09', time: '07:30' });
    expect(p('2026-12-09T07:30:00+01:00', T)).toEqual({ date: '2026-12-09', time: '07:30' });
    expect(p('2026-12-09T07:30:00+0100', T)).toEqual({ date: '2026-12-09', time: '07:30' });
    expect(p('2026-12-09T23:30:00-05:00', T)).toEqual({ date: '2026-12-10', time: '05:30' });
    expect(p('2026-07-01T06:00:00Z', T)).toEqual({ date: '2026-07-01', time: '08:00' });
  });

  it('deutsche Kurzformen', () => {
    expect(p('9.12.2026', T)).toEqual({ date: '2026-12-09', time: null });
    expect(p('09.12.26, 07:30', T)).toEqual({ date: '2026-12-09', time: '07:30' });
    expect(p('09.12.2026 um 7:30', T)).toEqual({ date: '2026-12-09', time: '07:30' });
  });

  it('ausgeschriebene Monate auf Deutsch und Englisch, auch mit schmalem Leerzeichen vor AM/PM', () => {
    expect(p('10. Dez. 2026 um 08:00', T)).toEqual({ date: '2026-12-10', time: '08:00' });
    expect(p('3. März 2026 um 7:05', T)).toEqual({ date: '2026-03-03', time: '07:05' });
    expect(p('10. Dezember 2026', T)).toEqual({ date: '2026-12-10', time: null });
    expect(p('Dec 10, 2026 at 8:00 AM', T)).toEqual({ date: '2026-12-10', time: '08:00' });
    expect(p('Dec 9, 2026 at 12:15 AM', T)).toEqual({ date: '2026-12-09', time: '00:15' });
    expect(p('Dec 9, 2026 at 12:15 PM', T)).toEqual({ date: '2026-12-09', time: '12:15' });
    expect(p('Dec 9, 2026 at 8:00 PM', T)).toEqual({ date: '2026-12-09', time: '20:00' });
    expect(p('9 Dec 2026', T)).toEqual({ date: '2026-12-09', time: null });
    expect(p('December 9, 2026', T)).toEqual({ date: '2026-12-09', time: null });
    expect(p('9. Dez. 2026 um 8:00 nachm.', T)).toEqual({ date: '2026-12-09', time: '20:00' });
  });

  it('ungültige Angaben werden abgelehnt statt geraten', () => {
    expect(p('', T)).toBeNull();
    expect(p('Montag', T)).toBeNull();
    expect(p('31.02.2026', T)).toBeNull();
    expect(p('2026-13-01', T)).toBeNull();
    expect(p('2026-02-30T10:00:00Z', T)).toBeNull();
    expect(p('Foo 9, 2026', T)).toBeNull();
    expect(p('heute um 25:00', T)).toEqual({ date: '2026-12-10', time: null });
  });
});
