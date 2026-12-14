/**
 * CSV: Format erkennen (Notfall-Import, vollständig in Phase 5) und Export.
 */
import { formatDate, formatTime, parseLocal } from './format';
import { channelOf } from './stats';
import type { CategoryId, Transaction } from './types';

export type CsvFormat = 'liga' | 'paypal' | 'revolut';

export const CSV_FORMAT_LABEL: Record<CsvFormat, string> = {
  liga: 'LIGA Bank (VR-Banken-Export)',
  paypal: 'PayPal-Aktivitäten',
  revolut: 'Revolut-Kontoauszug'
};

/** Erkennt das Format anhand der Kopfzeile. */
export function detectCsvFormat(text: string): { format: CsvFormat | null; rows: number; delimiter: string } {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  const header = (lines[0] ?? '').toLowerCase();
  const delimiter = (header.match(/;/g)?.length ?? 0) > (header.match(/,/g)?.length ?? 0) ? ';' : ',';
  const has = (...words: string[]) => words.every((w) => header.includes(w));
  let format: CsvFormat | null = null;
  if (has('buchungstag') && (has('verwendungszweck') || has('name zahlungsbeteiligter'))) format = 'liga';
  else if (has('brutto') && (has('zeitzone') || has('transaktionscode'))) format = 'paypal';
  else if (has('started date') || has('startdatum') || (has('product') && has('completed date'))) format = 'revolut';
  return { format, rows: Math.max(0, lines.length - 1), delimiter };
}

function cell(v: string): string {
  return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Export als CSV (Semikolon, deutsches Zahlenformat – öffnet sauber in Excel/Numbers) */
export function toCsv(txs: Transaction[], categoryName: (id: CategoryId) => string): string {
  const head = ['Datum', 'Uhrzeit', 'Händler', 'Kategorie', 'Art', 'Quelle', 'Betrag (EUR)', 'Notiz', 'Buchungstext'];
  const kind = { ausgabe: 'Ausgabe', einnahme: 'Einnahme', umbuchung: 'Umbuchung' } as const;
  const rows = txs.map((t) => {
    const d = parseLocal(t.date);
    return [
      formatDate(d),
      formatTime(d),
      t.merchant,
      t.category ? categoryName(t.category) : '',
      kind[t.kind],
      channelOf(t),
      (t.amount / 100).toFixed(2).replace('.', ','),
      t.note ?? '',
      t.merchantRaw
    ]
      .map(cell)
      .join(';');
  });
  return '﻿' + [head.join(';'), ...rows].join('\r\n');
}
