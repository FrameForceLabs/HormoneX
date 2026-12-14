import { expect, test, type Page } from '@playwright/test';

/** Sammelt Fehler aus der Konsole – am Ende darf keiner aufgetreten sein */
function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('Dashboard: Karte, Donut, Hinweise und letzte Umsätze', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  await expect(page.getByTestId('virtual-card')).toBeVisible();
  await expect(page.getByText('Ausgaben diesen Monat')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hinweise' })).toBeVisible();
  await expect(page.getByText(/Abo Netflix wird in 3 Tagen abgebucht/)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Ausgaben nach Kategorie' })).toBeVisible();
  // Tippen auf eine Kategorie filtert die Liste
  await page.getByRole('list', { name: 'Ausgaben nach Kategorie' }).getByRole('button').first().click();
  await expect(page.getByRole('heading', { name: /^Letzte · / })).toBeVisible();
  expect(errors).toEqual([]);
});

test('alle Seiten über die Tab-Leiste erreichbar', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Hauptnavigation' }).last();
  for (const [tab, heading] of [
    ['Umsätze', 'Umsätze'],
    ['Statistik', 'Statistik'],
    ['Budgets', 'Budgets'],
    ['Abos', 'Abos'],
    ['Übersicht', /Guten|Gute/]
  ] as const) {
    await nav.getByRole('link', { name: tab }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  await page.getByRole('link', { name: 'Einstellungen' }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Einstellungen' })).toBeVisible();
  // keine Seite ist breiter als das iPhone
  for (const path of ['/', '/#/umsaetze', '/#/statistik', '/#/budgets', '/#/abos', '/#/einstellungen']) {
    await page.goto(path);
    await page.waitForTimeout(1200);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width, path).toBeLessThanOrEqual(390);
  }
  expect(errors).toEqual([]);
});

test('Umsätze: Suche, Detailansicht mit Notiz', async ({ page }) => {
  await page.goto('/#/umsaetze');
  await page.getByRole('searchbox', { name: 'Umsätze durchsuchen' }).fill('rewe');
  const first = page.locator('main li button[aria-label^="REWE"]').first();
  await expect(first).toBeVisible();
  await first.click();
  const dialog = page.getByRole('dialog', { name: /Details: REWE/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('textbox').fill('Wocheneinkauf');
  await dialog.getByRole('button', { name: 'Notiz speichern' }).click();
  await expect(dialog.getByText('Gespeichert')).toBeAttached();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.getByRole('searchbox').fill('Wocheneinkauf');
  await expect(page.locator('main li button[aria-label^="REWE"]')).toHaveCount(1);
});

test('Wischen nach links öffnet „Kategorie ändern“ und merkt sich den Händler', async ({ page }) => {
  await page.goto('/#/umsaetze');
  await page.getByRole('searchbox').fill('starbucks');
  const row = page.locator('main li button[aria-label^="Starbucks"]').first();
  await expect(row).toBeVisible();
  const box = (await row.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width - 30, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + box.width - 30 - i * 18, y);
  await page.mouse.up();
  const sheet = page.getByRole('dialog', { name: 'Kategorie ändern' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('radio', { name: /Freizeit/ }).click();
  await expect(sheet.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  await sheet.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Gemerkt: Starbucks → Freizeit')).toBeVisible();
  await expect(sheet).toBeHidden();
  // alle Starbucks-Umsätze haben jetzt die neue Kategorie
  const labels = await page.locator('main li button[aria-label^="Starbucks"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(labels.length).toBeGreaterThan(1);
  expect(labels.every((l) => l?.includes('Freizeit'))).toBe(true);
});

test('TAN-Erinnerung: Freigabe in SecureGo plus, danach verschwindet das Banner', async ({ page }) => {
  await page.goto('/');
  const banner = page.getByRole('region', { name: 'Hinweis Bankzugang' });
  await expect(banner).toContainText('Bankzugang läuft in 5 Tagen ab');
  await banner.getByRole('button', { name: 'Erneuern' }).click();
  const sheet = page.getByRole('dialog', { name: 'Bankzugang erneuern' });
  await sheet.getByRole('button', { name: 'Freigabe anfordern' }).click();
  await expect(sheet.getByText('Bitte in SecureGo plus freigeben')).toBeVisible();
  await expect(sheet.getByText('Freigegeben!')).toBeVisible({ timeout: 8000 });
  await sheet.getByRole('button', { name: 'Fertig' }).click();
  await expect(banner).toBeHidden();
});

test('Live-Zahlung (Apple Pay) erscheint oben auf dem Dashboard', async ({ page }) => {
  await page.goto('/#/einstellungen');
  await page.getByRole('button', { name: /Apple-Pay-Zahlung simulieren/ }).click();
  await expect(page.getByText(/^Apple Pay: /)).toBeVisible();
  const toast = (await page.getByText(/^Apple Pay: /).textContent())!;
  const merchant = toast.replace('Apple Pay: ', '').split(/\s\d/)[0]!.trim();
  await expect(page.locator('section[aria-labelledby="dash-recent"] li button').first()).toHaveAttribute('aria-label', new RegExp(`^${merchant}`));
});

test('Hell-Modus und reduzierte Bewegung', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', colorScheme: 'light', serviceWorkers: 'block', locale: 'de-DE' });
  const page = await ctx.newPage();
  const errors = trackErrors(page);
  await page.goto('/#/einstellungen');
  await page.getByRole('radio', { name: 'Automatisch' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('radio', { name: 'Dunkel' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/');
  await expect(page.getByTestId('virtual-card')).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});
