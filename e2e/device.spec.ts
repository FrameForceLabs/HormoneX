import { test, expect, type Browser, type Page } from '@playwright/test';
import fs from 'node:fs';
import { onboard, seed, watchConsole } from './fixtures';

/** Gerätewechsel (v3): zwei getrennte Browser-Kontexte stehen für iPhone und iPad. */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const PW = 'Starkes-Passwort-42';
const FILE = 'HormoneX-Geraetewechsel.json';

async function device(browser: Browser, userAgent: string, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({
    baseURL: 'http://localhost:4173', viewport, locale: 'de-DE', timezoneId: 'Europe/Berlin', serviceWorkers: 'block', userAgent, hasTouch: true, acceptDownloads: true
  });
  const page = await ctx.newPage();
  return { ctx, page, errs: watchConsole(page) };
}

const devBtn = (page: Page) => page.getByRole('banner').getByRole('button', { name: /^Anderes Gerät/ });
/** Das Blatt „Anderes Gerät“ (die Seite dahinter bleibt im DOM, darum immer darin suchen) */
const sheet = (page: Page) => page.getByRole('dialog').filter({ has: page.locator('.ds-body') });

async function addNote(page: Page, text: string) {
  await page.goto('/#/notizen');
  await page.getByRole('button', { name: 'Notiz', exact: true }).click();
  await page.getByLabel('Text').fill(text);
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('main').getByText(text, { exact: true }).first()).toBeVisible();
}

