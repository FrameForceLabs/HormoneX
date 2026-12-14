import { describe, expect, it } from 'vitest';
import { generateSnapshot } from '../data/mock';
import {
  budgetLevel,
  budgetStates,
  byCategory,
  compareWithPreviousMonth,
  cumulativeByDay,
  groupByDay,
  subscriptionMonthly,
  sumSpent,
  weekdayAverages
} from './stats';
import type { Transaction } from './types';

const tx = (p: Partial<Transaction>): Transaction => ({
  id: Math.random().toString(36),
  date: '2026-12-10T12:00:00',
  amount: -1000,
  merchant: 'Test',
  merchantRaw: 'TEST',
  category: 'lebensmittel',
  kind: 'ausgabe',
  source: 'liga',
  method: 'girocard',
  ...p
});

describe('Summen', () => {
  it('Umbuchungen und Einnahmen zählen nicht als Ausgaben', () => {
    const list = [
      tx({ amount: -2000 }),
      tx({ amount: -20000, kind: 'umbuchung', category: null, merchant: 'Revolut-Aufladung' }),
      tx({ amount: 287463, kind: 'einnahme', category: null })
    ];
    expect(sumSpent(list)).toBe(2000);
  });

  it('Kategorien in fester Reihenfolge mit Anteilen', () => {
    const s = byCategory([tx({ amount: -3000 }), tx({ amount: -1000, category: 'essen' })]);
    expect(s.map((x) => x.id).slice(0, 2)).toEqual(['lebensmittel', 'essen']);
    expect(s[0]!.share).toBeCloseTo(0.75);
    expect(s.reduce((a, b) => a + b.share, 0)).toBeCloseTo(1);
  });

  it('Vergleich mit dem Vormonat nutzt denselben Zeitraum', () => {
    const today = new Date(2026, 11, 14);
    const list = [
      tx({ date: '2026-12-05T10:00:00', amount: -8800 }),
      tx({ date: '2026-11-05T10:00:00', amount: -10000 }),
      tx({ date: '2026-11-20T10:00:00', amount: -50000 }) // nach dem 14. → zählt nicht
    ];
    const c = compareWithPreviousMonth(list, today);
    expect(c.current).toBe(8800);
    expect(c.previous).toBe(10000);
    expect(c.delta).toBeCloseTo(-0.12);
  });

  it('kumulierter Verlauf', () => {
    const list = [tx({ date: '2026-12-01T10:00:00', amount: -100 }), tx({ date: '2026-12-03T10:00:00', amount: -50 })];
    expect(cumulativeByDay(list, new Date(2026, 11, 1), 4)).toEqual([100, 100, 150, 150]);
  });

  it('Wochentag-Durchschnitt teilt durch die Anzahl der Tage', () => {
    // 7.12.2026 ist ein Montag
    const list = [tx({ date: '2026-12-07T10:00:00', amount: -1400 })];
    const avg = weekdayAverages(list, { from: new Date(2026, 11, 7), to: new Date(2026, 11, 20) });
    expect(avg[0]).toBe(700); // zwei Montage im Zeitraum
    expect(avg[1]).toBe(0);
  });

  it('Gruppierung nach Tag', () => {
    const g = groupByDay([tx({ date: '2026-12-10T12:00:00' }), tx({ date: '2026-12-10T09:00:00' }), tx({ date: '2026-12-09T09:00:00' })]);
    expect(g.map((x) => x.items.length)).toEqual([2, 1]);
    expect(g[0]!.spent).toBe(2000);
  });
});

describe('Budgets', () => {
  it('Stufen: ok < 80 % ≤ knapp ≤ 100 % < überschritten', () => {
    expect(budgetLevel(0.5)).toBe('ok');
    expect(budgetLevel(0.8)).toBe('knapp');
    expect(budgetLevel(1)).toBe('knapp');
    expect(budgetLevel(1.01)).toBe('ueber');
  });
  it('Abos: jährliche Abos anteilig pro Monat', () => {
    expect(
      subscriptionMonthly([
        { id: 'a', merchant: 'A', category: 'abos', amount: 1200, interval: 'monatlich', nextDate: '2026-12-20', method: 'paypal', source: 'liga' },
        { id: 'b', merchant: 'B', category: 'abos', amount: 12000, interval: 'jaehrlich', nextDate: '2027-01-20', method: 'paypal', source: 'liga' }
      ])
    ).toBe(2200);
  });
});

describe('Beispieldaten', () => {
  const today = new Date(2026, 11, 14, 10, 30);
  const snap = generateSnapshot(today);

  it('sind bei gleichem Datum identisch (Seed)', () => {
    expect(generateSnapshot(today).transactions.map((t) => t.amount)).toEqual(snap.transactions.map((t) => t.amount));
  });
  it('reichen ca. 3½ Monate zurück und nicht in die Zukunft', () => {
    const dates = snap.transactions.map((t) => t.date).sort();
    expect(dates[0]!.slice(0, 7)).toBe('2026-09');
    expect(new Date(dates[dates.length - 1]!) <= today).toBe(true);
  });
  it('enthalten alle Arten: Ausgaben, Gehalt, Umbuchungen, PayPal, Apple Pay', () => {
    const t = snap.transactions;
    expect(t.some((x) => x.merchant === 'Gehalt' && x.kind === 'einnahme')).toBe(true);
    expect(t.some((x) => x.kind === 'umbuchung')).toBe(true);
    expect(t.some((x) => x.method === 'paypal' && x.source === 'liga')).toBe(true);
    expect(t.some((x) => x.method === 'apple_pay' && x.source === 'revolut')).toBe(true);
    expect(t.every((x) => Number.isInteger(x.amount))).toBe(true);
  });
  it('zeigen in der Demo alle Budget-Zustände', () => {
    const b = budgetStates(snap.transactions, snap.budgets, today);
    const levels = b.categories.filter((c) => c.budget > 0).map((c) => c.level);
    expect(levels).toContain('ueber');
    expect(levels).toContain('knapp');
    expect(levels).toContain('ok');
  });
  it('Netflix ist in 3 Tagen fällig, TAN läuft in 5 Tagen ab', () => {
    expect(snap.subscriptions.find((s) => s.merchant === 'Netflix')!.nextDate).toBe('2026-12-17');
    expect(snap.accounts.find((a) => a.id === 'liga')!.tanValidUntil).toBe('2026-12-19');
  });
});
