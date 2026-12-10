import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { EXPORT_XML } from '../../test/healthExport';
import { INFOZIP_STREAMED_B64, INFOZIP_ZIP64_B64, b64bytes } from '../../test/healthZipFixtures';
import { buildZip } from '../../test/zipBuilder';
import type { HealthBatch } from './model';
import { readHealthFile } from './read';
import { HealthXmlScanner } from './xml';
import { ZipError, listZip } from './zip';

const T = '2026-12-10';
const scan = (xml: string, from: string | null = null, chunk = 0): HealthBatch => {
  const s = new HealthXmlScanner({ from, today: T });
  if (!chunk) s.push(xml);
  else for (let i = 0; i < xml.length; i += chunk) s.push(xml.slice(i, i + chunk));
  return s.finish();
};
const blob = (b: Uint8Array | string) => new Blob([b as BlobPart]);

const BODY_DEC = [
  { type: 'weight', date: '2026-12-08', time: '07:30', value: 84.6, app: 'Waage' },
  { type: 'bodyfat', date: '2026-12-08', time: '07:30', value: 18.3, app: 'Waage' },
  { type: 'steps', date: '2026-12-09', time: null, value: 8100, app: 'Apple Watch von Alex' },
  { type: 'rhr', date: '2026-12-09', time: '00:00', value: 58, app: 'Apple Watch von Alex' },
  { type: 'glucose', date: '2026-12-09', time: '07:15', value: 97.3, app: 'Messgerät' },
  { type: 'bp', date: '2026-12-09', time: '07:20', value: 128, value2: 82, app: 'Omron' },
  { type: 'weight', date: '2026-12-09', time: '08:00', value: 84.2, app: 'Health' }
];
const DAYS = [{ date: '2026-12-09', apps: ['YAZIO'], kcal: 1550, protein: 90, carbs: 95.5, fat: 30 }];
const WORKOUTS = [
  { date: '2026-12-08', time: '12:00', activity: 'Walking', label: 'Gehen', minutes: 30, kcal: 120, app: 'Apple Watch' },
  { date: '2026-12-09', time: '18:00', activity: 'TraditionalStrengthTraining', label: 'Krafttraining', minutes: 53, kcal: 310, app: 'Lyfta' }
];

