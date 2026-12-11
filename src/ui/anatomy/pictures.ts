import { SITE_BY_ID, type Site } from '../../data/sites';

/**
 * Bilder der Muskelfigur für die Injektionsstellen: je Ansicht ein Ganzkörperbild und eine Nahansicht des Oberkörpers
 * (public/anatomy/<ansicht>-ganz.webp und -nah.webp, unverändert aus der Bildvorlage ausgeschnitten).
 * Alle Angaben in Pixeln. Gemeinsames Koordinatensystem ist das Ganzkörperbild der jeweiligen Ansicht;
 * die Nahansicht liegt darin an (x, y) mit dem Maßstab s (ein Pixel der Nahansicht = s Pixel des Ganzkörperbilds).
 * Die Ansicht „links“ zeigt die linke Körperseite (Figur schaut im Bild nach links), „rechts“ die rechte.
 */
export type ViewKey = 'vorne' | 'hinten' | 'links' | 'rechts';
export type Zoom = 'ganz' | 'oben' | 'beine';
type Pt = readonly [number, number];
export interface Rect { x: number; y: number; w: number; h: number }
interface Picture {
  full: { w: number; h: number };
  near: { w: number; h: number; x: number; y: number; s: number };
  /** Ausschnitt für die Oberschenkel (im Ganzkörperbild) */
  legs: Rect | null;
  /** Stellen auf der Nahansicht, in Pixeln der Nahansicht */
  nearSites: Record<string, Pt>;
  /** Stellen unterhalb der Nahansicht, in Pixeln des Ganzkörperbilds */
  fullSites: Record<string, Pt>;
}

export const VIEWS: { key: ViewKey; label: string }[] = [
  { key: 'vorne', label: 'Vorne' },
  { key: 'hinten', label: 'Hinten' },
  { key: 'links', label: 'Links' },
  { key: 'rechts', label: 'Rechts' }
];

export const PICTURES: Record<ViewKey, Picture> = {
  // Von vorne: die linke Körperseite liegt rechts im Bild
  vorne: {
    full: { w: 335, h: 660 },
    near: { w: 423, h: 565, x: 28.79, y: -7.77, s: 0.651 },
    legs: { x: 40, y: 230, w: 255, h: 330 },
    nearSites: {
      'delt-l': [346, 220], 'delt-r': [80, 220], 'brust-l': [276, 232], 'brust-r': [150, 232], 'bauch-l': [250, 395], 'bauch-r': [176, 395]
    },
    fullSites: { 'quad-l': [230, 380], 'quad-r': [106, 380], 'rf-l': [205, 372], 'rf-r': [131, 372] }
  },
  // Von hinten: die linke Körperseite liegt links im Bild
  hinten: {
    full: { w: 326, h: 660 },
    near: { w: 360, h: 565, x: 56, y: -10.05, s: 0.67 },
    legs: null,
    nearSites: {
      'rdelt-l': [42, 215], 'rdelt-r': [272, 213], 'tri-l': [32, 290], 'tri-r': [285, 290], 'lat-l': [80, 305], 'lat-r': [232, 305],
      'vg-l': [86, 438], 'vg-r': [226, 438], 'glute-l': [108, 468], 'glute-r': [204, 468]
    },
    fullSites: {}
  },
  // Linke Körperseite: Figur schaut nach links, vorne ist links im Bild
  links: {
    full: { w: 143, h: 660 },
    near: { w: 189, h: 565, x: 6.56, y: -7.11, s: 0.674 },
    legs: { x: 0, y: 230, w: 143, h: 330 },
    nearSites: { 'delt-l': [100, 212], 'rdelt-l': [140, 215], 'tri-l': [142, 292], 'vg-l': [140, 425], 'glute-l': [158, 455] },
    fullSites: { 'quad-l': [70, 395], 'rf-l': [49, 385] }
  },
  // Rechte Körperseite: Figur schaut nach rechts, vorne ist rechts im Bild
  rechts: {
    full: { w: 143, h: 660 },
    near: { w: 185, h: 565, x: 6.5, y: -6.53, s: 0.6785 },
    legs: { x: 0, y: 230, w: 143, h: 330 },
    nearSites: { 'delt-r': [92, 212], 'rdelt-r': [52, 215], 'tri-r': [50, 290], 'vg-r': [52, 425], 'glute-r': [38, 455] },
    fullSites: { 'quad-r': [72, 395], 'rf-r': [94, 385] }
  }
};

