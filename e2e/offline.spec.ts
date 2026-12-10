import { test, expect } from '@playwright/test';
import { onboard } from './fixtures';

test.use({ serviceWorkers: 'allow' });

test('Offline: App startet nach dem ersten Besuch ohne Netz, Daten bleiben', async ({ page, context }) => {
  await onboard(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  // warten, bis der Service Worker die Seite kontrolliert
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  await page.getByRole('button', { name: 'Gewicht eintragen' }).click();
  await page.getByRole('dialog').getByLabel('Gewicht').fill('90');
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText(/^90\s?kg$/)).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(/^90\s?kg$/)).toBeVisible();
  await page.goto('/#/rechner?tab=e1rm');
  await expect(page.getByRole('heading', { name: 'Rechner' })).toBeVisible();
  // Gerätewechsel wird erst bei Bedarf geladen – muss offline ebenfalls bereitstehen
  await page.getByRole('banner').getByRole('button', { name: /^Anderes Gerät/ }).click();
  await expect(page.getByRole('dialog', { name: 'Anderes Gerät' })).toBeVisible();
  await page.keyboard.press('Escape');
  await context.setOffline(false);
});
