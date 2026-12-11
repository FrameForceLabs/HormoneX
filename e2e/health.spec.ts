import { test, expect, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { berlinDate, onboard, watchConsole } from './fixtures';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

/** Fängt das Öffnen fremder Apps ab (Kurzbefehle, Apple Health, App Store) und merkt sich die Links */
async function catchOpen(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __hxOpened: string[]; __hxOpen: (u: string) => void };
    w.__hxOpened = [];
    w.__hxOpen = (u) => { w.__hxOpened.push(u); };
  });
}
const opened = (page: Page) => page.evaluate(() => (window as unknown as { __hxOpened: string[] }).__hxOpened);

async function setUpShortcut(page: Page, name: string) {
  await page.goto('/#/verbindungen');
  await page.locator('summary', { hasText: `Kurzbefehl „${name}“` }).click();
  await page.getByText(`„${name}“ ist eingerichtet`).click();
  await expect(page.getByRole('switch', { name: `„${name}“ ist eingerichtet` })).toBeChecked();
  await expect(page.locator('summary', { hasText: `Kurzbefehl „${name}“` })).toContainText('eingerichtet');
}

function shortcutText(): string {
  const t = berlinDate(0); const y = berlinDate(-1);
  return ['HX1',
    '#kcal', `${y} 08:30`, `${y} 13:00`, `${t} 08:00`, '--', '650', '1500', '2150',
    '#eiweiss', `${y} 13:00`, `${t} 08:00`, '--', '120', '165',
    '#kohlenhydrate', `${t} 08:00`, '--', '240',
    '#fett', `${t} 08:00`, '--', '70',
    '#schritte', `${t} 10:00`, '--', '8.432',
    '#gewicht', `${t} 07:30`, '--', '84,6'
  ].join('\n');
}

function exportZip(): Buffer {
  const d1 = berlinDate(-1); const d2 = berlinDate(-2);
  const at = (d: string, t: string) => `startDate="${d} ${t}:00 +0100" endDate="${d} ${t}:00 +0100"`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout|ActivitySummary|ClinicalRecord)*)>
]>
<HealthData locale="de_DE">
 <ExportDate value="${berlinDate(0)} 09:00:00 +0100"/>
 <Record type="HKQuantityTypeIdentifierBloodPressureSystolic" sourceName="Omron" unit="mmHg" ${at(d1, '07:20')} value="128"/>
 <Record type="HKQuantityTypeIdentifierBloodPressureDiastolic" sourceName="Omron" unit="mmHg" ${at(d1, '07:20')} value="82"/>
 <Record type="HKQuantityTypeIdentifierBloodGlucose" sourceName="Messgerät" unit="mg/dL" ${at(d1, '07:15')} value="97"/>
 <Record type="HKQuantityTypeIdentifierDietaryEnergyConsumed" sourceName="YAZIO" unit="kcal" ${at(d1, '12:00')} value="2300"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeTraditionalStrengthTraining" duration="52.5" durationUnit="min" sourceName="Lyfta" startDate="${d2} 18:00:00 +0100" endDate="${d2} 18:52:30 +0100">
  <WorkoutStatistics type="HKQuantityTypeIdentifierActiveEnergyBurned" startDate="${d2} 18:00:00 +0100" endDate="${d2} 18:52:30 +0100" sum="310.4" unit="kcal"/>
 </Workout>
