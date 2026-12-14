/**
 * Rechenlogik für Dashboard, Statistik und Budgets.
 * Reine Funktionen ohne React – dadurch leicht zu testen (siehe stats.test.ts).
 * Ab Phase 2 liefert das Backend dieselben Zahlen über GET /api/statistik.
 */
import { CATEGORY_ORDER } from './categories';
import { addDays, daysInMonth, isoDay, monthKey, parseLocal, startOfDay } from './format';
import type { Budgets, CategoryId, Channel, Subscription, Transaction } from './types';

export const isExpense = (t: Transaction) => t.kind === 'ausgabe';
export const isIncome = (t: Transaction) => t.kind === 'einnahme';

/** Ausgaben als positive Cent-Summe */
export function sumSpent(txs: Transaction[]): number {
  return txs.reduce((s, t) => (isExpense(t) ? s - t.amount : s), 0);
}
export function sumIncome(txs: Transaction[]): number {
  return txs.reduce((s, t) => (isIncome(t) ? s + t.amount : s), 0);
}

export function channelOf(t: Pick<Transaction, 'method' | 'source'>): Channel {
  if (t.method === 'apple_pay') return 'apple_pay';
  if (t.method === 'paypal') return 'paypal';
  if (t.source === 'revolut') return 'revolut';
  if (t.source === 'csv') return 'csv';
  return 'liga';
}

export interface Range {
  /** inklusive, Tagesbeginn */
  from: Date;
  /** inklusive, Tagesbeginn */
  to: Date;
}

export function inRange(t: Transaction, r: Range): boolean {
  const day = t.date.slice(0, 10);
  return day >= isoDay(r.from) && day <= isoDay(r.to);
}

export function monthRange(d: Date): Range {
  return { from: new Date(d.getFullYear(), d.getMonth(), 1), to: new Date(d.getFullYear(), d.getMonth() + 1, 0) };
}

/** Laufender Monat bis heute */
export function monthToDate(today: Date): Range {
  return { from: new Date(today.getFullYear(), today.getMonth(), 1), to: startOfDay(today) };
}

/**
 * Vergleich mit dem Vormonat zum gleichen Zeitpunkt
 * (z. B. 1.–14. Dezember gegen 1.–14. November).
 */
export function compareWithPreviousMonth(txs: Transaction[], today: Date) {
  const cur = sumSpent(txs.filter((t) => inRange(t, monthToDate(today))));
  const prevMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastDay = Math.min(today.getDate(), daysInMonth(prevMonth));
  const prevRange: Range = { from: prevMonth, to: new Date(prevMonth.getFullYear(), prevMonth.getMonth(), lastDay) };
  const prev = sumSpent(txs.filter((t) => inRange(t, prevRange)));
  const delta = prev === 0 ? 0 : (cur - prev) / prev;
  return { current: cur, previous: prev, delta, previousMonth: prevMonth };
}

export interface CategorySlice {
  id: CategoryId;
  amount: number;
  share: number;
  count: number;
}

/** Ausgaben je Kategorie in fester Reihenfolge (auch Kategorien mit 0 €) */
export function byCategory(txs: Transaction[]): CategorySlice[] {
  const sums = new Map<CategoryId, { amount: number; count: number }>();
  for (const t of txs) {
    if (!isExpense(t) || !t.category) continue;
    const e = sums.get(t.category) ?? { amount: 0, count: 0 };
    e.amount += -t.amount;
    e.count++;
    sums.set(t.category, e);
  }
  const total = [...sums.values()].reduce((s, e) => s + e.amount, 0);
  return CATEGORY_ORDER.map((id) => {
    const e = sums.get(id) ?? { amount: 0, count: 0 };
    return { id, amount: e.amount, count: e.count, share: total ? e.amount / total : 0 };
  });
}

export interface MonthTotal {
  key: string;
  month: Date;
  spent: number;
  income: number;
}

/** Summen der letzten n Monate (ältester zuerst) */
export function monthlyTotals(txs: Transaction[], today: Date, n: number): MonthTotal[] {
  const out: MonthTotal[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const month = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const key = monthKey(month);
    const inMonth = txs.filter((t) => t.date.startsWith(key));
    out.push({ key, month, spent: sumSpent(inMonth), income: sumIncome(inMonth) });
  }
  return out;
}

/** Kumulierte Ausgaben Tag für Tag (Index 0 = Tag 1). Für den Linienverlauf. */
export function cumulativeByDay(txs: Transaction[], month: Date, untilDay?: number): number[] {
  const key = monthKey(month);
  const days = untilDay ?? daysInMonth(month);
  const perDay = new Array<number>(days).fill(0);
  for (const t of txs) {
    if (!isExpense(t) || !t.date.startsWith(key)) continue;
    const d = Number(t.date.slice(8, 10));
    if (d <= days) perDay[d - 1]! += -t.amount;
  }
  let run = 0;
  return perDay.map((v) => (run += v));
}

