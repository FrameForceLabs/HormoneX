import { expect, test, type Locator, type Page } from '@playwright/test';
import { onboard, seed, watchConsole } from './fixtures';

// Gesten mit echter Touch-Eingabe (wie ein Finger auf dem Handy); Knöpfe bleiben überall die Alternative
test.use({ hasTouch: true });

async function touchDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps = 14) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

/** Element in die Bildschirmmitte holen und seine Fläche liefern */
async function centered(loc: Locator) {
  await loc.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await loc.page().waitForTimeout(200);
  const b = await loc.boundingBox();
  if (!b) throw new Error('nicht sichtbar');
  return b;
}

async function ready(page: Page) {
  await onboard(page);
  await seed(page);
  // der einmalige Wisch-Hinweis soll die Prüfungen nicht stören
  await page.evaluate(() => localStorage.setItem('hx-swipe-hint', '1'));
}

test('Heute: Einnahme nach rechts wischen bestätigt, nach links lässt aus – mit Rückgängig, auch mit der Maus', async ({ page }) => {
  const errs = watchConsole(page);
  await ready(page);
  await page.goto('/#/');
  const row = page.locator('.swipe-row', { hasText: 'Vitamin D3' });
  const check = row.locator('.dose-check');
  await expect(check).toHaveAttribute('data-s', 'open');

  let b = await centered(row);
  await touchDrag(page, { x: b.x + 60, y: b.y + b.height / 2 }, { x: b.x + 290, y: b.y + b.height / 2 + 4 });
  await expect(check).toHaveAttribute('data-s', 'taken');
  await expect(page.getByText('Vitamin D3: genommen')).toBeVisible();
  // ein Wisch ist kein Antippen: kein Detailblatt
  await expect(page.getByRole('dialog')).toHaveCount(0);

  b = await centered(row);
  await touchDrag(page, { x: b.x + b.width - 60, y: b.y + b.height / 2 }, { x: b.x + b.width - 290, y: b.y + b.height / 2 });
  await expect(check).toHaveAttribute('data-s', 'skipped');
  await page.locator('.toast', { hasText: 'Vitamin D3: ausgelassen' }).getByRole('button', { name: 'Rückgängig' }).click();
  await expect(check).toHaveAttribute('data-s', 'taken');

  // kurzer Zug unter der Schwelle ändert nichts
  const row2 = page.locator('.swipe-row', { hasText: 'Testosteron Enantat' });
  const check2 = row2.locator('.dose-check');
  b = await centered(row2);
  await touchDrag(page, { x: b.x + 60, y: b.y + b.height / 2 }, { x: b.x + 120, y: b.y + b.height / 2 }, 6);
  await page.waitForTimeout(500);
  await expect(check2).toHaveAttribute('data-s', 'open');

  // Maus (Zeiger) funktioniert genauso
  b = await centered(row2);
  await page.mouse.move(b.x + 60, b.y + b.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(b.x + 60 + i * 20, b.y + b.height / 2);
  await page.mouse.up();
  await expect(check2).toHaveAttribute('data-s', 'taken');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('Blatt: nach unten ziehen schließt es, ein kurzer Zug federt zurück', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.getByRole('button', { name: 'Erfassen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Erfassen' });
  await expect(dialog).toBeVisible();
  await page.waitForTimeout(600);
  let d = (await page.locator('.sheet-drag').boundingBox())!;
  await touchDrag(page, { x: d.x + d.width / 2, y: d.y + 20 }, { x: d.x + d.width / 2, y: d.y + 60 }, 5);
  await page.waitForTimeout(500);
  await expect(dialog).toBeVisible();
  d = (await page.locator('.sheet-drag').boundingBox())!;
  await touchDrag(page, { x: d.x + d.width / 2, y: d.y + 20 }, { x: d.x + d.width / 2, y: d.y + 380 });
  await expect(dialog).toHaveCount(0);
  // die Seite ist danach wieder scrollbar
  expect(await page.evaluate(() => document.body.style.overflow)).toBe('');
  expect(errs).toEqual([]);
});

test('Seitlich wischen: Tag in Ernährung, Bereich in Gesundheit, Monat im Kalender', async ({ page }) => {
  const errs = watchConsole(page);
  await ready(page);

  await page.goto('/#/ernaehrung');
  const day = page.getByRole('button', { name: 'Zu heute springen' });
  await expect(day).toHaveText('Heute');
  const dayCard = page.locator('.hswipe .card').first();
  // Wisch über die Tageskarte; die Lage wird jedes Mal neu gemessen (die Seitenlänge ändert sich mit dem Tag)
  const swipeDay = async (dir: 'links' | 'rechts') => {
    await page.waitForTimeout(400);
    const c = await centered(dayCard);
    const [x0, x1] = dir === 'links' ? [c.x + c.width - 40, c.x + 40] : [c.x + 40, c.x + c.width - 40];
    await touchDrag(page, { x: x0, y: c.y + 40 }, { x: x1, y: c.y + 44 });
  };
  // nicht über heute hinaus
  await swipeDay('links');
  await page.waitForTimeout(400);
  await expect(day).toHaveText('Heute');
  await swipeDay('rechts');
  await expect(day).not.toHaveText('Heute');
  await swipeDay('links');
  await expect(day).toHaveText('Heute');
  let b: { x: number; y: number; width: number; height: number };

  await page.goto('/#/gesundheit/koerper');
  b = await centered(page.locator('.health-pager .value-tile').first());
  await touchDrag(page, { x: b.x + b.width - 10, y: b.y + b.height / 2 }, { x: b.x + b.width - 250, y: b.y + b.height / 2 });
  await expect(page).toHaveURL(/#\/gesundheit\/befinden$/);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/#/kalender');
  const label = page.locator('.row.between .btn.ghost').first();
  const before = await label.innerText();
  b = await centered(page.locator('.cal-grid').nth(1));
  await touchDrag(page, { x: b.x + b.width - 30, y: b.y + 80 }, { x: b.x + 30, y: b.y + 84 });
  await expect(label).not.toHaveText(before);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('Nach unten ziehen am Seitenanfang sucht nach einer neuen Version und meldet das Ergebnis', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  await page.goto('/#/');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  // kurzer Zug: nichts passiert
  await touchDrag(page, { x: 195, y: 220 }, { x: 195, y: 280 }, 6);
  await page.waitForTimeout(800);
  await expect(page.locator('.toast')).toHaveCount(0);
  // langer Zug: Prüfung läuft (in den Tests ist der Service Worker gesperrt)
  await touchDrag(page, { x: 195, y: 220 }, { x: 195, y: 500 }, 16);
  await expect(page.getByText('Nach Updates suchen ist in diesem Browser gerade nicht möglich.')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.getElementById('main')!.style.translate)).toMatch(/^(|none|0px)$/);
  expect(errs).toEqual([]);
});
