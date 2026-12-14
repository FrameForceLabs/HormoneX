// Erzeugt die App-Icons (PNG) aus scripts/logo.svg.
// Aufruf: npm run icons   (nutzt den Chromium-Browser von Playwright)
import { chromium } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const svg = await readFile(new URL('./logo.svg', import.meta.url), 'utf8');
const out = new URL('../public/icons/', import.meta.url);
await mkdir(out, { recursive: true });

// Varianten: abgerundet (Browser-Tab), vollflächig (iOS rundet selbst ab),
// „maskable“ mit Sicherheitsrand für Android.
const fullBleed = svg.replace(/rx="114"/g, 'rx="0"');
const maskable = fullBleed.replace('<path', '<g transform="translate(51.2 51.2) scale(0.8)"><path').replace('</svg>', '</g></svg>');

const jobs = [
  ['icon-192.png', 192, fullBleed],
  ['icon-512.png', 512, fullBleed],
  ['maskable-512.png', 512, maskable],
  ['apple-touch-icon.png', 180, fullBleed]
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, markup] of jobs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${markup.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  const png = await page.locator('svg').screenshot({ omitBackground: true });
  await writeFile(new URL(name, out), png);
  console.log('✓', name);
}
await browser.close();
await writeFile(new URL('logo.svg', out), svg);
console.log('✓ logo.svg');