</HealthData>
`;
  return Buffer.from(zipSync({ 'apple_health_export/export.xml': strToU8(xml), 'apple_health_export/export_cda.xml': strToU8('<ClinicalDocument/>') }));
}

test.describe('auf dem iPhone', () => {
  test.use({ userAgent: IPHONE });

  test('App-Links öffnen YAZIO, Lyfta, StepsApp und Apple Health', async ({ page }) => {
    const errs = watchConsole(page);
    await catchOpen(page);
    await onboard(page);
    await page.goto('/#/verbindungen');
    await expect(page.getByRole('heading', { name: 'Apple Health & Apps', level: 1 })).toBeVisible();
    await expect(page.getByText('Dieses Gerät ist kein iPhone oder iPad.')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'YAZIO öffnen' })).toHaveAttribute('href', 'https://apps.apple.com/de/app/id946099227');
    await expect(page.getByRole('link', { name: 'Lyfta öffnen' })).toHaveAttribute('href', 'https://apps.apple.com/de/app/id6443740936');
    await expect(page.getByRole('link', { name: 'StepsApp öffnen' })).toHaveAttribute('href', 'https://apps.apple.com/de/app/id1037595083');
    await expect(page.getByRole('link', { name: 'Apple Health öffnen' })).toHaveAttribute('href', 'x-apple-health://');
    await page.getByRole('link', { name: 'Apple Health öffnen' }).click();
    await page.getByRole('link', { name: 'YAZIO öffnen' }).click();
    expect(await opened(page)).toEqual(['x-apple-health://', 'https://apps.apple.com/de/app/id946099227']);
    await page.goto('/#/gesundheit/koerper');
    await expect(page.getByRole('link', { name: 'Apple Health öffnen' })).toHaveAttribute('href', 'x-apple-health://');
    expect(errs).toEqual([]);
  });

  test('Gewicht an Apple Health senden: Link mit Wert und Datum, erst nach Bestätigung „in Apple Health“', async ({ page }) => {
    const errs = watchConsole(page);
    await catchOpen(page);
    await onboard(page);
    await setUpShortcut(page, 'HX Gewicht');

    await page.goto('/#/');
    await page.getByRole('button', { name: 'Gewicht eintragen' }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByText('Nach dem Speichern kannst du den Wert mit dem Kurzbefehl „HX Gewicht“ an Apple Health senden.')).toBeVisible();
    await dlg.getByLabel('Gewicht').fill('84,2');
    await dlg.getByLabel('Uhrzeit').fill('07:45');
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('link', { name: 'An Health senden' }).click();
    expect(await opened(page)).toEqual([`shortcuts://run-shortcut?name=HX%20Gewicht&input=text&text=84%2C2%0A${berlinDate(0)}%2007%3A45`]);

    const sheet = page.getByRole('dialog', { name: 'In Apple Health angekommen?' });
    await expect(sheet).toContainText('84,2 kg');
    await sheet.getByRole('button', { name: 'Ja, ist eingetragen' }).click();
    await expect(page.getByText('Gewicht als in Apple Health eingetragen markiert')).toBeVisible();
    await page.goto('/#/gesundheit/koerper?typ=weight');
    await expect(page.getByText('in Apple Health', { exact: true })).toBeVisible();

    // Zweiter Wert: erst „Noch nicht“, dann über die Liste offener Werte senden
    await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
    await page.getByRole('dialog').getByLabel('Gewicht').fill('84,8');
    await page.getByRole('dialog').getByLabel('Datum').fill(berlinDate(-1));
    await page.getByRole('dialog').getByLabel('Uhrzeit').fill('07:30');
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByText('nicht in Apple Health', { exact: true })).toBeVisible();
    await page.goto('/#/verbindungen');
    const row = page.locator('li', { hasText: '84,8 kg' });
    await row.getByRole('link', { name: 'Senden' }).click();
    await page.getByRole('dialog', { name: 'In Apple Health angekommen?' }).getByRole('button', { name: 'Noch nicht' }).click();
    await expect(row).toBeVisible();
    await row.getByRole('link', { name: 'Senden' }).click();
    await page.getByRole('dialog', { name: 'In Apple Health angekommen?' }).getByRole('button', { name: 'Ja, ist eingetragen' }).click();
    await expect(page.getByText('Keine offenen Werte – alles Gesendete ist bestätigt.')).toBeVisible();
    expect((await opened(page)).slice(1)).toEqual([
      `shortcuts://run-shortcut?name=HX%20Gewicht&input=text&text=84%2C8%0A${berlinDate(-1)}%2007%3A30`,
      `shortcuts://run-shortcut?name=HX%20Gewicht&input=text&text=84%2C8%0A${berlinDate(-1)}%2007%3A30`
    ]);
    expect(errs).toEqual([]);
  });

  test('Blutdruck und Blutzucker senden: ganze Zahlen in mmHg und mg/dL', async ({ page }) => {
    const errs = watchConsole(page);
    await catchOpen(page);
    await onboard(page);
    await setUpShortcut(page, 'HX Blutdruck');
    await page.locator('summary', { hasText: 'Kurzbefehl „HX Blutzucker“' }).click();
    await page.getByText('„HX Blutzucker“ ist eingerichtet').click();
    await page.goto('/#/einstellungen/einheiten');
    await page.getByRole('group', { name: 'Blutzuckereinheit' }).getByRole('button', { name: 'mmol/L' }).click();
    await page.getByRole('button', { name: 'Zurück' }).click();
    await expect(page).toHaveURL(/#\/einstellungen$/);
    await expect(page.getByText('3 von 4 Kurzbefehlen eingerichtet')).toHaveCount(0);
    await expect(page.getByText('2 von 4 Kurzbefehlen eingerichtet')).toBeVisible();

    await page.getByRole('button', { name: 'Erfassen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Blutdruck/ }).click();
    await page.getByRole('dialog').getByLabel('Oberer Wert (systolisch)').fill('128');
    await page.getByRole('dialog').getByLabel('Unterer Wert (diastolisch)').fill('82');
    await page.getByRole('dialog').getByLabel('Uhrzeit').fill('07:20');
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('link', { name: 'An Health senden' }).click();
    await page.getByRole('dialog', { name: 'In Apple Health angekommen?' }).getByRole('button', { name: 'Ja, ist eingetragen' }).click();

    await page.getByRole('button', { name: 'Erfassen' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Blutzucker/ }).click();
    await page.getByRole('dialog').getByLabel('Blutzucker').fill('5,4');
    await page.getByRole('dialog').getByLabel('Uhrzeit').fill('07:15');
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('link', { name: 'An Health senden' }).click();
    await expect(page.getByRole('dialog', { name: 'In Apple Health angekommen?' })).toContainText('5,4 mmol/L');
    await page.getByRole('dialog', { name: 'In Apple Health angekommen?' }).getByRole('button', { name: 'Noch nicht' }).click();

    const t = berlinDate(0);
    expect(await opened(page)).toEqual([
      `shortcuts://run-shortcut?name=HX%20Blutdruck&input=text&text=128%0A82%0A${t}%2007%3A20`,
      `shortcuts://run-shortcut?name=HX%20Blutzucker&input=text&text=97%0A${t}%2007%3A15`
    ]);
    expect(errs).toEqual([]);
  });
});

test('Blutzucker: Eingabe mit Messzeitpunkt, Anzeige in mg/dL oder mmol/L', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.goto('/#/gesundheit/koerper?typ=glucose');
  await page.getByRole('button', { name: 'Jetzt eintragen' }).click();
  const dlg = page.getByRole('dialog');
  await dlg.getByLabel('Blutzucker').fill('97');
  await dlg.getByLabel('Messzeitpunkt').selectOption('nüchtern');
  await dlg.getByRole('button', { name: 'Speichern' }).dblclick();
  await expect(page.locator('main li')).toHaveCount(1);
  await expect(page.locator('main li')).toContainText('97');
  await expect(page.locator('main li')).toContainText('mg/dL');
  await expect(page.locator('main li')).toContainText('nüchtern');

  await page.goto('/#/einstellungen/einheiten');
  await page.getByRole('group', { name: 'Blutzuckereinheit' }).getByRole('button', { name: 'mmol/L' }).click();
  await page.goto('/#/gesundheit/koerper?typ=glucose');
  await expect(page.getByRole('heading', { name: /Blutzucker/ })).toContainText('mmol/L');
  await expect(page.locator('main li').first()).toContainText('5,4');
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Blutzucker').fill('6,1');
  await page.getByRole('dialog').getByLabel('Uhrzeit').fill('23:59');
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await expect(page.locator('main li').first()).toContainText('6,1');
  await page.goto('/#/gesundheit/koerper');
  await expect(page.locator('li', { has: page.locator('.li-title', { hasText: /^Blutzucker$/ }) })).toContainText('6,1 mmol/L');
  await page.goto('/#/gesundheit/koerper?typ=glucose');
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Blutzucker').fill('60');
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('dialog').getByText(/Bitte einen Wert zwischen 1,1 und 33,3 mmol\/L eingeben/)).toBeVisible();
  expect(errs).toEqual([]);
});

