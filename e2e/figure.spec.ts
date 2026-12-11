import { expect, test, type Page } from '@playwright/test';
import { onboard, watchConsole } from './fixtures';

/** Name einer Stelle als Anfang des Knopfnamens (danach folgt „zuletzt …“ oder „noch nicht genutzt“) */
const site = (label: string) => new RegExp('^' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ',');

/** Ist die Ansicht gerade auf den Oberkörper (Nahansicht) vergrößert? */
const zoomedNear = (page: Page) => page.locator('.bp-layer.on.near');

test('Muskelfigur aus Bildern: Ansichten, Wischen, Stelle wählen zoomt und markiert', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.goto('/#/protokoll/stellen');
  const stage = page.getByRole('group', { name: /^Muskelfigur/ });
  await expect(stage).toBeVisible();
  // Bild der aktiven Ansicht ist geladen (unverändert eingebunden, 335 Pixel breit)
  await expect.poll(() => page.locator('.bp-layer.on img.bp-full').evaluate((i: HTMLImageElement) => (i.complete ? i.naturalWidth : 0))).toBe(335);

  const views = page.getByRole('group', { name: 'Ansicht der Figur' });
  await expect(views.getByRole('button', { name: 'Vorne', exact: true })).toHaveAttribute('aria-pressed', 'true');
  for (const label of ['Schulter links (vorne)', 'Brust links', 'Bauch rechts (s.c.)', 'Oberschenkel vorne links', 'Oberschenkel außen rechts']) {
    await expect(stage.getByRole('button', { name: site(label) }), label).toBeVisible();
  }
  await expect(stage.getByRole('button', { name: site('Gesäß links') })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ganzer Körper' })).toHaveCount(0);

  // seitlich wischen: nach links gewischt kommt die linke Körperseite
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width * (0.75 - i * 0.06), box.y + box.height * 0.5);
  await page.mouse.up();
  await expect(views.getByRole('button', { name: 'Links', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(stage.getByRole('button', { name: site('Hüfte seitlich links (ventrogluteal)') })).toBeVisible();
  await expect(stage.getByRole('button', { name: site('Schulter rechts (vorne)') })).toHaveCount(0);

  // Ansicht „Hinten“, Gesäß antippen: Zoom auf den Oberkörper, Stelle markiert
  await views.getByRole('button', { name: 'Hinten', exact: true }).click();
  const glute = stage.getByRole('button', { name: site('Gesäß links') });
  await expect(glute).toBeVisible();
  for (const label of ['Latissimus links', 'Latissimus rechts', 'Trizeps rechts']) {
    await expect(stage.getByRole('button', { name: site(label) }), label).toBeVisible();
  }
  await glute.click();
  await expect(page.getByRole('heading', { name: 'Gesäß links' })).toBeVisible();
  await expect(page.getByText(/Gewählt: Gesäß links/)).toBeVisible();
  await expect(zoomedNear(page)).toHaveCount(1);
  await expect(stage.getByRole('button', { name: site('Gesäß links') })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.bp-dot.sel')).toHaveCount(1);

  // Körperseite wechseln: dieselbe Stelle auf der anderen Seite
  const sides = page.getByRole('group', { name: 'Körperseite' });
  await expect(sides.getByRole('button', { name: 'Linke Körperseite' })).toHaveAttribute('aria-pressed', 'true');
  await sides.getByRole('button', { name: 'Rechte Körperseite' }).click();
  await expect(page.getByRole('heading', { name: 'Gesäß rechts' })).toBeVisible();

  // Auswahl unter der Figur: Schulter vorne liegt hinten nicht, die Figur dreht nach vorne und zoomt heran
  const chips = page.getByRole('group', { name: 'Stelle' });
  await chips.getByRole('button', { name: 'Schulter vorne, rechte Körperseite' }).click();
  await expect(views.getByRole('button', { name: 'Vorne', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Schulter rechts (vorne)' })).toBeVisible();
  await expect(chips.getByRole('button', { name: 'Schulter vorne, rechte Körperseite' })).toHaveAttribute('aria-pressed', 'true');
  await expect(zoomedNear(page)).toHaveCount(1);

  // Oberschenkel: Zoom auf die Beine (Ganzkörperbild), nicht die Nahansicht
  await chips.getByRole('button', { name: 'Oberschenkel außen, rechte Körperseite' }).click();
  await expect(page.getByRole('heading', { name: 'Oberschenkel außen rechts' })).toBeVisible();
  await expect(zoomedNear(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ganzer Körper' })).toBeVisible();

  // ganze Figur, gewählte Stelle bleibt markiert
  await page.getByRole('button', { name: 'Ganzer Körper' }).click();
  await expect(page.getByRole('button', { name: 'Ganzer Körper' })).toHaveCount(0);
  await expect(page.locator('.bp-dot.sel')).toHaveCount(1);
  await expect(page.getByText(/Gewählt: Oberschenkel außen rechts/)).toBeVisible();
  expect(errs).toEqual([]);
});

test('Injektionsstelle in einer Einnahme: Antippen zoomt und markiert, erst „Speichern“ übernimmt', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.goto('/#/protokoll');
  await page.getByRole('button', { name: 'Eintrag', exact: true }).click();
  await page.getByLabel('Name', { exact: true }).fill('Testosteron Enantat');
  await page.getByLabel('Anwendungsweg').selectOption('im');
  await page.getByLabel('Menge je Einnahme').fill('150');
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/#/');
  await page.locator('.dose-body', { hasText: 'Testosteron Enantat' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Injektionsstelle/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Injektionsstelle' });
  await expect(sheet.getByText('HormoneX schlägt keine Stelle vor.')).toBeVisible();
  const save = sheet.getByRole('button', { name: 'Speichern' });
  await expect(save).toBeDisabled();

  await sheet.getByRole('group', { name: 'Stelle' }).getByRole('button', { name: 'Gesäß, linke Körperseite' }).click();
  await expect(sheet.getByText(/Gewählt: Gesäß links/)).toBeVisible();
  await expect(zoomedNear(page)).toHaveCount(1);
  // noch nichts gespeichert: Blatt bleibt offen
  await expect(sheet).toBeVisible();
  await save.dblclick();
  await expect(page.getByText('Stelle: Gesäß links')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.locator('.dose-body', { hasText: 'Testosteron Enantat' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Injektionsstelle Gesäß links/ })).toBeVisible();
  expect(errs).toEqual([]);
});