describe('Apple-Health-Export (export.xml)', () => {
  it('liest Körperwerte, Ernährung je Tag und Workouts richtig', () => {
    const b = scan(EXPORT_XML, '2026-12-01');
    expect(b.via).toBe('export');
    expect(b.body).toEqual(BODY_DEC);
    expect(b.days).toEqual(DAYS);
    expect(b.workouts).toEqual(WORKOUTS);
    expect(b.warnings).toEqual([]);
  });

  it('zählt Blutdruck und Lebensmittel nicht doppelt, auch wenn sie oben und in der Correlation stehen', () => {
    const b = scan(EXPORT_XML, '2026-12-01');
    expect(b.body.filter((x) => x.type === 'bp')).toHaveLength(1);
    // 650 (oben + verschachtelt = einmal) + 900; Eiweiß 40 (einmal) + 2 × 25 (zwei gleiche Einträge zählen zweimal)
    expect(b.days[0]?.kcal).toBe(1550);
    expect(b.days[0]?.protein).toBe(90);
  });

  it('Schritte: Quelle mit den meisten Schritten statt Summe aus iPhone und Uhr', () => {
    expect(scan(EXPORT_XML).body.find((x) => x.type === 'steps')?.value).toBe(8100);
  });

  it('Zeitraum: ohne Startdatum alles bis heute, Werte aus der Zukunft nie', () => {
    const all = scan(EXPORT_XML, null);
    expect(all.body[0]).toEqual({ type: 'weight', date: '2025-01-01', time: '07:30', value: 90.1, app: 'Waage' });
    expect(all.body).toHaveLength(BODY_DEC.length + 1);
    expect(all.body.some((x) => x.date > T)).toBe(false);
  });

  it('liefert dasselbe Ergebnis, egal wo die Datei in Stücke geteilt wird', () => {
    const whole = scan(EXPORT_XML);
    for (const size of [1, 2, 3, 7, 64, 333, 4096]) expect(scan(EXPORT_XML, null, size)).toEqual(whole);
  });

  it('zählt alle gelesenen Records', () => {
    const s = new HealthXmlScanner({ today: T });
    s.push(EXPORT_XML);
    s.finish();
    expect(s.records).toBe(EXPORT_XML.split('<Record ').length - 1);
  });

  it('rechnet Einheiten um: kJ, lb, st, mg/dL, Körperfett in Prozent; Entities werden dekodiert', () => {
    const r = (type: string, unit: string, value: string, start: string, src = 'Scale') =>
      `<Record type="HKQuantityTypeIdentifier${type}" sourceName="${src}" unit="${unit}" startDate="${start}" endDate="${start}" value="${value}"/>`;
    const xml = ['<HealthData locale="en_US">',
      r('DietaryEnergyConsumed', 'kJ', '4184', '2026-12-05 12:00:00 -0500', 'Withings &amp; Co'),
      r('BodyMass', 'lb', '185.6', '2026-12-05 07:00:00 -0500'),
      r('BodyMass', 'st', '13.25', '2026-12-06 07:00:00 -0500'),
      r('BloodGlucose', 'mg/dL', '97', '2026-12-05 07:15:00 -0500'),
      r('BodyFatPercentage', '%', '18.3', '2026-12-05 07:00:00 -0500'),
      '</HealthData>'].join('\n');
    const b = scan(xml);
    expect(b.days).toEqual([{ date: '2026-12-05', apps: ['Withings & Co'], kcal: 1000 }]);
    expect(b.body.map((x) => [x.type, x.date, x.value])).toEqual([
      ['weight', '2026-12-05', 84.19], ['bodyfat', '2026-12-05', 18.3], ['glucose', '2026-12-05', 97], ['weight', '2026-12-06', 84.14]
    ]);
  });

  it('Workouts ohne Dauer-Angabe, mit kJ, Stunden oder Sekunden; ältere werden über den Zeitraum gefiltert', () => {
    const xml = ['<HealthData>',
      '<Workout workoutActivityType="HKWorkoutActivityTypeRunning" sourceName="Runtastic" totalEnergyBurned="1255.2" totalEnergyBurnedUnit="kJ" startDate="2026-12-07 23:30:00 +0100" endDate="2026-12-08 00:15:00 +0100">',
      ' <MetadataEntry key="HKIndoorWorkout" value="0"/>',
      '</Workout>',
      '<Workout workoutActivityType="HKWorkoutActivityTypeYoga" duration="1.5" durationUnit="hr" sourceName="Yoga App" startDate="2026-12-06 09:00:00 +0100" endDate="2026-12-06 10:30:00 +0100"/>',
      '<Workout workoutActivityType="HKWorkoutActivityTypeSkatingSports" duration="2700" durationUnit="s" sourceName="Watch" startDate="2026-12-05 09:00:00 +0100" endDate="2026-12-05 09:45:00 +0100"/>',
      '<Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" sourceName="Alt" startDate="2026-10-01 09:00:00 +0200" endDate="2026-10-01 09:30:00 +0200">',
      ' <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" sum="999" unit="kcal"/>',
      '</Workout>',
      '</HealthData>'].join('\n');
    expect(scan(xml, '2026-11-01').workouts).toEqual([
      { date: '2026-12-05', time: '09:00', activity: 'SkatingSports', label: 'Skating Sports', minutes: 45, kcal: null, app: 'Watch' },
      { date: '2026-12-06', time: '09:00', activity: 'Yoga', label: 'Yoga', minutes: 90, kcal: null, app: 'Yoga App' },
      { date: '2026-12-07', time: '23:30', activity: 'Running', label: 'Laufen', minutes: 45, kcal: 300, app: 'Runtastic' }
    ]);
  });

  it('meldet unvollständigen Blutdruck und unplausible Werte', () => {
    const xml = '<HealthData><Record type="HKQuantityTypeIdentifierBodyMass" unit="kg" sourceName="X" startDate="2026-12-05 07:00:00 +0100" value="1000"/>'
      + '<Record type="HKQuantityTypeIdentifierBloodPressureSystolic" unit="mmHg" sourceName="X" startDate="2026-12-05 07:00:00 +0100" value="120"/></HealthData>';
    const b = scan(xml);
    expect(b.body).toEqual([]);
    expect(b.warnings).toEqual(['1 Blutdruckwert ohne oberen oder unteren Wert übersprungen.', '1 Wert außerhalb plausibler Grenzen übersprungen.']);
  });

  it('erkennt Dateien, die kein Health-Export sind', () => {
    expect(() => scan('<html><body>Hallo</body></html>')).toThrow('kein Apple-Health-Export');
  });
});

