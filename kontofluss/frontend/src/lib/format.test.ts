import { describe, expect, it } from 'vitest';
import { daysBetween, formatAgo, formatDayHeading, formatEuro, formatPercent, formatRelativeDays, MINUS } from './format';

// Intl setzt zwischen Zahl und € ein geschütztes Leerzeichen (U+00A0)
const nb = (s: string) => s.replace(/ /g, ' ');

describe('formatEuro', () => {
  it('formatiert deutsch: 1.234,56 €', () => {
    expect(formatEuro(123456)).toBe(nb('1.234,56 €'));
    expect(formatEuro(5)).toBe(nb('0,05 €'));
    expect(formatEuro(100000000)).toBe(nb('1.000.000,00 €'));
  });
  it('Vorzeichen: Ausgaben mit echtem Minus, Einnahmen mit +', () => {
    expect(formatEuro(-1299)).toBe(MINUS + nb('12,99 €'));
    expect(formatEuro(287463, { sign: 'always' })).toBe(nb('+2.874,63 €'));
    expect(formatEuro(-1299, { sign: 'none' })).toBe(nb('12,99 €'));
    expect(formatEuro(0, { sign: 'always' })).toBe(nb('0,00 €'));
  });
  it('gerundet ohne Nachkommastellen', () => {
    expect(formatEuro(135000, { round: true })).toBe(nb('1.350 €'));
  });
});

describe('Datum', () => {
  const today = new Date(2026, 11, 14, 10, 0);
  it('Tagesüberschriften', () => {
    expect(formatDayHeading(new Date(2026, 11, 14), today)).toBe('Heute');
    expect(formatDayHeading(new Date(2026, 11, 13), today)).toBe('Gestern');
    expect(formatDayHeading(new Date(2026, 11, 11), today)).toBe('Freitag, 11. Dezember');
  });
  it('relative Tage', () => {
    expect(formatRelativeDays(new Date(2026, 11, 17), today)).toBe('in 3 Tagen');
    expect(formatRelativeDays(new Date(2026, 11, 15), today)).toBe('morgen');
  });
  it('Tage zwischen zwei Daten auch über die Zeitumstellung', () => {
    expect(daysBetween(new Date(2026, 2, 28), new Date(2026, 2, 30))).toBe(2);
    expect(daysBetween(new Date(2026, 9, 24), new Date(2026, 9, 26))).toBe(2);
  });
  it('„vor x Std.“', () => {
    expect(formatAgo(new Date(2026, 11, 14, 7, 0), today)).toBe('vor 3 Std.');
    expect(formatAgo(new Date(2026, 11, 13, 3, 0), today)).toBe('gestern, 03:00');
  });
  it('Prozent mit Leerzeichen', () => {
    expect(formatPercent(0.12)).toBe(nb('12 %'));
  });
});
