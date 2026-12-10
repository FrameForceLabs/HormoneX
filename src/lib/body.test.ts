import { describe, expect, it } from 'vitest';
import type { Settings } from '../db/types';
import { BODY_LIMITS, MGDL_PER_MMOL, bodyDecimals, bodyToDisplay, bodyUnit, displayToBody, fmtBody } from './body';

const mg: Pick<Settings, 'units'> = { units: { weight: 'kg', length: 'cm', glucose: 'mg/dL' } };
const mmol: Pick<Settings, 'units'> = { units: { weight: 'kg', length: 'cm', glucose: 'mmol/L' } };
const imperial: Pick<Settings, 'units'> = { units: { weight: 'lb', length: 'in', glucose: 'mg/dL' } };

describe('Körperwerte: Einheiten und Anzeige', () => {
  it('Blutzucker wird in mg/dL gespeichert und auf Wunsch in mmol/L angezeigt', () => {
    expect(MGDL_PER_MMOL).toBe(18.016);
    expect(displayToBody('glucose', 5.4, mmol)).toBeCloseTo(97.2864, 6);
    expect(bodyToDisplay('glucose', 97.2864, mmol)).toBeCloseTo(5.4, 9);
    expect(displayToBody('glucose', 97, mg)).toBe(97);
    expect(bodyUnit('glucose', mmol)).toBe('mmol/L');
    expect(bodyUnit('glucose', mg)).toBe('mg/dL');
  });

  it('Anzeige: mmol/L immer mit einer Nachkommastelle, mg/dL ganzzahlig', () => {
    expect(fmtBody('glucose', 97.2864, null, mmol)).toBe('5,4 mmol/L');
    expect(fmtBody('glucose', 90.08, null, mmol)).toBe('5,0 mmol/L');
    expect(fmtBody('glucose', 97.2864, null, mg)).toBe('97 mg/dL');
    expect(fmtBody('glucose', 97.2864, null, mg, false)).toBe('97');
    expect(bodyDecimals('glucose', mmol)).toBe(1);
    expect(bodyDecimals('glucose', mg)).toBe(0);
  });

  it('Blutdruck, Gewicht, Umfänge und Schritte', () => {
    expect(fmtBody('bp', 128, 82, mg)).toBe('128/82 mmHg');
    expect(fmtBody('weight', 84.2, null, mg)).toBe('84,2 kg');
    expect(fmtBody('weight', 84.2, null, imperial)).toBe('185,6 lb');
    expect(fmtBody('waist', 86.36, null, imperial)).toBe('34 in');
    expect(fmtBody('steps', 12345, null, mg)).toBe('12.345 Schritte');
    expect(displayToBody('weight', 185.6, imperial)).toBeCloseTo(84.1867, 4);
  });

  it('Plausibilitätsgrenzen für Blutzucker (keine Referenzbereiche)', () => {
    expect(BODY_LIMITS.glucose).toEqual([20, 600]);
  });
});
