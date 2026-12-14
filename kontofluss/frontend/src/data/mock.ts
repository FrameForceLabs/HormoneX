/**
 * Realistische Beispieldaten für Phase 1 (ca. 3½ Monate bis heute).
 *
 * Die Daten werden bei jedem Start relativ zum heutigen Datum erzeugt, damit die
 * Demo immer „frisch“ aussieht. Ein fester Startwert (Seed) sorgt dafür, dass am
 * selben Tag immer dieselben Daten entstehen.
 *
 * Ab Phase 2 kommen die echten Daten vom Backend – diese Datei wird dann nur noch
 * für die Demo und für Tests gebraucht.
 */
import { DEFAULT_CATEGORY_NAMES } from '../lib/categories';
import { addDays, isoDay, isoLocal, startOfDay } from '../lib/format';
import type {
  AccountStatus,
  Budgets,
  CategoryId,
  MerchantRule,
  PaymentMethod,
  Snapshot,
  SourceId,
  Subscription,
  Transaction
} from '../lib/types';

// ------------------------------------------------------------ Zufall mit Seed

/** Kleiner, schneller Zufallsgenerator (mulberry32) – gleicher Seed, gleiche Zahlen. */
export function createRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** ganze Zahl zwischen min und max (inklusive) */
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!,
    chance: (p: number) => next() < p
  };
}
type Rng = ReturnType<typeof createRng>;

// ------------------------------------------------------------ Händler-Katalog

interface Spot {
  merchant: string;
  raw: string[];
  category: CategoryId;
  /** erwartete Anzahl pro Woche */
  perWeek: number;
  /** Betrag in Cent */
  min: number;
  max: number;
  /** Zahlungswege mit Gewicht */
  methods: [PaymentMethod, number][];
  hours: [number, number];
  /** Gewichte Mo..So (1 = normal) */
  weekdays?: number[];
}

const PP = (shop: string) => `PayPal Europe S.a.r.l. et Cie S.C.A PP.4821.PP . ${shop}, Ihr Einkauf bei ${shop}`;