/** Über den Knopf neben dem Menü sichern (Chromium hat kein Teilen → Download). Liefert den Dateiinhalt. */
async function saveForOther(page: Page, first: boolean): Promise<string> {
  await devBtn(page).click();
  const sh = sheet(page);
  await sh.getByRole('button', { name: /Für anderes Gerät sichern/ }).click();
  if (first) {
    await sh.getByLabel('Neues Passwort (mind. 8 Zeichen)').fill(PW);
    await sh.getByLabel('Passwort wiederholen').fill(PW);
  } else {
    await sh.getByLabel('Passwort', { exact: true }).fill(PW);
  }
  const dl = page.waitForEvent('download');
  await sh.getByRole('button', { name: 'Sichern', exact: true }).click();
  const d = await dl;
  expect(d.suggestedFilename()).toBe(FILE);
  const text = fs.readFileSync(await d.path(), 'utf8');
  await expect(sh.getByText('Gesichert', { exact: true })).toBeVisible();
  await sh.getByRole('button', { name: 'Fertig' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return text;
}

/** Datei wählen, Passwort eingeben, Vorschau öffnen */
async function openLoad(page: Page, content: string, password = PW) {
  await devBtn(page).click();
  const sh = sheet(page);
  await sh.getByRole('button', { name: /Von anderem Gerät laden/ }).click();
  await sh.getByLabel('Sicherungsdatei wählen').setInputFiles({ name: FILE, mimeType: 'application/json', buffer: Buffer.from(content) });
  await sh.getByLabel('Passwort', { exact: true }).fill(password);
  await sh.getByRole('button', { name: 'Weiter' }).click();
}
const tile = (page: Page, label: string) => sheet(page).locator('.diff-tile', { hasText: label }).locator('.big-num');

test('Zwei Geräte: iPhone sichert verschlüsselt, iPad ergänzt die neuen Einträge und behält die eigenen', async ({ browser }) => {
  const A = await device(browser, IPHONE);
  await onboard(A.page);
  await seed(A.page);
  await expect(devBtn(A.page)).toHaveAccessibleName('Anderes Gerät'); // vor dem ersten Sichern kein Punkt
  const file = await saveForOther(A.page, true);
  expect(JSON.parse(file).encrypted).toBe(true);
  expect(file).not.toContain('Testosteron');
  expect(file).not.toContain('Gut geschlafen');

  const B = await device(browser, IPAD, { width: 820, height: 1180 });
  await onboard(B.page);
  await addNote(B.page, 'Notiz vom iPad');
  await openLoad(B.page, file);
  const sB = sheet(B.page);
  await expect(sB.getByText(/^Sicherung von heute, \d\d:\d\d · iPhone$/)).toBeVisible();
  await expect(tile(B.page, 'nur auf diesem Gerät')).toHaveText('1');
  await expect(tile(B.page, 'anders als hier')).toHaveText('0');
  const fresh = Number(await tile(B.page, 'neu').innerText());
  expect(fresh).toBeGreaterThan(50);
  await expect(sB.getByRole('radio', { name: /Neue Einträge ergänzen/ })).toBeChecked();
  await sB.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(sB.getByText('Übernommen', { exact: true })).toBeVisible();
  await expect(sB.getByText(`${fresh} neue Einträge ergänzt.`)).toBeVisible();
  await expect(sB.getByText(/1 Eintrag gibt es nur auf diesem Gerät/)).toBeVisible();
  await sB.getByRole('button', { name: 'Fertig' }).click();

  await B.page.goto('/#/notizen');
  await expect(B.page.getByText('Notiz vom iPad')).toBeVisible();
  await expect(B.page.getByText('Gut geschlafen, Training lief stark.')).toBeVisible();
  await B.page.goto('/#/protokoll');
  await expect(B.page.getByText('Testosteron Enantat').first()).toBeVisible();
  // Das iPad hat eine eigene Notiz, die das iPhone noch nicht hat → Punkt am Knopf
  await expect(devBtn(B.page)).toHaveAccessibleName('Anderes Gerät – Änderungen noch nicht gesichert');

  // Dieselbe Datei noch einmal: Hinweis, nichts Neues, kein Rückgängig nötig
  await openLoad(B.page, file);
  await expect(sB.getByText(/Diese Sicherung hast du schon geladen/)).toBeVisible();
  await expect(tile(B.page, 'neu')).toHaveText('0');
  await sB.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(sB.getByText('Keine neuen Einträge – dieses Gerät hatte schon alles aus der Sicherung.')).toBeVisible();
  await expect(sB.getByRole('button', { name: 'Rückgängig' })).toHaveCount(0);
  await sB.getByRole('button', { name: 'Fertig' }).click();

  // Zurück aufs iPhone: das iPad sichert, das iPhone ergänzt die iPad-Notiz
  const back = await saveForOther(B.page, false);
  await expect(devBtn(B.page)).toHaveAccessibleName('Anderes Gerät');
  await openLoad(A.page, back);
  const sA = sheet(A.page);
  await expect(sA.getByText(/· iPad$/)).toBeVisible();
  await expect(tile(A.page, 'neu')).toHaveText('1');
  await expect(tile(A.page, 'nur auf diesem Gerät')).toHaveText('0');
  await sA.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(sA.getByText('1 neuer Eintrag ergänzt.')).toBeVisible();
  await sA.getByRole('button', { name: 'Fertig' }).click();
  await A.page.goto('/#/notizen');
  await expect(A.page.getByText('Notiz vom iPad')).toBeVisible();

  expect(A.errs).toEqual([]);
  expect(B.errs).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('Neues iPad ohne Einträge: „Genau diesen Stand übernehmen“ ist vorgeschlagen und bringt auch die Einstellungen', async ({ browser }) => {
  const A = await device(browser, IPHONE);
  await onboard(A.page);
  await seed(A.page);
  const lb = (page: Page) => page.getByRole('group', { name: 'Gewichtseinheit' }).getByRole('button', { name: 'lb' });
  await A.page.goto('/#/einstellungen/einheiten');
  await lb(A.page).click();
  await expect(lb(A.page)).toHaveAttribute('aria-pressed', 'true');
  const file = await saveForOther(A.page, true);

  const B = await device(browser, IPAD, { width: 820, height: 1180 });
  await onboard(B.page);
  await openLoad(B.page, file);
  const sB = sheet(B.page);
  await expect(tile(B.page, 'nur auf diesem Gerät')).toHaveText('0');
  await expect(sB.getByText(/Auch die Einstellungen unterscheiden sich/)).toBeVisible();
  await expect(sB.getByRole('radio', { name: /Genau diesen Stand übernehmen/ })).toBeChecked();
  await expect(sB.locator('.choice.on .badge')).toHaveText('Empfohlen');
  await sB.getByRole('button', { name: 'Übernehmen' }).click();
  const c1 = B.page.getByRole('dialog', { name: 'Genau diesen Stand übernehmen?' });
  await expect(c1).toContainText('Einstellungen kommen aus der Sicherung');
  await expect(c1).not.toContainText('entfernt');
  await c1.getByRole('button', { name: 'Übernehmen' }).click(); // nichts nur hier → keine zweite Rückfrage
  await expect(sB.getByText(/^Dieses Gerät hat jetzt den Stand von heute, \d\d:\d\d \(iPhone\)\.$/)).toBeVisible();
  await sB.getByRole('button', { name: 'Fertig' }).click();
  await expect(B.page.getByRole('dialog')).toHaveCount(0);
  await expect(devBtn(B.page)).toHaveAccessibleName('Anderes Gerät'); // gleicher Stand → kein Punkt

  await B.page.goto('/#/einstellungen/einheiten');
  await expect(lb(B.page)).toHaveAttribute('aria-pressed', 'true');
  await B.page.goto('/#/notizen');
  await expect(B.page.getByText('Gut geschlafen, Training lief stark.')).toBeVisible();
  expect(A.errs).toEqual([]);
  expect(B.errs).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('Genau diesen Stand übernehmen: falsches Passwort, zwei Rückfragen, Rückgängig stellt alles wieder her', async ({ browser }) => {
  const A = await device(browser, IPHONE);
  await onboard(A.page);
  await seed(A.page);
  const file = await saveForOther(A.page, true);

  const B = await device(browser, IPAD);
  await onboard(B.page);
  await addNote(B.page, 'Notiz vom iPad');
  await openLoad(B.page, file, 'falsches-Passwort');
  const sB = sheet(B.page);
  await expect(sB.getByRole('alert')).toHaveText('Passwort falsch oder Datei beschädigt.');
  await sB.getByLabel('Passwort', { exact: true }).fill(PW);
  await sB.getByRole('button', { name: 'Weiter' }).click();

  await sB.getByText('Genau diesen Stand übernehmen').click();
  await expect(sB.getByRole('radio', { name: /Genau diesen Stand übernehmen/ })).toBeChecked();
  await expect(sB.getByText(/1 Eintrag, der nur hier ist, wird entfernt\./)).toBeVisible();
  await sB.getByRole('button', { name: 'Übernehmen' }).click();
  const c1 = B.page.getByRole('dialog', { name: 'Genau diesen Stand übernehmen?' });
  await expect(c1).toContainText('1 Eintrag, der nur hier ist, wird entfernt.');
  await expect(c1).toContainText('PIN und Sperre dieses Geräts bleiben');
  await c1.getByRole('button', { name: 'Weiter' }).click();
  const c2 = B.page.getByRole('dialog', { name: 'Wirklich ersetzen?' });
  await c2.getByRole('button', { name: 'Ersetzen' }).click();
  await expect(sB.getByText(/^Dieses Gerät hat jetzt den Stand von heute, \d\d:\d\d \(iPhone\)\.$/)).toBeVisible();

  // Stand prüfen (Blatt bleibt offen, Rückgängig ist noch möglich)
  await B.page.goto('/#/notizen');
  await expect(B.page.locator('main')).toContainText('Gut geschlafen, Training lief stark.');
  await expect(B.page.locator('main')).not.toContainText('Notiz vom iPad');
  await sB.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(B.page.getByText('Laden rückgängig gemacht')).toBeVisible();
  await expect(B.page.getByRole('dialog')).toHaveCount(0);
  await expect(B.page.locator('main')).toContainText('Notiz vom iPad');
  await expect(B.page.locator('main')).not.toContainText('Gut geschlafen, Training lief stark.');

  expect(B.errs).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});

test('iPhone: Teilen-Fenster mit Rückfall, Formular für Schlüsselbund und Face ID', async ({ browser }) => {
  const A = await device(browser, IPHONE);
  // Teilen nachbilden: 1. Aufruf ohne Nutzergeste (NotAllowedError), 2. abgebrochen, 3. erfolgreich
  await A.page.addInitScript(() => {
    const w = window as unknown as { __mode: string[]; __shared: { name: string; type: string; text: string; keys: string[] }[] };
    w.__mode = ['notallowed', 'abort', 'ok'];
    w.__shared = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d?: ShareData) => !!d?.files?.length });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: ShareData) => {
        const m = w.__mode.shift() ?? 'ok';
        if (m === 'notallowed') throw new DOMException('Keine Nutzergeste', 'NotAllowedError');
        if (m === 'abort') throw new DOMException('Abgebrochen', 'AbortError');
        const f = d.files![0]!;
        w.__shared.push({ name: f.name, type: f.type, text: await f.text(), keys: Object.keys(d) });
      }
    });
  });
  await onboard(A.page);
  await addNote(A.page, 'Notiz zum Teilen');
  await devBtn(A.page).click();
  const sA = sheet(A.page);
  await sA.getByRole('button', { name: /Für anderes Gerät sichern/ }).click();

  // Erstes Mal: Benutzername + neues Passwort (Safari schlägt ein starkes Passwort vor und speichert es)
  const form = A.page.locator('form#ds-save');
  await expect(form.getByLabel('Name im Schlüsselbund')).toHaveAttribute('autocomplete', 'username');
  await expect(form.getByLabel('Name im Schlüsselbund')).toHaveValue('HormoneX-Backup');
  await expect(form.getByLabel('Neues Passwort (mind. 8 Zeichen)')).toHaveAttribute('autocomplete', 'new-password');
  await expect(form.getByLabel('Neues Passwort (mind. 8 Zeichen)')).toHaveAttribute('passwordrules', /minlength/);
  await expect(form.getByLabel('Passwort wiederholen')).toHaveAttribute('autocomplete', 'new-password');
  await form.getByLabel('Neues Passwort (mind. 8 Zeichen)').fill('kurz');
  await sA.getByRole('button', { name: 'Sichern', exact: true }).click();
  await expect(sA.getByRole('alert')).toHaveText('Das Passwort muss mindestens 8 Zeichen haben.');
  await form.getByLabel('Neues Passwort (mind. 8 Zeichen)').fill(PW);
  await form.getByLabel('Passwort wiederholen').fill(PW + 'x');
  await sA.getByRole('button', { name: 'Sichern', exact: true }).click();
  await expect(sA.getByRole('alert')).toHaveText('Die Passwörter stimmen nicht überein.');
  await form.getByLabel('Passwort wiederholen').fill(PW);
  await sA.getByRole('button', { name: 'Sichern', exact: true }).click();

  // ohne Nutzergeste → Knopf „Teilen“; abgebrochen → Hinweis; dann erfolgreich
  await expect(sA.getByText('Die Datei ist fertig. Tippe auf „Teilen“ und wähle „In Dateien sichern“.')).toBeVisible();
  await sA.getByRole('button', { name: 'Teilen', exact: true }).click();
  await expect(sA.getByText('Teilen abgebrochen. Die Datei ist noch nicht gesichert.')).toBeVisible();
  await expect(sA.getByRole('button', { name: 'Herunterladen' })).toBeVisible();
  await sA.getByRole('button', { name: 'Teilen', exact: true }).click();
  await expect(sA.getByText('Gesichert', { exact: true })).toBeVisible();
  const shared = await A.page.evaluate(() => (window as unknown as { __shared: { name: string; type: string; text: string; keys: string[] }[] }).__shared);
  expect(shared).toHaveLength(1);
  expect(shared[0]!.name).toBe(FILE);
  expect(shared[0]!.type).toBe('application/json');
  expect(shared[0]!.keys).toEqual(['files']); // nur die Datei, kein Text (sonst legt iOS eine zweite Datei an)
  expect(JSON.parse(shared[0]!.text).encrypted).toBe(true);
  expect(shared[0]!.text).not.toContain('Notiz zum Teilen');
  await sA.getByRole('button', { name: 'Fertig' }).click();

  // Zweites Mal: nur „aktuelles Passwort“ (Ausfüllen per Face ID); Tippfehler fällt auf
  await devBtn(A.page).click();
  await expect(sA.getByRole('button', { name: /Für anderes Gerät sichern/ })).toContainText(/Zuletzt heute, \d\d:\d\d/);
  await sA.getByRole('button', { name: /Für anderes Gerät sichern/ }).click();
  await expect(form.getByLabel('Passwort', { exact: true })).toHaveAttribute('autocomplete', 'current-password');
  await expect(form.getByLabel('Neues Passwort (mind. 8 Zeichen)')).toHaveCount(0);
  await expect(form.getByText(/mit Face ID bzw\. Touch ID bestätigen/)).toBeVisible();
  await form.getByLabel('Passwort', { exact: true }).fill('Starkes-Passwort-43');
  await sA.getByRole('button', { name: 'Sichern', exact: true }).click();
  await expect(sA.getByRole('alert')).toContainText('Das Passwort passt nicht zu deiner letzten Sicherung.');
  await sA.getByRole('button', { name: 'Neues Passwort festlegen' }).click();
  await expect(form.getByLabel('Neues Passwort (mind. 8 Zeichen)')).toBeVisible();
  await sA.getByRole('button', { name: 'Gespeichertes Passwort verwenden' }).click();
  await expect(form.getByLabel('Passwort', { exact: true })).toBeVisible();
  await A.page.keyboard.press('Escape');

  // Das Sichern zählt auch als Backup
  await A.page.goto('/#/daten');
  await expect(A.page.getByText(/Letztes Backup: .*\(heute\)/)).toBeVisible();
  expect(A.errs).toEqual([]);
  await A.ctx.close();
});

