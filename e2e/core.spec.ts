import { test, expect } from '@playwright/test';
import { berlinDate, onboard, watchConsole } from './fixtures';

test('Erster Start: 18+ und „kein Arzt“ sind Pflicht, Notfallseite ist vorher erreichbar', async ({ page }) => {
  const errs = watchConsole(page);
  await page.goto('/');
  const weiter = page.getByRole('button', { name: 'Weiter' });
  await expect(weiter).toBeDisabled();
  await page.getByText('Ich bin mindestens 18 Jahre alt.').click();
  await expect(weiter).toBeDisabled();
  await page.getByText(/Ich habe verstanden/).click();
  await expect(weiter).toBeEnabled();

  await page.getByRole('link', { name: 'Alle Notfall-Hinweise' }).click();
  await expect(page.getByRole('heading', { name: /Sofort Hilfe holen/ })).toBeVisible();
  await expect(page.locator('a[href="tel:112"]').first()).toBeVisible();
  await expect(page.locator('a[href="tel:08001110111"]')).toBeVisible();
  await page.getByRole('link', { name: 'Zurück' }).click();

  await onboard(page);
  await page.reload();
  await expect(page.getByText('Ich bin mindestens 18 Jahre alt.')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('Eintrag anlegen: Doppeltipp erzeugt einen Eintrag, Vergangenes ist unbestätigt, Bestätigen mit Rückgängig', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.goto('/#/protokoll');
  await page.getByRole('button', { name: 'Eintrag', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Vitamin D3');
  await page.getByLabel('Menge je Einnahme').fill('1000');
  await page.getByLabel('Einheit').selectOption('IE');
  await page.getByLabel('Beginn').fill(berlinDate(-3));
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).dblclick();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('a[href*="/protokoll/eintrag/"]', { hasText: 'Vitamin D3' })).toHaveCount(1);

  await page.goto('/#/');
  // drei vergangene Tage ohne Bestätigung: unbestätigt, nicht genommen
  await expect(page.getByText(/3 unbestätigte Einnahmen/)).toBeVisible();
  await expect(page.getByLabel('0 von 1 genommen', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Vitamin D3 als genommen bestätigen' }).click();
  await expect(page.getByLabel('1 von 1 genommen', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('0 von 1 genommen', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Vitamin D3 als genommen bestätigen' }).click();
  await expect(page.getByLabel('1 von 1 genommen', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('1 von 1 genommen', { exact: true })).toBeVisible();
  await expect(page.getByText(/3 unbestätigte Einnahmen/)).toBeVisible();
  expect(errs).toEqual([]);
});

test('Gewicht mit Komma und Laborwert mit sichtbarer Umrechnung', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.getByRole('button', { name: 'Gewicht eintragen' }).click();
  await page.getByRole('dialog').getByLabel('Gewicht').fill('84,2');
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText(/^84,2\s?kg$/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^84,2\s?kg$/)).toBeVisible();

  await page.goto('/#/gesundheit/labor');
  await page.getByRole('button', { name: 'Befund erfassen' }).click();
  await page.getByLabel('Labor', { exact: true }).fill('Testlabor');
  await page.getByRole('dialog').getByRole('button', { name: 'Weiter zu den Werten' }).click();
  await expect(page).toHaveURL(/labor\/panel\//);
  await page.getByRole('button', { name: 'Wert', exact: true }).click();
  await page.getByLabel('Marker suchen').fill('Testosteron gesamt');
  await page.getByRole('button', { name: /^Testosteron gesamt/ }).click();
  await page.getByLabel('Wert wie gedruckt').fill('20');
  await page.getByLabel('von', { exact: true }).fill('8,64');
  await page.getByLabel('bis', { exact: true }).fill('29');
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('button', { name: /^Testosteron gesamt Ref\. 8,64–29/ })).toBeVisible();
  await page.goto('/#/gesundheit/labor');
  await page.getByRole('link', { name: /Testosteron gesamt/ }).click();
  await expect(page).toHaveURL(/labor\/marker\/testo/);
  await page.getByRole('button', { name: 'ng/dL' }).click();
  await expect(page.getByText(/576,8/).first()).toBeVisible();
  expect(errs).toEqual([]);
});

test('Training: Satz überlebt Neuladen', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.goto('/#/training');
  await page.getByRole('button', { name: 'Training starten' }).click();
  await page.getByRole('button', { name: 'Freies Training ohne Plan' }).click();
  await expect(page).toHaveURL(/training\/workout\//);
  await page.getByRole('button', { name: 'Übung hinzufügen' }).click();
  await page.getByLabel('Übung suchen').fill('Bankdrücken');
  await page.getByRole('button', { name: /^Bankdrücken Brust/ }).click();
  await page.getByLabel('Gewicht Satz 1').fill('100');
  await page.getByLabel('Wiederholungen Satz 1').fill('5');
  await page.getByRole('button', { name: 'Satz 1 abhaken' }).click();
  await expect(page.getByRole('timer', { name: 'Pausentimer' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: /Satz 1 erledigt/ })).toBeVisible();
  await expect(page.getByLabel('Gewicht Satz 1')).toHaveValue('100');
  expect(errs).toEqual([]);
});

test('Ernährung: eigenes Lebensmittel zur Mahlzeit', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.goto('/#/ernaehrung');
  await page.getByRole('button', { name: 'Zu Frühstück hinzufügen' }).click();
  await page.getByRole('button', { name: 'Manuell' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Skyr natur');
  await page.getByLabel('Energie').fill('63');
  await page.getByLabel('Eiweiß').fill('11');
  await page.getByLabel('Kohlenhydrate').fill('4');
  await page.getByLabel('Fett', { exact: true }).fill('0,2');
  await page.getByRole('button', { name: 'Weiter zur Menge' }).click();
  await page.getByLabel('Menge in Gramm').fill('200');
  await page.getByRole('dialog').getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(page.getByText('Skyr natur')).toBeVisible();
  await expect(page.getByText('126 kcal').first()).toBeVisible();
  expect(errs).toEqual([]);
});