const SPOTS: Spot[] = [
  // Lebensmittel
  { merchant: 'REWE', raw: ['REWE MARKT GMBH 1234 WUERZBURG', 'REWE Markt GmbH//Wuerzburg/DE'], category: 'lebensmittel', perWeek: 1.7, min: 780, max: 6900, methods: [['apple_pay', 6], ['girocard', 4]], hours: [8, 21], weekdays: [1, 1, 1, 1.2, 1.5, 1.8, 0] },
  { merchant: 'EDEKA', raw: ['EDEKA FRISCHEMARKT 0815 WUERZBURG'], category: 'lebensmittel', perWeek: 0.6, min: 540, max: 4200, methods: [['apple_pay', 5], ['girocard', 5]], hours: [8, 20], weekdays: [1, 1, 1, 1, 1.3, 1.5, 0] },
  { merchant: 'ALDI SÜD', raw: ['ALDI SUED SAGT DANKE 088 WUERZBURG'], category: 'lebensmittel', perWeek: 0.8, min: 620, max: 4800, methods: [['girocard', 6], ['apple_pay', 4]], hours: [8, 20], weekdays: [1, 1, 1, 1, 1.4, 1.6, 0] },
  { merchant: 'Lidl', raw: ['LIDL DIENSTL GMBH CO KG SAGT DANKE WUERZBURG'], category: 'lebensmittel', perWeek: 0.45, min: 450, max: 3600, methods: [['apple_pay', 6], ['girocard', 4]], hours: [8, 20], weekdays: [1, 1, 1, 1, 1.2, 1.4, 0] },
  // Essen & Trinken
  { merchant: 'Bäckerei Fuchs', raw: ['BAECKEREI FUCHS FIL 12 WUERZBURG'], category: 'essen', perWeek: 2.2, min: 240, max: 960, methods: [['apple_pay', 9], ['girocard', 1]], hours: [7, 12] },
  { merchant: 'Starbucks', raw: ['STARBUCKS COFFEE 4421 WUERZBURG'], category: 'essen', perWeek: 0.6, min: 395, max: 790, methods: [['apple_pay', 10]], hours: [9, 18] },
  { merchant: 'Lieferando', raw: [PP('Lieferando.de')], category: 'essen', perWeek: 0.55, min: 1690, max: 3890, methods: [['paypal', 10]], hours: [18, 22], weekdays: [0.6, 0.6, 0.7, 0.9, 1.8, 1.9, 1.5] },
  { merchant: "McDonald's", raw: ['MCDONALDS 1123 WUERZBURG'], category: 'essen', perWeek: 0.35, min: 690, max: 1490, methods: [['apple_pay', 10]], hours: [11, 22] },
  { merchant: 'Vapiano', raw: ['VAPIANO WUERZBURG KAISERSTR'], category: 'essen', perWeek: 0.25, min: 1490, max: 3290, methods: [['apple_pay', 8], ['girocard', 2]], hours: [12, 21], weekdays: [0.5, 0.5, 0.7, 1, 1.6, 1.8, 1] },
  { merchant: 'Burgerheart', raw: ['BURGERHEART WUERZBURG'], category: 'essen', perWeek: 0.2, min: 1390, max: 2890, methods: [['apple_pay', 10]], hours: [12, 21] },
  // Transport
  { merchant: 'TIER', raw: ['TIER MOBILITY SE BERLIN'], category: 'transport', perWeek: 0.45, min: 160, max: 640, methods: [['apple_pay', 10]], hours: [7, 23] },
  { merchant: 'DB Fernverkehr', raw: [PP('DB Vertrieb GmbH')], category: 'transport', perWeek: 0.18, min: 1790, max: 7990, methods: [['paypal', 10]], hours: [8, 22] },
  { merchant: 'Uber', raw: ['UBER *TRIP HELP.UBER.COM'], category: 'transport', perWeek: 0.12, min: 940, max: 2390, methods: [['apple_pay', 10]], hours: [19, 23], weekdays: [0.3, 0.3, 0.4, 0.6, 2, 2.4, 0.8] },
  // Shopping
  { merchant: 'Amazon', raw: ['AMAZON EU S.A R.L., NIEDERLASSUNG DEUTSCHLAND 302-1234567-7654321 Amazon.de'], category: 'shopping', perWeek: 0.55, min: 899, max: 5499, methods: [['lastschrift', 10]], hours: [6, 23] },
  { merchant: 'Zalando', raw: [PP('Zalando SE')], category: 'shopping', perWeek: 0.16, min: 2995, max: 8990, methods: [['paypal', 10]], hours: [10, 23] },
  { merchant: 'H&M', raw: ['H+M 0412 WUERZBURG SCHOENBORNSTR'], category: 'shopping', perWeek: 0.14, min: 1299, max: 4999, methods: [['apple_pay', 10]], hours: [10, 19], weekdays: [0.5, 0.5, 0.6, 0.8, 1.4, 2.4, 0] },
  { merchant: 'IKEA', raw: ['IKEA DEUTSCHLAND GMBH CO KG WUERZBURG'], category: 'shopping', perWeek: 0.06, min: 1299, max: 8900, methods: [['girocard', 6], ['apple_pay', 4]], hours: [10, 19], weekdays: [0, 0, 0, 0.5, 1, 3, 0] },
  { merchant: 'MediaMarkt', raw: ['MEDIA MARKT WUERZBURG'], category: 'shopping', perWeek: 0.05, min: 1999, max: 12900, methods: [['girocard', 5], ['apple_pay', 5]], hours: [10, 19] },
  // Freizeit
  { merchant: 'CinemaxX', raw: ['CINEMAXX WUERZBURG VERANSTALTUNGS'], category: 'freizeit', perWeek: 0.22, min: 1150, max: 2690, methods: [['apple_pay', 10]], hours: [17, 21], weekdays: [0.3, 0.4, 0.5, 0.8, 1.8, 2.4, 1.6] },
  { merchant: 'Steam', raw: [PP('Valve Corporation')], category: 'freizeit', perWeek: 0.1, min: 499, max: 3999, methods: [['paypal', 10]], hours: [16, 23] },
  { merchant: 'Thalia', raw: ['THALIA BUCHHANDLUNG WUERZBURG'], category: 'freizeit', perWeek: 0.12, min: 1199, max: 2899, methods: [['apple_pay', 10]], hours: [10, 19] },
  { merchant: 'Eventim', raw: [PP('CTS EVENTIM AG & Co. KGaA')], category: 'freizeit', perWeek: 0.05, min: 3900, max: 8900, methods: [['paypal', 10]], hours: [10, 22] },
  // Gesundheit
  { merchant: 'dm', raw: ['DM-DROGERIE MARKT SAGT DANKE WUERZBURG'], category: 'gesundheit', perWeek: 0.6, min: 395, max: 3290, methods: [['apple_pay', 10]], hours: [9, 20] },
  { merchant: 'Marien-Apotheke', raw: ['MARIEN-APOTHEKE WUERZBURG'], category: 'gesundheit', perWeek: 0.15, min: 480, max: 2890, methods: [['girocard', 5], ['apple_pay', 5]], hours: [8, 18], weekdays: [1, 1, 1, 1, 1, 0.6, 0] },
  // Sonstiges
  { merchant: 'Deutsche Post', raw: ['DEUTSCHE POST AG FILIALE WUERZBURG'], category: 'sonstiges', perWeek: 0.1, min: 95, max: 790, methods: [['apple_pay', 10]], hours: [9, 18], weekdays: [1, 1, 1, 1, 1, 0.8, 0] },
  { merchant: 'Friseur Haarscharf', raw: ['FRISEUR HAARSCHARF WUERZBURG'], category: 'sonstiges', perWeek: 0.12, min: 2400, max: 3800, methods: [['girocard', 6], ['apple_pay', 4]], hours: [9, 18], weekdays: [0, 1, 1, 1, 1, 1.4, 0] }
];