test('Knopf neben dem Menü: 44 px, Punkt nur bei neuen Einträgen nach dem ersten Sichern; Daten-Seite öffnet Laden direkt', async ({ page }) => {
  const errs = watchConsole(page);
  await onboard(page);
  const btn = devBtn(page);
  const menu = page.getByRole('banner').getByRole('button', { name: 'Menü öffnen' });
  const b = (await btn.boundingBox())!;
  const m = (await menu.boundingBox())!;
  expect(b.width).toBeGreaterThanOrEqual(44);
  expect(b.height).toBeGreaterThanOrEqual(44);
  expect(b.x + b.width).toBeLessThanOrEqual(m.x + 1); // direkt links neben den drei Strichen
  expect(Math.abs(b.y - m.y)).toBeLessThan(2);

  await addNote(page, 'Erste Notiz');
  await expect(btn).toHaveAccessibleName('Anderes Gerät'); // noch nie gesichert → kein Punkt
  await saveForOther(page, true);
  await expect(btn).toHaveAccessibleName('Anderes Gerät');
  await expect(page.locator('.dev-dot')).toHaveCount(0);

  await addNote(page, 'Zweite Notiz');
  await expect(btn).toHaveAccessibleName('Anderes Gerät – Änderungen noch nicht gesichert');
  await expect(page.locator('.dev-dot')).toBeVisible();
  await btn.click();
  await expect(sheet(page).getByText('Neue Einträge oder Änderungen seit der letzten Sicherung. Das andere Gerät hat sie noch nicht.')).toBeVisible();
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(390);
  await sheet(page).getByRole('button', { name: 'Schließen' }).last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await saveForOther(page, false);
  await expect(btn).toHaveAccessibleName('Anderes Gerät');

  // Daten-Seite: Karte „Anderes Gerät“ springt direkt in den jeweiligen Schritt
  await page.goto('/#/daten');
  await page.getByRole('region', { name: 'Anderes Gerät' }).getByRole('button', { name: /Von anderem Gerät laden/ }).click();
  await expect(page.getByRole('dialog', { name: 'Von anderem Gerät laden' })).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: 'Datei wählen', exact: true })).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Zurück' }).click();
  await expect(page.getByRole('dialog', { name: 'Anderes Gerät' })).toBeVisible();
  expect(errs).toEqual([]);
});

