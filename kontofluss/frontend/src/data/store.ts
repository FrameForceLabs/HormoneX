/**
 * Zentraler Zustand der App (kleiner eigener Store, ohne zusätzliche Bibliothek).
 *
 * Phase 1: Alle Daten kommen aus `mock.ts` und leben nur im Speicher.
 * Phase 2: Die markierten Stellen (→ API) rufen dann das FastAPI-Backend auf.
 */
import { useSyncExternalStore } from 'react';
import { addDays, isoDay, isoLocal } from '../lib/format';
import type { CategoryId, Snapshot, Transaction } from '../lib/types';
import { generateSnapshot, makeLivePayment } from './mock';

export type ThemePref = 'system' | 'dark' | 'light';

export type GlobalSheet =
  | { type: 'category'; txId: string }
  | { type: 'note'; txId: string }
  | { type: 'tan' };

export interface Toast {
  id: number;
  text: string;
  tone?: 'success' | 'info';
}

export interface State {
  status: 'loading' | 'ready';
  data: Snapshot | null;
  syncing: boolean;
  /** Zuletzt live eingetroffene Zahlung – bekommt das „Aufleuchten“ */
  highlightId: string | null;
  loggedIn: boolean;
  theme: ThemePref;
  selectedTxId: string | null;
  /** Präfix der layoutId der angetippten Zeile (für die „wachsende Karte“) */
  selectedPrefix: string;
  sheet: GlobalSheet | null;
  toast: Toast | null;
  /** Für Tests und Vorschau: fester „Heute“-Zeitpunkt */
  now: () => Date;
  /** Gesetzt, wenn eine neue App-Version bereitliegt */
  update: (() => void) | null;
}

const THEME_KEY = 'kf.theme';

function readTheme(): ThemePref {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'system' || t === 'dark' || t === 'light') return t;
  } catch {
    /* privater Modus o. Ä. */
  }
  return 'dark';
}

let state: State = {
  status: 'loading',
  data: null,
  syncing: false,
  highlightId: null,
  loggedIn: true,
  theme: typeof localStorage === 'undefined' ? 'dark' : readTheme(),
  selectedTxId: null,
  selectedPrefix: 'tx',
  sheet: null,
  toast: null,
  now: () => new Date(),
  update: null
};

const listeners = new Set<() => void>();

function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  const p = typeof patch === 'function' ? patch(state) : patch;
  state = { ...state, ...p };
  listeners.forEach((l) => l());
}

function setData(fn: (d: Snapshot) => Snapshot) {
  if (!state.data) return;
  set({ data: fn(state.data) });
}

export function getState(): State {
  return state;
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** React-Hook: liest einen Ausschnitt des Zustands und rendert nur bei Änderung neu. */
export function useStore<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(state)
  );
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let toastId = 0;

// ================================================================ Aktionen