/** Aufgeräumte Händlernamen – dieselben Regeln nutzt später das Backend. */
export const DEFAULT_RULES: MerchantRule[] = [
  ...SPOTS.map((s, i) => ({
    id: `r${i}`,
    pattern: s.raw[0]!.includes('PayPal') ? s.raw[0]!.split('Ihr Einkauf bei ')[1]! : s.raw[0]!.split(/\s+/).slice(0, 2).join(' '),
    merchant: s.merchant,
    category: s.category,
    learned: false
  })),
  { id: 'r-netflix', pattern: 'NETFLIX.COM', merchant: 'Netflix', category: 'abos', learned: false },
  { id: 'r-spotify', pattern: 'Spotify AB', merchant: 'Spotify', category: 'abos', learned: false }
];

// ------------------------------------------------------------ Abos

interface SubSpec {
  id: string;
  merchant: string;
  raw: string;
  category: CategoryId;
  amount: number;
  interval: 'monatlich' | 'jaehrlich';
  /** Tag im Monat (bei jährlich zusätzlich der Monat 0–11) */
  day: number;
  month?: number;
  method: PaymentMethod;
  source: SourceId;
}

function subscriptionSpecs(today: Date): SubSpec[] {
  // Netflix wird absichtlich „in 3 Tagen“ fällig, damit der Hinweis in der Demo erscheint.
  const netflixDay = Math.min(addDays(today, 3).getDate(), 28);
  return [
    { id: 'abo-netflix', merchant: 'Netflix', raw: PP('NETFLIX.COM'), category: 'abos', amount: 1399, interval: 'monatlich', day: netflixDay, method: 'paypal', source: 'liga' },
    { id: 'abo-spotify', merchant: 'Spotify', raw: PP('Spotify AB'), category: 'abos', amount: 1199, interval: 'monatlich', day: 7, method: 'paypal', source: 'liga' },
    { id: 'abo-icloud', merchant: 'iCloud+', raw: 'APPLE.COM/BILL ITUNES.COM', category: 'abos', amount: 299, interval: 'monatlich', day: 19, method: 'karte', source: 'revolut' },
    { id: 'abo-congstar', merchant: 'congstar', raw: 'congstar - eine Marke der Telekom Deutschland GmbH Kd-Nr 9384721', category: 'abos', amount: 1500, interval: 'monatlich', day: 26, method: 'lastschrift', source: 'liga' },
    { id: 'abo-dticket', merchant: 'Deutschlandticket', raw: 'WVV WUERZBURGER VERSORGUNGS- UND VERKEHRS-GMBH DEUTSCHLANDTICKET', category: 'transport', amount: 6300, interval: 'monatlich', day: 1, method: 'lastschrift', source: 'liga' },
    { id: 'abo-fitx', merchant: 'FitX', raw: 'FITX DEUTSCHLAND GMBH MITGLIEDSBEITRAG', category: 'freizeit', amount: 2499, interval: 'monatlich', day: 2, method: 'lastschrift', source: 'liga' },
    { id: 'abo-prime', merchant: 'Amazon Prime', raw: 'AMAZON EU S.A R.L. PRIME MITGLIEDSCHAFT', category: 'abos', amount: 8990, interval: 'jaehrlich', day: 23, month: 9, method: 'lastschrift', source: 'liga' }
  ];
}

