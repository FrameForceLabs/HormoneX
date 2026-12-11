import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SITES, SITE_REGIONS, siteOf } from '../../data/sites';
import { PICTURES, VIEWS, camera, nearRect, preferredView, sitePoint, viewFor, viewSites, zoomFor, type ViewKey } from './pictures';

/** Breite und Höhe aus dem Kopf einer WebP-Datei (verlustfrei VP8L oder erweitert VP8X) */
function webpSize(file: string): { w: number; h: number } {
  const b = readFileSync(file);
  expect(b.toString('ascii', 0, 4)).toBe('RIFF');
  expect(b.toString('ascii', 8, 12)).toBe('WEBP');
  const chunk = b.toString('ascii', 12, 16);
  if (chunk === 'VP8L') {
    expect(b[20]).toBe(0x2f);
    const bits = b.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  throw new Error(`${file}: unerwartetes Format ${chunk}`);
}

const VIEW_KEYS = VIEWS.map((v) => v.key);
// Bühnen: Telefon, kleines Telefon, Tablet
const STAGES = [[358, 394], [300, 330], [700, 560]] as const;

describe('Bilder der Muskelfigur', () => {
  it('Bilddateien passen zu den Maßen in pictures.ts', () => {
    for (const v of VIEW_KEYS) {
      const p = PICTURES[v];
      expect(webpSize(`public/anatomy/${v}-ganz.webp`), `${v}-ganz`).toEqual({ w: p.full.w, h: p.full.h });
      expect(webpSize(`public/anatomy/${v}-nah.webp`), `${v}-nah`).toEqual({ w: p.near.w, h: p.near.h });
    }
  });

  it('Stellen: jeder Bereich hat beide Seiten, Bezeichnungen bleiben gleich', () => {
    expect(SITES).toHaveLength(SITE_REGIONS.length * 2);
    expect(new Set(SITES.map((s) => s.id)).size).toBe(SITES.length);
    for (const r of SITE_REGIONS) for (const side of ['l', 'r'] as const) expect(siteOf(r.id, side)?.id).toBe(`${r.id}-${side}`);
    expect(siteOf('glute', 'l')?.label).toBe('Gesäß links');
    expect(siteOf('vg', 'r')?.label).toBe('Hüfte seitlich rechts (ventrogluteal)');
    expect(siteOf('delt', 'l')?.label).toBe('Schulter links (vorne)');
  });

  it('jede Stelle ist in ihrer Ansicht zu sehen und liegt auf dem Bild', () => {
    for (const s of SITES) {
      const v = preferredView(s);
      expect(sitePoint(v, s.id), `${s.id} in ${v}`).not.toBeNull();
    }
    for (const v of VIEW_KEYS) {
      const p = PICTURES[v];
      for (const id of viewSites(v)) {
        expect(SITES.some((s) => s.id === id), `${id} bekannt`).toBe(true);
        const pt = sitePoint(v, id)!;
        expect(pt.x, `${v} ${id} x`).toBeGreaterThan(0);
        expect(pt.x, `${v} ${id} x`).toBeLessThan(p.full.w);
        expect(pt.y, `${v} ${id} y`).toBeGreaterThan(0);
        expect(pt.y, `${v} ${id} y`).toBeLessThan(p.full.h);
        const n = p.nearSites[id];
        if (n) {
          expect(n[0]).toBeGreaterThan(0); expect(n[0]).toBeLessThan(p.near.w);
          expect(n[1]).toBeGreaterThan(0); expect(n[1]).toBeLessThan(p.near.h);
        }
      }
    }
  });

  it('Seitenansichten zeigen nur ihre Körperseite, vorne und hinten beide', () => {
    expect(viewSites('links').every((id) => id.endsWith('-l'))).toBe(true);
    expect(viewSites('rechts').every((id) => id.endsWith('-r'))).toBe(true);
    // von vorne liegt die linke Körperseite rechts im Bild, von hinten links
    expect(sitePoint('vorne', 'delt-l')!.x).toBeGreaterThan(sitePoint('vorne', 'delt-r')!.x);
    expect(sitePoint('hinten', 'glute-l')!.x).toBeLessThan(sitePoint('hinten', 'glute-r')!.x);
    // links schaut die Figur nach links: vorne (Schulter vorne) liegt weiter links als hinten (Schulter hinten)
    expect(sitePoint('links', 'delt-l')!.x).toBeLessThan(sitePoint('links', 'rdelt-l')!.x);
    expect(sitePoint('rechts', 'delt-r')!.x).toBeGreaterThan(sitePoint('rechts', 'rdelt-r')!.x);
  });

  it('Ansicht beim Wählen: bleibt, wenn die Stelle zu sehen ist, sonst die passende', () => {
    expect(viewFor('delt-l', 'links')).toBe('links');
    expect(viewFor('delt-l', 'hinten')).toBe('vorne');
    expect(viewFor('glute-r', 'vorne')).toBe('hinten');
    expect(viewFor('quad-l', 'hinten')).toBe('links');
    expect(viewFor('vg-r', 'vorne')).toBe('rechts');
    expect(viewFor('unbekannt', 'hinten')).toBe('hinten');
  });

  it('ganze Figur passt vollständig auf die Bühne', () => {
    for (const [W, H] of STAGES) {
      for (const v of VIEW_KEYS) {
        const p = PICTURES[v];
        const c = camera(v, null, W, H);
        expect(c.zoom).toBe('ganz');
        expect(c.tx).toBeGreaterThanOrEqual(0);
        expect(c.ty).toBeGreaterThanOrEqual(0);
        expect(c.tx + c.k * p.full.w).toBeLessThanOrEqual(W + 1e-6);
        expect(c.ty + c.k * p.full.h).toBeLessThanOrEqual(H + 1e-6);
      }
    }
  });

  it('Zoom auf eine Stelle: vergrößert, Stelle sichtbar, Bilder bleiben scharf', () => {
    for (const [W, H] of STAGES) {
      for (const v of VIEW_KEYS) {
        const full = camera(v, null, W, H);
        for (const id of viewSites(v)) {
          const c = camera(v, id, W, H);
          const label = `${v} ${id} ${W}×${H}`;
          expect(c.zoom, label).toBe(zoomFor(v, id));
          expect(c.k, label).toBeGreaterThan(full.k * 1.3);
          const pt = sitePoint(v, id)!;
          const x = c.tx + c.k * pt.x, y = c.ty + c.k * pt.y;
          // ganze Markierung (44 px) liegt auf der Bühne
          expect(x, label).toBeGreaterThanOrEqual(22);
          expect(x, label).toBeLessThanOrEqual(W - 22);
          expect(y, label).toBeGreaterThanOrEqual(22);
          expect(y, label).toBeLessThanOrEqual(H - 22);
          // höchstens leicht vergrößert gegenüber den Bildpixeln
          const px = c.zoom === 'oben' ? c.k * PICTURES[v].near.s : c.k;
          expect(px, label).toBeLessThanOrEqual(1.21);
        }
      }
    }
  });

  it('Oberkörper vorne und hinten füllt die Telefon-Bühne ohne Schnittkanten der Nahansicht', () => {
    const [W, H] = STAGES[0];
    for (const v of ['vorne', 'hinten'] as ViewKey[]) {
      const n = nearRect(v);
      for (const id of Object.keys(PICTURES[v].nearSites)) {
        const c = camera(v, id, W, H);
        // sichtbarer Ausschnitt in Bildkoordinaten liegt innerhalb der Nahansicht
        const x0 = -c.tx / c.k, y0 = -c.ty / c.k, x1 = (W - c.tx) / c.k, y1 = (H - c.ty) / c.k;
        expect(x0, `${v} ${id}`).toBeGreaterThanOrEqual(n.x - 1e-6);
        expect(x1, `${v} ${id}`).toBeLessThanOrEqual(n.x + n.w + 1e-6);
        expect(y0, `${v} ${id}`).toBeGreaterThanOrEqual(n.y - 1e-6);
        expect(y1, `${v} ${id}`).toBeLessThanOrEqual(n.y + n.h + 1e-6);
      }
    }
  });

  it('ohne Bühnengröße keine ungültigen Zahlen', () => {
    for (const v of VIEW_KEYS) {
      const c = camera(v, viewSites(v)[0] ?? null, 0, 0);
      expect(Number.isFinite(c.k) && Number.isFinite(c.tx) && Number.isFinite(c.ty)).toBe(true);
    }
  });
});
