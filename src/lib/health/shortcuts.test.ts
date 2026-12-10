import { describe, expect, it } from 'vitest';
import type { BodyValue } from '../../db/types';
import { APPS, HEALTH_APP_URL, appStoreUrl, isAppleMobile } from './apps';
import { SHORTCUT_NAMES, deviceNumber, healthPayload, healthState, sendUrl, shortcutUrl } from './shortcuts';

const v = (o: Partial<BodyValue>): BodyValue => ({ id: 'x', type: 'weight', date: '2026-12-10', value: 84.2, createdAt: 1, ...o });

describe('Kurzbefehl-Links', () => {
  it('startet den Kurzbefehl mit vollständig kodiertem Namen', () => {
    expect(shortcutUrl('HX Health holen')).toBe('shortcuts://run-shortcut?name=HX%20Health%20holen');
  });

  it('Gewicht: Komma auf deutschem Gerät, Datum zuletzt, alles kodiert', () => {
    expect(sendUrl(v({ time: '08:00' }), 'de-DE')).toBe('shortcuts://run-shortcut?name=HX%20Gewicht&input=text&text=84%2C2%0A2026-12-10%2008%3A00');
    expect(sendUrl(v({ time: '08:00' }), 'en-US')).toBe('shortcuts://run-shortcut?name=HX%20Gewicht&input=text&text=84.2%0A2026-12-10%2008%3A00');
  });

  it('ohne Uhrzeit wird 12:00 gesendet; keine Tausendertrennzeichen; höchstens zwei Nachkommastellen', () => {
    expect(healthPayload(v({ value: 84.256 }), 'de-DE')).toBe('84,26\n2026-12-10 12:00');
    expect(healthPayload(v({ value: 1234.5 }), 'de-DE')).toBe('1234,5\n2026-12-10 12:00');
    expect(deviceNumber(12345.678, 1, 'en-US')).toBe('12345.7');
  });

  it('Blutdruck: oben, unten, Datum als ganze Zahlen in mmHg', () => {
    expect(healthPayload(v({ type: 'bp', value: 128, value2: 82, time: '07:20' }))).toBe('128\n82\n2026-12-10 07:20');
  });

  it('Blutzucker: ganze Zahl in mg/dL (auch wenn in mmol/L angezeigt)', () => {
    expect(healthPayload(v({ type: 'glucose', value: 97.2864, time: '07:15' }))).toBe('97\n2026-12-10 07:15');
    expect(sendUrl(v({ type: 'glucose', value: 97.2864, time: '07:15' }))).toBe('shortcuts://run-shortcut?name=HX%20Blutzucker&input=text&text=97%0A2026-12-10%2007%3A15');
  });

  it('für andere Werte gibt es keinen Link', () => {
    expect(sendUrl(v({ type: 'steps', value: 8000 }))).toBeNull();
    expect(sendUrl(v({ type: 'waist', value: 85 }))).toBeNull();
    expect(() => healthPayload(v({ type: 'rhr', value: 60 }))).toThrow();
  });

  it('Herkunft und Abgleich werden eindeutig unterschieden', () => {
    expect(healthState(v({ source: 'health' }))).toBe('imported');
    expect(healthState(v({ source: 'health', type: 'steps' }))).toBe('imported');
    expect(healthState(v({ hkAt: 123 }))).toBe('sent');
    expect(healthState(v({}))).toBe('open');
    expect(healthState(v({ type: 'steps' }))).toBeNull();
  });

  it('die vier Kurzbefehle haben eindeutige Namen', () => {
    const names = Object.values(SHORTCUT_NAMES);
    expect(new Set(names).size).toBe(4);
    for (const n of names) expect(n.startsWith('HX ')).toBe(true);
  });
});

describe('App-Links', () => {
  it('App-Store-Links mit den richtigen IDs', () => {
    expect(appStoreUrl(APPS.yazio)).toBe('https://apps.apple.com/de/app/id946099227');
    expect(appStoreUrl(APPS.lyfta)).toBe('https://apps.apple.com/de/app/id6443740936');
    expect(appStoreUrl(APPS.stepsapp)).toBe('https://apps.apple.com/de/app/id1037595083');
    expect(appStoreUrl(APPS.health)).toBe('https://apps.apple.com/de/app/id1242545199');
    expect(HEALTH_APP_URL).toBe('x-apple-health://');
  });

  it('erkennt iPhone und iPad (auch als „Mac mit Touch“), sonst nicht', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
    expect(isAppleMobile({ userAgent: iphone, maxTouchPoints: 5 })).toBe(true);
    expect(isAppleMobile({ userAgent: mac, maxTouchPoints: 5 })).toBe(true);
    expect(isAppleMobile({ userAgent: mac, maxTouchPoints: 0 })).toBe(false);
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36', maxTouchPoints: 5 })).toBe(false);
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', maxTouchPoints: 0 })).toBe(false);
  });
});
