/**
 * Injektionsstellen für die Körperkarte. Koordinaten im SVG (viewBox 0 0 200 420) der eigenen Figur,
 * x/y für die männliche, xw/yw für die weibliche Figur. Reine Dokumentation, keine Empfehlung.
 */
export interface Site { id: string; label: string; view: 'vorne' | 'hinten'; x: number; y: number; xw: number; yw: number }
// Ansicht von vorne: die linke Körperseite liegt rechts im Bild.
export const SITES: Site[] = [
  { id: 'delt-l', label: 'Schulter links (vorne)', view: 'vorne', x: 154, y: 102, xw: 147, yw: 102 },
  { id: 'delt-r', label: 'Schulter rechts (vorne)', view: 'vorne', x: 46, y: 102, xw: 53, yw: 102 },
  { id: 'brust-l', label: 'Brust links', view: 'vorne', x: 121, y: 113, xw: 118, yw: 111 },
  { id: 'brust-r', label: 'Brust rechts', view: 'vorne', x: 79, y: 113, xw: 82, yw: 111 },
  { id: 'bauch-l', label: 'Bauch links (s.c.)', view: 'vorne', x: 113, y: 170, xw: 111, yw: 172 },
  { id: 'bauch-r', label: 'Bauch rechts (s.c.)', view: 'vorne', x: 87, y: 170, xw: 89, yw: 172 },
  { id: 'quad-l', label: 'Oberschenkel außen links', view: 'vorne', x: 131, y: 254, xw: 132, yw: 252 },
  { id: 'quad-r', label: 'Oberschenkel außen rechts', view: 'vorne', x: 69, y: 254, xw: 68, yw: 252 },
  { id: 'rf-l', label: 'Oberschenkel vorne links', view: 'vorne', x: 117, y: 244, xw: 118, yw: 242 },
  { id: 'rf-r', label: 'Oberschenkel vorne rechts', view: 'vorne', x: 83, y: 244, xw: 82, yw: 242 },
  // Ansicht von hinten: linke Seite links im Bild
  { id: 'rdelt-l', label: 'Schulter links (hinten)', view: 'hinten', x: 46, y: 102, xw: 53, yw: 102 },
  { id: 'rdelt-r', label: 'Schulter rechts (hinten)', view: 'hinten', x: 154, y: 102, xw: 147, yw: 102 },
  { id: 'tri-l', label: 'Trizeps links', view: 'hinten', x: 42, y: 146, xw: 50, yw: 146 },
  { id: 'tri-r', label: 'Trizeps rechts', view: 'hinten', x: 158, y: 146, xw: 150, yw: 146 },
  { id: 'lat-l', label: 'Latissimus links', view: 'hinten', x: 72, y: 146, xw: 75, yw: 146 },
  { id: 'lat-r', label: 'Latissimus rechts', view: 'hinten', x: 128, y: 146, xw: 125, yw: 146 },
  { id: 'vg-l', label: 'Hüfte seitlich links (ventrogluteal)', view: 'hinten', x: 69, y: 198, xw: 68, yw: 204 },
  { id: 'vg-r', label: 'Hüfte seitlich rechts (ventrogluteal)', view: 'hinten', x: 131, y: 198, xw: 132, yw: 204 },
  { id: 'glute-l', label: 'Gesäß links', view: 'hinten', x: 84, y: 216, xw: 83, yw: 222 },
  { id: 'glute-r', label: 'Gesäß rechts', view: 'hinten', x: 116, y: 216, xw: 117, yw: 222 }
];
export const SITE_BY_ID = new Map(SITES.map((s) => [s.id, s]));
/** Position je Figur */
export const sitePos = (s: Site, sex: 'm' | 'w') => (sex === 'w' ? { x: s.xw, y: s.yw } : { x: s.x, y: s.y });
