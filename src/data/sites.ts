/** Injektionsstellen für die Körperkarte. Koordinaten im SVG (viewBox 0 0 200 420). Reine Dokumentation. */
export interface Site { id: string; label: string; view: 'vorne' | 'hinten'; x: number; y: number }
// Ansicht von vorne: die linke Körperseite liegt rechts im Bild.
export const SITES: Site[] = [
  { id: 'delt-l', label: 'Schulter links (vorne)', view: 'vorne', x: 150, y: 92 },
  { id: 'delt-r', label: 'Schulter rechts (vorne)', view: 'vorne', x: 50, y: 92 },
  { id: 'brust-l', label: 'Brust links', view: 'vorne', x: 124, y: 112 },
  { id: 'brust-r', label: 'Brust rechts', view: 'vorne', x: 76, y: 112 },
  { id: 'bauch-l', label: 'Bauch links (s.c.)', view: 'vorne', x: 115, y: 172 },
  { id: 'bauch-r', label: 'Bauch rechts (s.c.)', view: 'vorne', x: 85, y: 172 },
  { id: 'quad-l', label: 'Oberschenkel außen links', view: 'vorne', x: 132, y: 262 },
  { id: 'quad-r', label: 'Oberschenkel außen rechts', view: 'vorne', x: 68, y: 262 },
  { id: 'rf-l', label: 'Oberschenkel vorne links', view: 'vorne', x: 114, y: 250 },
  { id: 'rf-r', label: 'Oberschenkel vorne rechts', view: 'vorne', x: 86, y: 250 },
  // Ansicht von hinten: linke Seite links im Bild
  { id: 'rdelt-l', label: 'Schulter links (hinten)', view: 'hinten', x: 50, y: 92 },
  { id: 'rdelt-r', label: 'Schulter rechts (hinten)', view: 'hinten', x: 150, y: 92 },
  { id: 'tri-l', label: 'Trizeps links', view: 'hinten', x: 38, y: 138 },
  { id: 'tri-r', label: 'Trizeps rechts', view: 'hinten', x: 162, y: 138 },
  { id: 'lat-l', label: 'Latissimus links', view: 'hinten', x: 74, y: 140 },
  { id: 'lat-r', label: 'Latissimus rechts', view: 'hinten', x: 126, y: 140 },
  { id: 'vg-l', label: 'Hüfte seitlich links (ventrogluteal)', view: 'hinten', x: 66, y: 196 },
  { id: 'vg-r', label: 'Hüfte seitlich rechts (ventrogluteal)', view: 'hinten', x: 134, y: 196 },
  { id: 'glute-l', label: 'Gesäß links', view: 'hinten', x: 84, y: 214 },
  { id: 'glute-r', label: 'Gesäß rechts', view: 'hinten', x: 116, y: 214 }
];
export const SITE_BY_ID = new Map(SITES.map((s) => [s.id, s]));