test('Kurzbefehl-Text: aus der Zwischenablage übernehmen, Ernährung und Schritte sehen, zweiter Import bringt nichts Neues', async ({ page, context }) => {
  const errs = watchConsole(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:4173' });
  await onboard(page);
  await page.goto('/#/verbindungen');
  await expect(page.getByText('Dieses Gerät ist kein iPhone oder iPad.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Apple Health öffnen' })).toHaveAttribute('href', 'https://apps.apple.com/de/app/id1242545199');

  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.getByRole('button', { name: 'Aus Zwischenablage einfügen' }).click();
  await expect(page.getByRole('alert')).toContainText('Die Zwischenablage ist leer.');

  await page.evaluate((t) => navigator.clipboard.writeText(t), shortcutText());
  await page.getByRole('button', { name: 'Aus Zwischenablage einfügen' }).click();
  const sheet = page.getByRole('dialog', { name: 'Aus Apple Health übernehmen' });
  await expect(sheet).toContainText('gelesen über Kurzbefehl');
  await expect(sheet.getByRole('switch', { name: /Ernährung \(Tageswerte\)/ })).toBeChecked();
  await expect(sheet).toContainText('2 neu');
  await sheet.getByRole('button', { name: '4 übernehmen' }).click();
  await expect(page.getByText('Aus Apple Health übernommen: 4 neu')).toBeVisible();
  await expect(page.getByText(/2 Körperwerte · 2 Tage Ernährung · 0 Workouts aus Apple Health/)).toBeVisible();

  await page.goto('/#/ernaehrung');
  const card = page.getByRole('region', { name: 'Ernährung aus Apple Health' });
  await expect(card).toContainText('2.150');
  await expect(card).toContainText('165 g');
  await expect(card).toContainText('240 g');
  // Wochenschnitt: Kohlenhydrate nur vom Tag, an dem sie vorliegen (240), nicht (0 + 240) / 2
  await expect(page.getByText(/Apple Health: Ø 2\.150 kcal · E 143 g · K 240 g · F 70 g/)).toBeVisible();

  await page.goto('/#/gesundheit/koerper?typ=steps');
  await expect(page.locator('main li').first()).toContainText('8.432');
  await expect(page.locator('main li').first()).toContainText('Apple Health');

  // Derselbe Text noch einmal, diesmal von Hand eingefügt
  await page.goto('/#/verbindungen');
  await page.locator('summary', { hasText: 'Text selbst einfügen' }).click();
  await page.getByLabel('Text vom Kurzbefehl').fill(shortcutText());
  await page.getByRole('button', { name: 'Text prüfen' }).click();
  await expect(page.getByRole('dialog', { name: 'Aus Apple Health übernehmen' }).getByRole('button', { name: 'Nichts Neues' })).toBeDisabled();
  await expect(page.getByRole('dialog', { name: 'Aus Apple Health übernehmen' })).toContainText('2 schon vorhanden');
  expect(errs).toEqual([]);
});

