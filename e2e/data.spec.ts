import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { onboard, seed, watchConsole } from './fixtures';

const ROUTES = ['', 'protokoll', 'protokoll/eintrag/e1', 'protokoll/stellen', 'gesundheit/koerper', 'gesundheit/koerper?typ=weight', 'gesundheit/befinden', 'gesundheit/labor',
  'gesundheit/labor/panel/p2', 'gesundheit/labor/marker/testo', 'gesundheit/fotos', 'gesundheit/fotos/vergleich', 'training', 'training/workout/wo0', 'training/uebungen',
  'training/uebung/x-bankdruecken-lh', 'ernaehrung', 'ernaehrung/lebensmittel', 'ernaehrung/ziele', 'zeitachse', 'kalender', 'notizen', 'rechner', 'rechner?tab=e1rm',
  'rechner?tab=scheiben', 'rechner?tab=ffmi', 'rechner?tab=grundumsatz', 'daten', 'bericht', 'einstellungen', 'einstellungen/bereiche', 'einstellungen/einheiten', 'einstellungen/tageszeiten',
  'einstellungen/profil', 'einstellungen/befinden', 'einstellungen/labor', 'einstellungen/training', 'einstellungen/sperre', 'einstellungen/speicher',
  'einstellungen/info', 'hilfe', 'verbindungen', 'verbindungen?bereich=holen',
  'gesundheit/koerper?typ=glucose', 'gesundheit/koerper?typ=steps'];

test('Alle Seiten mit Daten: kein seitliches Scrollen bei 390 px, keine Konsolenfehler, nirgends „TRT+“', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await seed(page);
  for (const r of ROUTES) {
    await page.goto('/#/' + r);
    await expect(page.locator('main')).toBeVisible();
    await page.waitForTimeout(150);
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw, `seitliches Scrollen auf /${r}`).toBeLessThanOrEqual(390);
    expect(await page.locator('body').innerText(), `„TRT+“ auf /${r}`).not.toContain('TRT+');
  }
  expect(errs).toEqual([]);
});

test('Unbestätigte Einnahmen erscheinen nie als genommen (Heute, Bericht, CSV)', async ({ page }) => {
  await onboard(page);
  await seed(page);
  await page.goto('/#/');
  await expect(page.getByText(/unbestätigte Einnahmen/)).toBeVisible();
  await page.goto('/#/bericht');
  await expect(page.locator('.report').getByText(/^unbestätigt \(\d+\)$/).first()).toBeVisible();
  await page.goto('/#/daten');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV herunterladen' }).click();
  const csv = fs.readFileSync(await (await dl).path(), 'utf8');
  const vitD = csv.split('\r\n').filter((l) => l.includes('Vitamin D3'));
  expect(vitD.length).toBeGreaterThan(0);
  expect(vitD.every((l) => l.includes(';unbestätigt;') || l.includes(';offen;'))).toBe(true);
});

test('Verschlüsseltes Backup: Export, alles löschen, Import mit Passwort', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await seed(page);
  await page.goto('/#/daten');
  await page.getByRole('button', { name: 'Backup erstellen' }).click();
  await page.getByText('Mit Passwort verschlüsseln').click();
  await page.getByLabel('Passwort (mind. 8 Zeichen)').fill('geheim-123');
  await page.getByLabel('Passwort wiederholen').fill('geheim-123');
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Herunterladen', exact: true }).click();
  const file = await (await dl).path();
  const text = fs.readFileSync(file, 'utf8');
  expect(text).not.toContain('Testosteron');
  expect(JSON.parse(text).encrypted).toBe(true);
  await expect(page.getByText(/Letztes Backup/)).toBeVisible();

  await page.getByRole('button', { name: 'Alle Daten löschen' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(page.getByText('Ich bin mindestens 18 Jahre alt.')).toBeVisible();

  await onboard(page);
  await page.goto('/#/daten');
  await page.getByRole('button', { name: 'Backup einspielen' }).click();
  await page.getByLabel('Backup-Datei wählen').setInputFiles(file);
  await page.getByLabel('Passwort des Backups').fill('falsch-000');
  await page.getByRole('button', { name: 'Entschlüsseln' }).click();
  await expect(page.getByRole('alert')).toContainText('Passwort');
  await page.getByLabel('Passwort des Backups').fill('geheim-123');
  await page.getByRole('button', { name: 'Entschlüsseln' }).click();
  await expect(page.getByText('Inhalt der Datei')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Einspielen' }).click();
  await expect(page.getByText(/Datensätze ergänzt/)).toBeVisible();
  await page.goto('/#/protokoll');
  await expect(page.getByText('Testosteron Enantat').first()).toBeVisible();
  await page.goto('/#/gesundheit/fotos');
  await expect(page.locator('img[src^="blob:"]').first()).toBeVisible();
  expect(errs).toEqual([]);
});
