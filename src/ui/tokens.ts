/** Farben für SVG-Grafiken. Die Akzentfarben verweisen auf styles/tokens.css (var(--…)) und gehören deshalb
 *  in style={{ fill / stroke / stopColor }}, nicht in SVG-Attribute. */
export const C = {
  accent: 'var(--accent)',
  accent2: 'var(--accent-2)',
  accentDeep: 'var(--accent-deep)',
  ok: '#34D399',
  warn: '#FBBF24',
  danger: '#FF6B7A',
  accentAlt: 'var(--accent-alt)',
  text: '#F5F5F7',
  silver: '#D4D4D8',
  muted: '#A1A1AA',
  subtle: '#8E8E96',
  faint: '#6B6B74',
  surface: '#111113',
  surface2: '#161618',
  bg: '#050505',
  line: 'rgba(255,255,255,0.08)',
  grid: 'rgba(255,255,255,0.06)'
};

/** Eintragsfarben: nur zur Unterscheidung, nie als Status (Grün/Gelb/Rot bleiben dem Status vorbehalten). */
export const ENTRY_HUES = ['var(--accent)', '#A78BFA', '#60A5FA', '#F472B6', '#FB923C', '#818CF8'] as const;

/** Stabile Farbe je Eintrag, aus der ID berechnet (kein Datenfeld) */
export function entryHue(id: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ENTRY_HUES[(h >>> 0) % ENTRY_HUES.length]!;
}

/** SVG-IDs aus useId() ohne Sonderzeichen (für url(#…)) */
export const svgId = (raw: string) => 'x' + raw.replace(/[^a-zA-Z0-9_-]/g, '');
