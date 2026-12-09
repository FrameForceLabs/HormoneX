import { expect, type Page } from '@playwright/test';

/** Lokales Datum in Europe/Berlin als YYYY-MM-DD (unabhängig von der Zeitzone des Testrechners) */
export function berlinDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export async function onboard(page: Page) {
  await page.goto('/');
  await page.getByText('Ich bin mindestens 18 Jahre alt.').click();
  await page.getByText(/Ich habe verstanden/).click();
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByLabel('Geburtsjahr').fill('1994');
  await page.getByLabel('Größe').fill('180');
  await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByRole('navigation', { name: 'Tabs' })).toBeVisible();
}

/** Sammelt Konsolenfehler und -warnungen; die erwartete Service-Worker-Sperre durch Playwright wird ignoriert */
export function watchConsole(page: Page): string[] {
  const errs: string[] = [];
  page.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !/Service ?Worker/i.test(m.text())) errs.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  return errs;
}

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

/** Realistisches Test-Backup relativ zu heute */
export function seedBackup(): string {
  const t = (n: number) => berlinDate(n);
  const now = Date.now();
  const body = [];
  for (let i = 90; i >= 0; i -= 3) body.push({ id: `w${i}`, type: 'weight', date: t(-i), time: '07:30', value: Math.round((88 - i * 0.03 + (i % 2) * 0.4) * 10) / 10, createdAt: now });
  body.push({ id: 'bf1', type: 'bodyfat', date: t(-60), value: 17, method: 'Caliper', createdAt: now }, { id: 'bf2', type: 'bodyfat', date: t(-3), value: 15, method: 'Caliper', createdAt: now });
  body.push({ id: 'bp1', type: 'bp', date: t(-2), value: 128, value2: 82, createdAt: now }, { id: 'waist1', type: 'waist', date: t(-10), value: 86, createdAt: now });
  const doses = [];
  for (let i = 30; i >= 3; i -= 3) doses.push({ id: `d${i}`, entryId: 'e1', planKey: `e1|${t(-i)}|morgens`, plannedDate: t(-i), plannedSlot: 'morgens', date: t(-i), time: '08:05', slot: 'morgens', status: i === 9 ? 'skipped' : 'taken', amount: 150, unit: 'mg', route: 'im', site: i % 2 ? 'glut-l' : 'delt-r', extra: false, updatedAt: now });
  const workouts = []; const sets = [];
  for (let k = 0; k < 6; k++) {
    const id = `wo${k}`;
    workouts.push({ id, date: t(-2 - k * 3), name: k % 2 ? 'Pull' : 'Push', status: 'fertig', startedAt: now - (k + 1) * 86_400_000 * 3, endedAt: now - (k + 1) * 86_400_000 * 3 + 3_600_000, exerciseOrder: k % 2 ? ['x-klimmzug'] : ['x-bankdruecken-lh'] });
    for (let s = 0; s < 3; s++) sets.push({ id: `${id}s${s}`, workoutId: id, exerciseId: k % 2 ? 'x-klimmzug' : 'x-bankdruecken-lh', order: s, weight: k % 2 ? 10 : 90 + k * 2.5, reps: 8 - s, rir: 2, type: 'arbeit', done: true, completedAt: now });
  }
  const tables = {
    phases: [{ id: 'ph1', name: 'TRT', type: 'TRT', start: t(-120), createdAt: now }],
    entries: [
      { id: 'e1', name: 'Testosteron Enantat', abbr: 'Test E', kind: 'substanz', startDate: t(-120), createdAt: now },
      { id: 'e2', name: 'Vitamin D3', kind: 'supplement', startDate: t(-40), createdAt: now }
    ],
    versions: [
      { id: 'v1', entryId: 'e1', validFrom: t(-120), dose: 125, unit: 'mg', frequency: { type: 'everyN', n: 3, anchor: t(-120) }, slots: ['morgens'], route: 'im', createdAt: now },
      { id: 'v2', entryId: 'e1', validFrom: t(-30), dose: 150, unit: 'mg', frequency: { type: 'everyN', n: 3, anchor: t(-30) }, slots: ['morgens'], route: 'im', createdAt: now },
      { id: 'v3', entryId: 'e2', validFrom: t(-40), dose: 2000, unit: 'IE', frequency: { type: 'daily' }, slots: ['morgens'], route: 'oral', createdAt: now }
    ],
    doses,
    labPanels: [
      { id: 'p1', status: 'erfasst', date: t(-60), time: '08:00', lab: 'Labor A', fasting: true, createdAt: now },
      { id: 'p2', status: 'erfasst', date: t(-5), time: '08:10', lab: 'Labor A', fasting: true, createdAt: now },
      { id: 'p3', status: 'geplant', date: t(10), lab: 'Labor A', plan: [{ markerKey: 'testo', name: 'Testosteron gesamt', price: 25 }], createdAt: now }
    ],
    labValues: [
      { id: 'lv1', panelId: 'p1', markerId: 'testo', name: 'Testosteron gesamt', raw: '18,2', qualifier: '=', value: 18.2, unit: 'nmol/L', refType: 'range', refLow: 8.64, refHigh: 29, refRaw: '8,64 – 29,0', createdAt: now },
      { id: 'lv2', panelId: 'p2', markerId: 'testo', name: 'Testosteron gesamt', raw: '31,5', qualifier: '=', value: 31.5, unit: 'nmol/L', refType: 'range', refLow: 8.64, refHigh: 29, refRaw: '8,64 – 29,0', createdAt: now },
      { id: 'lv3', panelId: 'p2', markerId: 'e2', name: 'Östradiol', raw: '<20', qualifier: '<', value: 20, unit: 'pg/mL', refType: 'lt', refHigh: 40, createdAt: now },
      { id: 'lv4', panelId: 'p2', markerId: 'hkt', name: 'Hämatokrit', raw: '49,8', qualifier: '=', value: 49.8, unit: '%', refType: 'range', refLow: 40, refHigh: 52, createdAt: now }
    ],
    body,
    checkins: [0, 4, 8, 12].map((i) => ({ id: `c${i}`, date: t(-i), mood: 4, energy: 3 + (i % 2), sleep: 3, libido: 4, irritability: 2, createdAt: now })),
    photos: [{ id: 'ph-1', date: t(-7), pose: 'vorne', blob: { __blob: 'image/png', b64: PNG_1PX }, thumb: { __blob: 'image/png', b64: PNG_1PX }, createdAt: now }],
    notes: [{ id: 'n1', date: t(-1), text: 'Gut geschlafen, Training lief stark.', createdAt: now, updatedAt: now }],
    workouts, sets,
    cardio: [{ id: 'ca1', date: t(-1), kind: 'Laufen', minutes: 30, distanceKm: 5, createdAt: now }],
    foods: [{ id: 'f1', name: 'Haferflocken', per100: { kcal: 370, protein: 13.5, carbs: 58.7, fat: 7 }, source: 'eigen', favorite: true, createdAt: now }],
    mealItems: [0, 1, 2].map((i) => ({ id: `m${i}`, date: t(-i), meal: 'fruehstueck', foodId: 'f1', name: 'Haferflocken', grams: 100, per100: { kcal: 370, protein: 13.5, carbs: 58.7, fat: 7 }, createdAt: now })),
    water: [{ id: 'wa1', date: t(0), ml: 500, createdAt: now }]
  };
  return JSON.stringify({ format: 'hormonex-backup', formatVersion: 1, dbVersion: 1, app: 'HormoneX', exportedAt: new Date().toISOString(), includesMedia: true, tables });
}

/** Testdaten über die echte Import-Oberfläche einspielen (Zusammenführen) */
export async function seed(page: Page) {
  await page.goto('/#/daten');
  await page.getByRole('button', { name: 'Backup einspielen' }).click();
  await page.getByLabel('Backup-Datei wählen').setInputFiles({ name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(seedBackup()) });
  await expect(page.getByText('Inhalt der Datei')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Einspielen' }).click();
  await expect(page.getByText(/Datensätze ergänzt/)).toBeVisible();
}