test('Health-Export (ZIP): Workouts unter Training, Blutdruck und Blutzucker unter Gesundheit, Löschen mit Rückgängig', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.goto('/#/verbindungen');
  await page.getByLabel('Health-Export-Datei wählen').setInputFiles({ name: 'Export.zip', mimeType: 'application/zip', buffer: exportZip() });
  const sheet = page.getByRole('dialog', { name: 'Aus Apple Health übernehmen' });
  await expect(sheet).toContainText('gelesen über Health-Export');
  await sheet.getByRole('button', { name: '4 übernehmen' }).click();
  await expect(page.getByText('Aus Apple Health übernommen: 4 neu')).toBeVisible();

  await page.goto('/#/training');
  const hk = page.locator('section[aria-labelledby="tr-hk"]');
  await expect(hk).toContainText('Krafttraining');
  await expect(hk).toContainText('Lyfta');
  await expect(hk).toContainText('53 min');
  await expect(hk).toContainText('310 kcal');
  await expect(hk.getByRole('link', { name: 'Lyfta öffnen' })).toHaveAttribute('href', 'https://apps.apple.com/de/app/id6443740936');

  await page.goto('/#/gesundheit/koerper?typ=bp');
  await expect(page.locator('main li').first()).toContainText('128/82');
  await expect(page.locator('main li').first()).toContainText('Apple Health · Omron');
  await page.goto('/#/gesundheit/koerper?typ=glucose');
  await expect(page.locator('main li').first()).toContainText('97');
  await page.locator('main li').first().getByRole('button').click();
  await expect(page.getByRole('dialog')).toContainText('Aus Apple Health übernommen (dort eingetragen von Messgerät)');

  await page.goto('/#/bericht');
  await page.getByRole('button', { name: 'Training', exact: true }).click();
  await page.getByRole('button', { name: 'Ernährung', exact: true }).click();
  const report = page.getByRole('article', { name: 'Bericht' });
  await expect(report.getByRole('heading', { name: 'Workouts aus Apple Health' })).toBeVisible();
  await expect(report.getByRole('row', { name: /Krafttraining 53 min 310 Lyfta/ })).toBeVisible();
  await expect(report).toContainText('Aus Apple Health (z. B. YAZIO), getrennt von den HormoneX-Einträgen: 1 Tag. Durchschnitt je Tag mit Werten: 2.300 kcal');

  await page.goto('/#/verbindungen');
  await expect(page.getByText(/2 Körperwerte · 1 Tag Ernährung · 1 Workout aus Apple Health/)).toBeVisible();
  await page.getByRole('button', { name: 'Übernommene Daten löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page.getByText('Übernommene Apple-Health-Daten gelöscht')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Übernommene Daten löschen' })).toHaveCount(0);
  // der Hinweis zum Übernehmen (8 s) kann noch daneben stehen: genau den Lösch-Hinweis rückgängig machen
  await page.locator('.toast', { hasText: 'Übernommene Apple-Health-Daten gelöscht' }).getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByText(/2 Körperwerte · 1 Tag Ernährung · 1 Workout aus Apple Health/)).toBeVisible();

  // Falsche Datei: verständliche Meldung
  await page.getByLabel('Health-Export-Datei wählen').setInputFiles({ name: 'foto.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync({ 'bild.jpg': strToU8('x') })) });
  await expect(page.getByRole('alert')).toContainText('keine export.xml');
  expect(errs).toEqual([]);
});

test('ohne iPhone: kein Senden-Link, auch wenn der Kurzbefehl abgehakt ist', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await setUpShortcut(page, 'HX Gewicht');
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Gewicht eintragen' }).click();
  await page.getByRole('dialog').getByLabel('Gewicht').fill('84,2');
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Gewicht gespeichert')).toBeVisible();
  await expect(page.getByRole('link', { name: 'An Health senden' })).toHaveCount(0);
  await page.goto('/#/verbindungen');
  await expect(page.getByText('Senden geht nur auf iPhone und iPad.')).toBeVisible();
  expect(errs).toEqual([]);
});