test('Ergänzen lässt sich direkt danach rückgängig machen', async ({ browser }) => {
  const A = await device(browser, IPHONE);
  await onboard(A.page);
  await seed(A.page);
  const file = await saveForOther(A.page, true);

  const B = await device(browser, IPAD);
  await onboard(B.page);
  await addNote(B.page, 'Notiz vom iPad');
  await openLoad(B.page, file);
  const sB = sheet(B.page);
  await sB.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(sB.getByText(/neue Einträge ergänzt\./)).toBeVisible();
  await expect(B.page.locator('main')).toContainText('Gut geschlafen, Training lief stark.');
  await sB.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(B.page.getByText('Laden rückgängig gemacht')).toBeVisible();
  await expect(B.page.locator('main')).not.toContainText('Gut geschlafen, Training lief stark.');
  await expect(B.page.locator('main')).toContainText('Notiz vom iPad');
  // Auch der Vermerk ist zurückgenommen: dieselbe Datei gilt nicht als „schon geladen“
  await openLoad(B.page, file);
  await expect(tile(B.page, 'neu')).not.toHaveText('0');
  await expect(sB.getByText(/Diese Sicherung hast du schon geladen/)).toHaveCount(0);
  expect(B.errs).toEqual([]);
  await A.ctx.close(); await B.ctx.close();
});