function nextDue(spec: SubSpec, today: Date): Date {
  const t = startOfDay(today);
  if (spec.interval === 'monatlich') {
    let d = new Date(t.getFullYear(), t.getMonth(), spec.day);
    if (d < t) d = new Date(t.getFullYear(), t.getMonth() + 1, spec.day);
    return d;
  }
  let d = new Date(t.getFullYear(), spec.month!, spec.day);
  if (d < t) d = new Date(t.getFullYear() + 1, spec.month!, spec.day);
  return d;
}

// ------------------------------------------------------------ Generator

function weighted<T>(rng: Rng, items: [T, number][]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rng.next() * total;
  for (const [item, w] of items) {
    r -= w;
    if (r <= 0) return item;
  }
  return items[items.length - 1]![0];
}

function at(day: Date, rng: Rng, hours: [number, number]): Date {
  const d = new Date(day);
  d.setHours(rng.int(hours[0], hours[1]), rng.int(0, 59), rng.int(0, 59));
  return d;
}

/** Betrag mit realistischer Verteilung (öfter kleine als große Beträge) */
function amountBetween(rng: Rng, min: number, max: number): number {
  const skew = Math.pow(rng.next(), 1.6);
  const v = min + (max - min) * skew;
  // Preise enden oft auf 9 oder 5 Cent
  const cents = Math.round(v);
  return cents - (cents % 10) + rng.pick([9, 5, 0, 9, 9]);
}

/** Letzter Werktag eines Monats (für das Gehalt) */
function lastWorkday(year: number, month: number): Date {
  const d = new Date(year, month + 1, 0);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
  return d;
}