export interface MerchantTotal {
  merchant: string;
  amount: number;
  count: number;
  category: CategoryId | null;
}

export function topMerchants(txs: Transaction[], n = 6): MerchantTotal[] {
  const m = new Map<string, MerchantTotal>();
  for (const t of txs) {
    if (!isExpense(t)) continue;
    const e = m.get(t.merchant) ?? { merchant: t.merchant, amount: 0, count: 0, category: t.category };
    e.amount += -t.amount;
    e.count++;
    m.set(t.merchant, e);
  }
  return [...m.values()].sort((a, b) => b.amount - a.amount).slice(0, n);
}

/**
 * Durchschnittliche Ausgaben je Wochentag (Mo … So).
 * Geteilt wird durch die Anzahl dieses Wochentags im Zeitraum – auch Tage ohne Ausgaben zählen.
 */
export function weekdayAverages(txs: Transaction[], r: Range): number[] {
  const sums = new Array<number>(7).fill(0);
  const counts = new Array<number>(7).fill(0);
  for (let d = new Date(r.from); d <= r.to; d = addDays(d, 1)) counts[(d.getDay() + 6) % 7]!++;
  for (const t of txs) {
    if (!isExpense(t) || !inRange(t, r)) continue;
    sums[(parseLocal(t.date).getDay() + 6) % 7]! += -t.amount;
  }
  return sums.map((s, i) => (counts[i] ? Math.round(s / counts[i]!) : 0));
}

export function daysInRange(r: Range): number {
  return Math.round((r.to.getTime() - r.from.getTime()) / 86_400_000) + 1;
}

/** Durchschnitt pro Tag im Zeitraum */
export function averagePerDay(txs: Transaction[], r: Range): number {
  const spent = sumSpent(txs.filter((t) => inRange(t, r)));
  return Math.round(spent / daysInRange(r));
}

// ------------------------------------------------------------ Budgets

export type BudgetLevel = 'ok' | 'knapp' | 'ueber';

/** Ab 80 % „knapp“ (Bernstein), über 100 % „überschritten“ (Korallenrot). */
export function budgetLevel(ratio: number): BudgetLevel {
  if (ratio > 1) return 'ueber';
  if (ratio >= 0.8) return 'knapp';
  return 'ok';
}

export interface BudgetState {
  id: CategoryId | 'total';
  spent: number;
  budget: number;
  ratio: number;
  level: BudgetLevel;
}

export function budgetStates(txs: Transaction[], budgets: Budgets, today: Date): { total: BudgetState; categories: BudgetState[] } {
  const monthTx = txs.filter((t) => inRange(t, monthToDate(today)));
  const slices = byCategory(monthTx);
  const spentTotal = sumSpent(monthTx);
  const mk = (id: CategoryId | 'total', spent: number, budget: number): BudgetState => {
    const ratio = budget > 0 ? spent / budget : 0;
    return { id, spent, budget, ratio, level: budgetLevel(ratio) };
  };
  return {
    total: mk('total', spentTotal, budgets.total),
    categories: slices.map((s) => mk(s.id, s.amount, budgets.categories[s.id] ?? 0))
  };
}

// ------------------------------------------------------------ Abos

/** Monatliche Kosten aller Abos (jährliche anteilig /12) */
export function subscriptionMonthly(subs: Subscription[]): number {
  return Math.round(subs.reduce((s, a) => s + (a.interval === 'monatlich' ? a.amount : a.amount / 12), 0));
}
export function subscriptionYearly(subs: Subscription[]): number {
  return subs.reduce((s, a) => s + (a.interval === 'monatlich' ? a.amount * 12 : a.amount), 0);
}

// ------------------------------------------------------------ Gruppierung

export interface DayGroup {
  day: string;
  date: Date;
  items: Transaction[];
  /** Summe der Ausgaben dieses Tages (positiv) */
  spent: number;
}

/** Gruppiert nach Tag, neueste zuerst. Erwartet absteigend sortierte Liste. */
export function groupByDay(txs: Transaction[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const t of txs) {
    const day = t.date.slice(0, 10);
    let g = groups[groups.length - 1];
    if (!g || g.day !== day) {
      g = { day, date: parseLocal(day), items: [], spent: 0 };
      groups.push(g);
    }
    g.items.push(t);
    if (isExpense(t)) g.spent += -t.amount;
  }
  return groups;
}
