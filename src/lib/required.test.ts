/** Pflicht-Testfälle aus dem Auftrag (Abschnitt 9) */
import { describe, expect, it } from 'vitest';
import { convert, factorLabel } from './units';
import { bmrMifflin, e1rm, ffmi, modelAmount, plates } from './calc';
import { localDate, addDays } from './date';
import { matchesFrequency } from './schedule';
import { round, fmtNum } from './num';

describe('Pflicht-Testfälle', () => {
  it('Testosteron 20 nmol/L = 576,8 ng/dL', () => {
    expect(round(convert('testo', 20, 'nmol/L', 'ng/dL')!, 1)).toBe(576.8);
    expect(fmtNum(convert('testo', 20, 'nmol/L', 'ng/dL'), 1)).toBe('576,8');
    expect(factorLabel('testo', 'nmol/L', 'ng/dL')).toBe('× 28,84');
  });
  it('Östradiol 100 pg/mL = 367,1 pmol/L', () => {
    expect(round(convert('e2', 100, 'pg/mL', 'pmol/L')!, 1)).toBe(367.1);
  });
  it('25-OH-Vitamin D 75 nmol/L = 30,05 ng/mL', () => {
    expect(round(convert('vitd', 75, 'nmol/L', 'ng/mL')!, 2)).toBe(30.05);
  });
  it('Gesamtcholesterin 5,0 mmol/L = 193 mg/dL', () => {
    expect(round(convert('chol', 5.0, 'mmol/L', 'mg/dL')!, 0)).toBe(193);
  });
  it('e1RM bei 100 kg × 5 = 116,7 kg', () => {
    expect(round(e1rm(100, 5)!, 1)).toBe(116.7);
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 13)).toBeNull();
  });
  it('Grundumsatz (Mann, 85 kg, 180 cm, 30 Jahre) = 1.830 kcal', () => {
    expect(bmrMifflin('m', 85, 180, 30)).toBe(1830);
    expect(fmtNum(bmrMifflin('m', 85, 180, 30), 0)).toBe('1.830');
  });
  it('FFMI (85 kg, 180 cm, 15 % Körperfett) = 22,3', () => {
    expect(round(ffmi(85, 180, 15)!.ffmi, 1)).toBe(22.3);
  });
  it('100 kg auf 20-kg-Stange = 25 + 15 je Seite', () => {
    const r = plates(100, 20)!;
    expect(r.perSide).toEqual([25, 15]);
    expect(r.remainder).toBe(0);
  });
  it('Modell: 100 Einheiten, HWZ 5 Tage, nach 10 Tagen = 25', () => {
    const t0 = new Date(2026, 0, 1, 8, 0).getTime();
    expect(round(modelAmount([{ t: t0, amount: 100 }], 5, t0 + 10 * 86_400_000), 6)).toBe(25);
  });
  it('Ein Eintrag um 00:30 Uhr landet am neuen Tag', () => {
    const d = new Date(2026, 11, 10, 0, 30);
    expect(localDate(d)).toBe('2026-12-10');
    // zum Vergleich: toISOString() würde in Berlin (UTC+1) den Vortag liefern
    expect(d.toISOString().slice(0, 10)).toBe('2026-12-09');
  });
  it('"alle 3 Tage" stimmt über die Zeitumstellung (März und Oktober)', () => {
    const anchor = '2026-03-26'; // Umstellung am 29.03.2026
    const f = { type: 'everyN' as const, n: 3, anchor };
    const hits: string[] = [];
    for (let i = 0; i < 12; i++) { const d = addDays(anchor, i); if (matchesFrequency(f, d)) hits.push(d); }
    expect(hits).toEqual(['2026-03-26', '2026-03-29', '2026-04-01', '2026-04-04']);
    const f2 = { type: 'everyN' as const, n: 3, anchor: '2026-10-22' }; // Umstellung am 25.10.2026
    const hits2: string[] = [];
    for (let i = 0; i < 10; i++) { const d = addDays('2026-10-22', i); if (matchesFrequency(f2, d)) hits2.push(d); }
    expect(hits2).toEqual(['2026-10-22', '2026-10-25', '2026-10-28', '2026-10-31']);
  });
});