export function generateTransactions(today: Date, seed = 4821): Transaction[] {
  const now = today;
  const end = startOfDay(today);
  const start = new Date(end.getFullYear(), end.getMonth() - 3, 1);
  const rng = createRng(seed + start.getFullYear() * 12 + start.getMonth());
  const txs: Transaction[] = [];
  let n = 0;
  const id = () => `tx-${isoDay(start)}-${++n}`;

  const push = (t: Omit<Transaction, 'id'>) => {
    if (new Date(t.date) <= now) txs.push({ id: id(), ...t });
  };

  for (let day = new Date(start); day <= end; day = addDays(day, 1)) {
    const wd = (day.getDay() + 6) % 7; // 0 = Montag

    // Alltagsausgaben
    for (const s of SPOTS) {
      const w = s.weekdays ? s.weekdays[wd]! : 1;
      const p = (s.perWeek / 7) * w;
      // Bei großen Wahrscheinlichkeiten auch zwei Einkäufe am Tag möglich
      let count = 0;
      if (rng.chance(Math.min(p, 0.9))) count++;
      if (p > 0.25 && rng.chance(p * 0.15)) count++;
      for (let i = 0; i < count; i++) {
        const method = weighted(rng, s.methods);
        const source: SourceId = method === 'apple_pay' ? 'revolut' : 'liga';
        const tx: Omit<Transaction, 'id'> = {
          date: isoLocal(at(day, rng, s.hours)),
          amount: -amountBetween(rng, s.min, s.max),
          merchant: s.merchant,
          merchantRaw: rng.pick(s.raw),
          category: s.category,
          kind: 'ausgabe',
          source,
          method
        };
        // Ab und zu kam eine Zahlung doppelt (Kurzbefehl + CSV) und wurde zusammengeführt
        if (method === 'apple_pay' && rng.chance(0.06)) tx.mergedFrom = ['revolut', 'csv'];
        push(tx);
      }
    }

    // Bargeld vom Automaten (zählt als Sonstiges)
    if (rng.chance(0.045)) {
      push({
        date: isoLocal(at(day, rng, [9, 20])),
        amount: -rng.pick([5000, 5000, 10000, 2000]),
        merchant: 'Bargeld',
        merchantRaw: 'GA NR00001234 BLZ75090300 0 LIGA BANK WUERZBURG',
        category: 'sonstiges',
        kind: 'ausgabe',
        source: 'liga',
        method: 'girocard'
      });
    }

    // Revolut aufladen = Umbuchung zwischen eigenen Konten (keine Ausgabe!)
    if (day.getDate() === 1 || day.getDate() === 15 || (rng.chance(0.03) && day.getDate() > 20)) {
      push({
        date: isoLocal(at(day, rng, [7, 9])),
        amount: -rng.pick([15000, 20000, 20000, 25000]),
        merchant: 'Revolut-Aufladung',
        merchantRaw: 'Revolut**4821* Dublin Top-Up LIGA -> Revolut',
        category: null,
        kind: 'umbuchung',
        source: 'liga',
        method: 'ueberweisung'
      });
    }

    // Kleine Einnahmen: Freunde zahlen zurück, Kleinanzeigen-Verkauf
    if (rng.chance(0.05)) {
      const who = rng.pick([
        ['Lena K.', 'Lena Kraus – Pizza Freitag'],
        ['Jonas M.', 'Jonas Meier – Kino + Popcorn'],
        ['Kleinanzeigen', 'PayPal Kleinanzeigen Verkauf Lampe'],
        ['Sarah W.', 'Sarah Wolf – Geschenk Anteil']
      ] as const);
      push({
        date: isoLocal(at(day, rng, [9, 22])),
        amount: rng.pick([1250, 1850, 2400, 4500, 3000]),
        merchant: who[0],
        merchantRaw: who[1],
        category: null,
        kind: 'einnahme',
        source: 'liga',
        method: 'ueberweisung'
      });
    }

    // Gehalt am letzten Werktag
    const lw = lastWorkday(day.getFullYear(), day.getMonth());
    if (day.getDate() === lw.getDate()) {
      push({
        date: isoLocal(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 6, 12)),
        amount: 287463,
        merchant: 'Gehalt',
        merchantRaw: `FRANKENWERK GMBH LOHN/GEHALT ${String(day.getMonth() + 1).padStart(2, '0')}/${String(day.getFullYear()).slice(2)}`,
        category: null,
        kind: 'einnahme',
        source: 'liga',
        method: 'ueberweisung'
      });
    }
  }

  // Abos: feste Tage
  for (const s of subscriptionSpecs(today)) {
    for (let m = new Date(start); m <= end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
      if (s.interval === 'jaehrlich' && m.getMonth() !== s.month) continue;
      const d = new Date(m.getFullYear(), m.getMonth(), s.day, 5, rng.int(0, 59));
      if (d < start) continue;
      push({
        date: isoLocal(d),
        amount: -s.amount,
        merchant: s.merchant,
        merchantRaw: s.raw,
        category: s.category,
        kind: 'ausgabe',
        source: s.source,
        method: s.method,
        subscriptionId: s.id
      });
    }
  }

  // Ein paar Notizen, damit die Detailansicht lebendig wirkt
  const withNotes: [string, string][] = [
    ['IKEA', 'Regal fürs Arbeitszimmer'],
    ['Eventim', 'Konzert im März 🎶'],
    ['DB Fernverkehr', 'Heimfahrt Weihnachten'],
    ['MediaMarkt', 'Neue Kopfhörer']
  ];
  for (const [merchant, note] of withNotes) {
    const t = txs.find((x) => x.merchant === merchant);
    if (t) t.note = note;
  }

  return txs.sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Sucht die Summe einer Kategorie im laufenden Monat (nur Ausgaben). */
function spentThisMonth(txs: Transaction[], today: Date, cat: CategoryId): number {
  const prefix = isoDay(today).slice(0, 7);
  return txs
    .filter((t) => t.kind === 'ausgabe' && t.category === cat && t.date.startsWith(prefix))
    .reduce((s, t) => s - t.amount, 0);
}

/**
 * Budgets für die Demo. Damit alle Zustände sichtbar sind (grün, fast erreicht,
 * überschritten), werden sie aus den Ausgaben des laufenden Monats abgeleitet.
 * Echte Budgets legst du später selbst fest.
 */