export const actions = {
  /** Erstes Laden (→ API: GET /api/transaktionen, /api/statistik …) */
  async init(delayMs = 750) {
    set({ status: 'loading' });
    await wait(delayMs); // nur damit man die Skeleton-Loader sieht
    set({ status: 'ready', data: generateSnapshot(state.now()) });
  },

  selectTx(id: string | null, prefix = 'tx') {
    set(id ? { selectedTxId: id, selectedPrefix: prefix } : { selectedTxId: null });
  },

  openSheet(sheet: GlobalSheet) {
    set({ sheet });
  },
  closeSheet() {
    set({ sheet: null });
  },

  toast(text: string, tone: Toast['tone'] = 'success') {
    const id = ++toastId;
    set({ toast: { id, text, tone } });
    setTimeout(() => {
      if (state.toast?.id === id) set({ toast: null });
    }, 2600);
  },

  /**
   * Kategorie ändern (→ API: PATCH /api/transaktionen/{id}).
   * Mit `remember` merkt sich die App die Kategorie für diesen Händler
   * und übernimmt sie für alle bisherigen Umsätze dort.
   */
  setCategory(txId: string, category: CategoryId, remember: boolean): number {
    let changed = 0;
    setData((d) => {
      const tx = d.transactions.find((t) => t.id === txId);
      if (!tx) return d;
      const transactions = d.transactions.map((t) => {
        if (t.id === txId || (remember && t.merchant === tx.merchant && t.kind === 'ausgabe')) {
          if (t.category !== category) changed++;
          return { ...t, category };
        }
        return t;
      });
      let rules = d.rules;
      if (remember) {
        const existing = rules.find((r) => r.merchant === tx.merchant);
        rules = existing
          ? rules.map((r) => (r === existing ? { ...r, category, learned: true } : r))
          : [...rules, { id: `r-${Date.now()}`, pattern: tx.merchantRaw.split(/\s+/).slice(0, 2).join(' '), merchant: tx.merchant, category, learned: true }];
      }
      return { ...d, transactions, rules };
    });
    return changed;
  },

  /** Notiz speichern (→ API: PATCH /api/transaktionen/{id}) */
  setNote(txId: string, note: string) {
    setData((d) => ({
      ...d,
      transactions: d.transactions.map((t) => (t.id === txId ? { ...t, note: note.trim() || undefined } : t))
    }));
  },

  /** Bank-Abruf (→ API: POST /api/sync). In der Demo kommt meistens ein neuer Umsatz dazu. */
  async sync(): Promise<number> {
    if (state.syncing || !state.data) return 0;
    set({ syncing: true });
    await wait(1700);
    const now = state.now();
    const fresh: Transaction[] = [];
    if (!state.data.transactions.some((t) => t.id.startsWith('sync-'))) {
      fresh.push({
        id: `sync-${now.getTime()}`,
        date: isoLocal(new Date(now.getTime() - 40 * 60_000)),
        amount: -2399,
        merchant: 'Amazon',
        merchantRaw: 'AMAZON EU S.A R.L., NIEDERLASSUNG DEUTSCHLAND 305-8812345-1122334 Amazon.de',
        category: 'shopping',
        kind: 'ausgabe',
        source: 'liga',
        method: 'lastschrift'
      });
    }
    setData((d) => ({
      ...d,
      transactions: [...fresh, ...d.transactions],
      accounts: d.accounts.map((a) => (a.id === 'liga' ? { ...a, lastSync: isoLocal(now) } : a))
    }));
    set({ syncing: false, highlightId: fresh[0]?.id ?? state.highlightId });
    actions.toast(fresh.length ? `Synchronisiert · ${fresh.length} neuer Umsatz` : 'Alles aktuell');
    return fresh.length;
  },

  /** Simuliert den iOS-Kurzbefehl (→ später POST /api/transaktion vom iPhone) */
  simulatePayment(): Transaction {
    const tx = makeLivePayment(state.now());
    setData((d) => ({
      ...d,
      transactions: [tx, ...d.transactions],
      accounts: d.accounts.map((a) => (a.id === 'revolut' ? { ...a, lastSync: tx.date } : a))
    }));
    set({ highlightId: tx.id });
    return tx;
  },

  /** TAN-Freigabe erneuert → wieder 180 Tage gültig */
  renewTan() {
    const until = isoDay(addDays(state.now(), 180));
    setData((d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === 'liga' ? { ...a, tanValidUntil: until, lastSync: isoLocal(state.now()) } : a)) }));
  },

  /** Nur Demo: Freigabe wieder „läuft bald ab“ */
  resetTanDemo() {
    const until = isoDay(addDays(state.now(), 5));
    setData((d) => ({ ...d, accounts: d.accounts.map((a) => (a.id === 'liga' ? { ...a, tanValidUntil: until } : a)) }));
  },

  /** Budget setzen (→ API in Phase 2). id 'total' = Gesamtbudget, 0 = kein Budget */
  setBudget(id: CategoryId | 'total', cents: number) {
    setData((d) => {
      if (id === 'total') return { ...d, budgets: { ...d.budgets, total: cents } };
      const categories = { ...d.budgets.categories };
      if (cents > 0) categories[id] = cents;
      else delete categories[id];
      return { ...d, budgets: { ...d.budgets, categories } };
    });
  },

  renameCategory(id: CategoryId, name: string) {
    setData((d) => ({ ...d, categoryNames: { ...d.categoryNames, [id]: name.trim() || d.categoryNames[id] } }));
  },

  deleteRule(ruleId: string) {
    setData((d) => ({ ...d, rules: d.rules.filter((r) => r.id !== ruleId) }));
  },

  setTheme(theme: ThemePref) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* egal */
    }
    set({ theme });
  },

  logout() {
    set({ loggedIn: false, selectedTxId: null, sheet: null });
  },
  login() {
    set({ loggedIn: true });
  },

  /** Nur Demo: Beispieldaten neu erzeugen */
  async regenerate() {
    set({ highlightId: null, selectedTxId: null });
    await actions.init(500);
  },

  setUpdate(fn: (() => void) | null) {
    set({ update: fn });
  },

  /** Für Tests: festen Zeitpunkt setzen */
  setNow(fn: () => Date) {
    set({ now: fn });
  }
};