describe('Export-Datei lesen (ZIP oder XML, stückweise)', () => {
  const expected = () => scan(EXPORT_XML);
  const files = () => [
    { name: 'apple_health_export/export_cda.xml', data: strToU8('<ClinicalDocument/>') },
    { name: 'apple_health_export/export.xml', data: strToU8(EXPORT_XML) },
    { name: 'apple_health_export/workout-routes/route_2026-12-09_6.00pm.gpx', data: strToU8('<gpx/>') }
  ];

  it('export.xml direkt, auch mit BOM, meldet Fortschritt bis 100 %', async () => {
    const progress: number[] = [];
    expect(await readHealthFile(blob(EXPORT_XML), { today: T, onProgress: (f) => progress.push(f) })).toEqual(expected());
    expect(progress.at(-1)).toBe(1);
    expect(await readHealthFile(blob('﻿' + EXPORT_XML), { today: T })).toEqual(expected());
  });

  it('Export.zip (Standard-ZIP) wählt export.xml statt export_cda.xml', async () => {
    const zip = zipSync(Object.fromEntries(files().map((f) => [f.name, f.data])));
    expect(await readHealthFile(blob(zip), { today: T })).toEqual(expected());
  });

  it('ZIP mit Data Descriptors, mit ZIP64 und mit Kommentar, der die Ende-Kennung enthält', async () => {
    const variants = [
      buildZip(files(), { dataDescriptor: true }),
      buildZip(files(), { zip64: true, timestampExtra: true }),
      buildZip(files(), { zip64: true, dataDescriptor: true, timestampExtra: true, comment: 'Kommentar PK\u0005\u0006 mit Kennung' }),
      buildZip(files().map((f) => ({ ...f, method: 0 as const })))
    ];
    for (const z of variants) expect(await readHealthFile(blob(z), { today: T })).toEqual(expected());
  });

  it('echte ZIP-Dateien von Info-ZIP (ZIP64-Felder und Stream mit Data Descriptors)', async () => {
    for (const b64 of [INFOZIP_ZIP64_B64, INFOZIP_STREAMED_B64]) {
      const z = b64bytes(b64);
      const entries = await listZip(blob(z));
      expect(entries.map((e) => e.name)).toEqual(['apple_health_export/export.xml', 'apple_health_export/export_cda.xml']);
      expect(entries[0]?.size).toBe(new TextEncoder().encode(EXPORT_XML).length);
      expect(await readHealthFile(blob(z), { today: T })).toEqual(expected());
    }
  });

  it('Umlaute bleiben heil, wenn ein Zeichen genau auf der Grenze zwischen zwei Stücken liegt', async () => {
    const before = '<HealthData>\n<!--';
    const tag = '-->\n<Record type="HKQuantityTypeIdentifierBodyMass" sourceName="M';
    const pad = (1 << 20) - 1 - before.length - tag.length;
    const xml = `${before}${'x'.repeat(pad)}${tag}üller Waage" unit="kg" startDate="2026-12-09 07:00:00 +0100" value="84.4"/>\n</HealthData>`;
    expect(new TextEncoder().encode(xml.slice(0, xml.indexOf('ü'))).length).toBe((1 << 20) - 1);
    const want = [{ type: 'weight', date: '2026-12-09', time: '07:00', value: 84.4, app: 'Müller Waage' }];
    expect((await readHealthFile(blob(xml), { today: T })).body).toEqual(want);
    const stored = buildZip([{ name: 'apple_health_export/export.xml', data: strToU8(xml), method: 0 }]);
    expect((await readHealthFile(blob(stored), { today: T })).body).toEqual(want);
    const deflated = buildZip([{ name: 'apple_health_export/export.xml', data: strToU8(xml) }]);
    expect((await readHealthFile(blob(deflated), { today: T })).body).toEqual(want);
  });

  it('verständliche Fehler bei falschen oder beschädigten Dateien', async () => {
    await expect(readHealthFile(blob(zipSync({ 'notizen.txt': strToU8('x') })), { today: T })).rejects.toThrow('keine export.xml');
    await expect(readHealthFile(blob('%PDF-1.7 ...'), { today: T })).rejects.toThrow('weder ein Apple-Health-Export');
    const z = buildZip(files());
    await expect(readHealthFile(blob(z.slice(0, z.length - 30)), { today: T })).rejects.toThrow(ZipError);
    await expect(readHealthFile(blob(z.slice(0, z.length - 30)), { today: T })).rejects.toThrow('unvollständig oder beschädigt');
    // Komprimierungsart 12 (bzip2) im Inhaltsverzeichnis
    const bad = buildZip([{ name: 'export.xml', data: strToU8(EXPORT_XML) }]);
    const eocd = bad.length - 22;
    const cd = bad[eocd + 16]! | (bad[eocd + 17]! << 8) | (bad[eocd + 18]! << 16);
    bad[cd + 10] = 12;
    await expect(readHealthFile(blob(bad), { today: T })).rejects.toThrow('nicht unterstützt');
  });
});
