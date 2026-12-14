import { describe, expect, it } from 'vitest';
import { generateSnapshot } from '../data/mock';
import { applyFilters, EMPTY_FILTERS, normalize } from './filter';
import { channelOf } from './stats';

const today = new Date(2026, 11, 14, 10, 30);
const { transactions } = generateSnapshot(today);

describe('Filter', () => {
  it('Suche findet Umlaute auch ohne Umlaut', () => {
    expect(normalize('ALDI SÜD')).toBe('aldi sued');
    const r = applyFilters(transactions, { ...EMPTY_FILTERS, query: 'aldi sued' }, today);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((t) => t.merchant === 'ALDI SÜD')).toBe(true);
  });
  it('Quelle PayPal', () => {
    const r = applyFilters(transactions, { ...EMPTY_FILTERS, channels: ['paypal'] }, today);
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((t) => channelOf(t) === 'paypal')).toBe(true);
  });
  it('Zeitraum dieser Monat + Kategorie + Betrag', () => {
    const r = applyFilters(transactions, { ...EMPTY_FILTERS, period: 'monat', categories: ['lebensmittel'], min: 10 }, today);
    expect(r.every((t) => t.date.startsWith('2026-12') && t.category === 'lebensmittel' && Math.abs(t.amount) >= 1000)).toBe(true);
  });
});