export function generateBudgets(txs: Transaction[], today: Date): Budgets {
  const round5 = (cents: number) => Math.max(5000, Math.round(cents / 500) * 500);
  const target: Partial<Record<CategoryId, number>> = {
    lebensmittel: 0.58,
    essen: 0.86,
    abos: 0.62,
    transport: 0.55,
    shopping: 1.08,
    freizeit: 0.45,
    gesundheit: 0.4
  };
  const categories: Partial<Record<CategoryId, number>> = {};
  for (const [cat, ratio] of Object.entries(target) as [CategoryId, number][]) {
    const spent = spentThisMonth(txs, today, cat);
    categories[cat] = cat === 'shopping' ? Math.max(5000, Math.floor(spent / ratio / 500) * 500) : round5(spent / ratio);
  }
  const sum = Object.values(categories).reduce((s, v) => s + (v ?? 0), 0);
  return { total: Math.ceil((sum + 15000) / 5000) * 5000, categories };
}

export function generateSubscriptions(today: Date): Subscription[] {
  return subscriptionSpecs(today).map((s) => ({
    id: s.id,
    merchant: s.merchant,
    category: s.category,
    amount: s.amount,
    interval: s.interval,
    nextDate: isoDay(nextDue(s, today)),
    method: s.method,
    source: s.source
  }));
}

export function generateAccounts(today: Date, txs: Transaction[]): AccountStatus[] {
  const lastSync = new Date(today);
  lastSync.setHours(3, 0, 0, 0);
  if (lastSync > today) lastSync.setDate(lastSync.getDate() - 1);
  const lastApplePay = txs.find((t) => t.method === 'apple_pay');
  return [
    {
      id: 'liga',
      name: 'LIGA Bank',
      detail: 'Girokonto ·· 4711 · FinTS',
      lastSync: isoLocal(lastSync),
      // Für die Demo läuft die 180-Tage-Freigabe in 5 Tagen ab → Erinnerung erscheint.
      tanValidUntil: isoDay(addDays(today, 5))
    },
    {
      id: 'revolut',
      name: 'Revolut',
      detail: 'Apple Pay · iOS-Kurzbefehl',
      lastSync: lastApplePay?.date ?? isoLocal(today)
    },
    {
      id: 'paypal',
      name: 'PayPal',
      detail: 'Über das LIGA-Konto erkannt',
      lastSync: txs.find((t) => t.method === 'paypal')?.date ?? isoLocal(today)
    }
  ];
}

export function generateSnapshot(today: Date = new Date()): Snapshot {
  const transactions = generateTransactions(today);
  return {
    transactions,
    subscriptions: generateSubscriptions(today),
    budgets: generateBudgets(transactions, today),
    accounts: generateAccounts(today, transactions),
    rules: DEFAULT_RULES.map((r) => ({ ...r })),
    categoryNames: { ...DEFAULT_CATEGORY_NAMES }
  };
}

// ------------------------------------------------------------ Live-Zahlung (Demo)

const LIVE_CANDIDATES: Omit<Transaction, 'id' | 'date' | 'amount'>[] = [
  { merchant: 'REWE', merchantRaw: 'REWE MARKT GMBH 1234 WUERZBURG', category: 'lebensmittel', kind: 'ausgabe', source: 'revolut', method: 'apple_pay' },
  { merchant: 'Bäckerei Fuchs', merchantRaw: 'BAECKEREI FUCHS FIL 12 WUERZBURG', category: 'essen', kind: 'ausgabe', source: 'revolut', method: 'apple_pay' },
  { merchant: 'Starbucks', merchantRaw: 'STARBUCKS COFFEE 4421 WUERZBURG', category: 'essen', kind: 'ausgabe', source: 'revolut', method: 'apple_pay' },
  { merchant: 'dm', merchantRaw: 'DM-DROGERIE MARKT SAGT DANKE WUERZBURG', category: 'gesundheit', kind: 'ausgabe', source: 'revolut', method: 'apple_pay' },
  { merchant: 'TIER', merchantRaw: 'TIER MOBILITY SE BERLIN', category: 'transport', kind: 'ausgabe', source: 'revolut', method: 'apple_pay' }
];

let liveCounter = 0;
/** Erzeugt eine neue Apple-Pay-Zahlung „jetzt“ – simuliert den iOS-Kurzbefehl. */
export function makeLivePayment(now = new Date()): Transaction {
  const rng = createRng(now.getTime() & 0xffffffff);
  const c = rng.pick(LIVE_CANDIDATES);
  liveCounter++;
  return {
    ...c,
    id: `live-${now.getTime()}-${liveCounter}`,
    date: isoLocal(now),
    amount: -amountBetween(rng, 290, c.category === 'lebensmittel' ? 4200 : 1290)
  };
}
