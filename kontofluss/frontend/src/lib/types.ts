/**
 * Datenmodell von Kontofluss.
 * Diese Typen gelten später genauso für die Antworten des Backends (Phase 2).
 * Alle Beträge sind ganze Cent-Werte (int), damit es keine Rundungsfehler gibt.
 */

export type CategoryId =
  | 'lebensmittel'
  | 'essen'
  | 'abos'
  | 'transport'
  | 'shopping'
  | 'freizeit'
  | 'gesundheit'
  | 'sonstiges';

/** Art einer Buchung: nur „ausgabe“ zählt in Budgets und Statistik. */
export type TxKind = 'ausgabe' | 'einnahme' | 'umbuchung';

/** Woher die Buchung kommt (technische Quelle). */
export type SourceId = 'revolut' | 'liga' | 'csv';

/** Wie bezahlt wurde. PayPal-Zahlungen kommen technisch über das LIGA-Konto. */
export type PaymentMethod =
  | 'apple_pay'
  | 'karte'
  | 'girocard'
  | 'lastschrift'
  | 'paypal'
  | 'ueberweisung'
  | 'dauerauftrag';

/** Vereinfachte Sicht für Filter und Symbole: Apple Pay, LIGA, PayPal, Revolut, CSV. */
export type Channel = 'apple_pay' | 'liga' | 'paypal' | 'revolut' | 'csv';

export interface Transaction {
  id: string;
  /** Lokale Zeit im ISO-Format, z. B. 2026-12-14T09:41:00 */
  date: string;
  /** Cent; negativ = Geld geht raus, positiv = Geld kommt rein */
  amount: number;
  /** Aufgeräumter Händlername, z. B. „REWE“ */
  merchant: string;
  /** Originaltext der Bank, z. B. „REWE MARKT GMBH 1234 WUERZBURG“ */
  merchantRaw: string;
  /** Kategorie nur bei Ausgaben, sonst null */
  category: CategoryId | null;
  kind: TxKind;
  source: SourceId;
  method: PaymentMethod;
  note?: string;
  /** Gehört zu einem erkannten Abo */
  subscriptionId?: string;
  /** Diese Zahlung kam über mehrere Quellen und wurde zusammengeführt */
  mergedFrom?: SourceId[];
}

export type Interval = 'monatlich' | 'jaehrlich';

export interface Subscription {
  id: string;
  merchant: string;
  category: CategoryId;
  /** Cent, positiv */
  amount: number;
  interval: Interval;
  /** ISO-Datum der nächsten erwarteten Abbuchung */
  nextDate: string;
  method: PaymentMethod;
  source: SourceId;
}

export interface Budgets {
  /** Monatsbudget gesamt in Cent */
  total: number;
  /** Budgets je Kategorie in Cent (fehlt = kein Budget) */
  categories: Partial<Record<CategoryId, number>>;
}

export interface AccountStatus {
  id: 'liga' | 'revolut' | 'paypal';
  name: string;
  detail: string;
  /** ISO-Zeitpunkt des letzten Abrufs bzw. der letzten Zahlung */
  lastSync: string;
  /** Nur LIGA: bis wann die TAN-Freigabe (180 Tage) gilt */
  tanValidUntil?: string;
}

export interface MerchantRule {
  id: string;
  /** Suchtext im Originaltext der Bank (ohne Groß/Klein) */
  pattern: string;
  merchant: string;
  category: CategoryId;
  /** true = die App hat sich das aus einer Änderung von dir gemerkt */
  learned: boolean;
}

export interface Snapshot {
  transactions: Transaction[];
  subscriptions: Subscription[];
  budgets: Budgets;
  accounts: AccountStatus[];
  rules: MerchantRule[];
  categoryNames: Record<CategoryId, string>;
}