/** Adresse eines Bilds (liegt in public/anatomy und wird vom Service Worker für offline vorgehalten) */
export const pictureSrc = (view: ViewKey, part: 'ganz' | 'nah') => `${import.meta.env.BASE_URL}anatomy/${view}-${part}.webp`;

/** Rand um die ganze Figur (Pixel des Ganzkörperbilds) */
const PAD = 6;
/** Höchste Vergrößerung: CSS-Pixel je Bildpixel, damit die Bilder scharf bleiben */
const NEAR_MAX = 1.05;
const FULL_MAX = 1.2;

/** Lage der Nahansicht im Ganzkörperbild */
export function nearRect(view: ViewKey): Rect {
  const n = PICTURES[view].near;
  return { x: n.x, y: n.y, w: n.w * n.s, h: n.h * n.s };
}

/** Punkt einer Stelle im Ganzkörperbild der Ansicht, oder null, wenn die Stelle dort nicht zu sehen ist */
export function sitePoint(view: ViewKey, id: string): { x: number; y: number } | null {
  const p = PICTURES[view];
  const n = p.nearSites[id];
  if (n) return { x: p.near.x + n[0] * p.near.s, y: p.near.y + n[1] * p.near.s };
  const f = p.fullSites[id];
  return f ? { x: f[0], y: f[1] } : null;
}

/** Stellen, die in einer Ansicht zu sehen sind */
export const viewSites = (view: ViewKey): string[] => [...Object.keys(PICTURES[view].nearSites), ...Object.keys(PICTURES[view].fullSites)];

/** Vergrößerung, mit der eine Stelle gezeigt wird: Oberkörper (Nahansicht) oder Oberschenkel */
export function zoomFor(view: ViewKey, id: string): Zoom | null {
  const p = PICTURES[view];
  if (p.nearSites[id]) return 'oben';
  if (p.fullSites[id]) return 'beine';
  return null;
}

/** Ansicht, in der eine Stelle am besten zu sehen ist */
export function preferredView(s: Site): ViewKey {
  switch (s.region) {
    case 'rdelt': case 'tri': case 'lat': case 'glute': return 'hinten';
    case 'vg': case 'quad': return s.side === 'l' ? 'links' : 'rechts';
    default: return 'vorne';
  }
}

/** Ansicht für eine gewählte Stelle: die aktuelle, wenn die Stelle dort zu sehen ist, sonst die passende */
export function viewFor(id: string, current: ViewKey): ViewKey {
  if (sitePoint(current, id)) return current;
  const s = SITE_BY_ID.get(id);
  return s ? preferredView(s) : current;
}

export interface Camera { k: number; tx: number; ty: number; zoom: Zoom }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** Mitte des Fensters auf einer Achse: auf die Stelle ausgerichtet, aber ohne über den Bildausschnitt hinauszuragen */
function axis(c: number, win: number, b0: number, bw: number): number {
  return win >= bw ? b0 + bw / 2 : clamp(c, b0 + win / 2, b0 + bw - win / 2);
}

/**
 * Kamera für eine Bühne der Größe W × H (CSS-Pixel): Bildpunkt (x, y) erscheint bei (tx + k·x, ty + k·y).
 * Ohne Stelle (oder wenn sie in der Ansicht nicht zu sehen ist) zeigt sie die ganze Figur.
 */
export function camera(view: ViewKey, focus: string | null, W: number, H: number): Camera {
  const p = PICTURES[view];
  const fw = p.full.w + 2 * PAD, fh = p.full.h + 2 * PAD;
  const kFull = W > 0 && H > 0 ? Math.min(W / fw, H / fh) : 1;
  const zoom = focus ? zoomFor(view, focus) : null;
  const pt = focus ? sitePoint(view, focus) : null;
  const b = zoom === 'oben' ? nearRect(view) : zoom === 'beine' ? p.legs : null;
  if (!zoom || !pt || !b || !(W > 0 && H > 0)) {
    return { k: kFull, tx: W / 2 - kFull * (p.full.w / 2), ty: H / 2 - kFull * (p.full.h / 2), zoom: 'ganz' };
  }
  const kMax = zoom === 'oben' ? NEAR_MAX / p.near.s : FULL_MAX;
  const k = Math.max(kFull, Math.min(Math.max(W / b.w, H / b.h), kMax));
  const cx = axis(pt.x, W / k, b.x, b.w);
  const cy = axis(pt.y, H / k, b.y, b.h);
  return { k, tx: W / 2 - k * cx, ty: H / 2 - k * cy, zoom };
}
