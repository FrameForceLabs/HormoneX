import { describe, expect, it } from 'vitest';
import { detectCsvFormat, toCsv } from './csv';

describe('CSV', () => {
  it('erkennt LIGA (VR-Banken-Export)', () => {
    const text =
      'Bezeichnung Auftragskonto;IBAN Auftragskonto;BIC Auftragskonto;Bankname Auftragskonto;Buchungstag;Valutadatum;Name Zahlungsbeteiligter;IBAN Zahlungsbeteiligter;BIC (SWIFT-Code) Zahlungsbeteiligter;Buchungstext;Verwendungszweck;Betrag;Waehrung\n' +
      'Giro;DE00;GENODEF1M05;LIGA Bank;12.12.2026;12.12.2026;REWE;;;Kartenzahlung;REWE SAGT DANKE;-12,34;EUR\n';
    expect(detectCsvFormat(text)).toMatchObject({ format: 'liga', rows: 1, delimiter: ';' });
  });
  it('erkennt PayPal und Revolut', () => {
    expect(detectCsvFormat('"Datum","Uhrzeit","Zeitzone","Name","Typ","Status","Währung","Brutto"\n"1"').format).toBe('paypal');
    expect(detectCsvFormat('Type,Product,Started Date,Completed Date,Description,Amount\nCARD_PAYMENT,Current,2026-12-01').format).toBe('revolut');
    expect(detectCsvFormat('a,b,c\n1,2,3').format).toBeNull();
  });
  it('Export mit Semikolon und deutschem Dezimalkomma', () => {
    const csv = toCsv(
      [{ id: '1', date: '2026-12-14T09:41:00', amount: -123456, merchant: 'REWE; Markt', merchantRaw: 'X', category: 'lebensmittel', kind: 'ausgabe', source: 'liga', method: 'girocard' }],
      () => 'Lebensmittel'
    );
    const line = csv.split('\r\n')[1]!;
    expect(line).toBe('14.12.2026;09:41;"REWE; Markt";Lebensmittel;Ausgabe;liga;-1234,56;;X');
  });
});
