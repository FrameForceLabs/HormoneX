/**
 * Injektionsstellen. Reine Dokumentation, keine Empfehlung.
 * Wo eine Stelle auf den Bildern der Muskelfigur liegt, steht in src/ui/anatomy/pictures.ts.
 */
export type SiteSide = 'l' | 'r';
export interface SiteRegion { id: string; label: string }
export interface Site { id: string; label: string; region: string; side: SiteSide }

/** Körperbereiche für die Auswahl, von oben nach unten */
export const SITE_REGIONS: SiteRegion[] = [
  { id: 'delt', label: 'Schulter vorne' },
  { id: 'rdelt', label: 'Schulter hinten' },
  { id: 'tri', label: 'Trizeps' },
  { id: 'brust', label: 'Brust' },
  { id: 'lat', label: 'Latissimus' },
  { id: 'bauch', label: 'Bauch' },
  { id: 'vg', label: 'Hüfte seitlich' },
  { id: 'glute', label: 'Gesäß' },
  { id: 'rf', label: 'Oberschenkel vorne' },
  { id: 'quad', label: 'Oberschenkel außen' }
];

const site = (region: string, side: SiteSide, label: string): Site => ({ id: `${region}-${side}`, label, region, side });
export const SITES: Site[] = [
  site('delt', 'l', 'Schulter links (vorne)'),
  site('delt', 'r', 'Schulter rechts (vorne)'),
  site('brust', 'l', 'Brust links'),
  site('brust', 'r', 'Brust rechts'),
  site('bauch', 'l', 'Bauch links (s.c.)'),
  site('bauch', 'r', 'Bauch rechts (s.c.)'),
  site('quad', 'l', 'Oberschenkel außen links'),
  site('quad', 'r', 'Oberschenkel außen rechts'),
  site('rf', 'l', 'Oberschenkel vorne links'),
  site('rf', 'r', 'Oberschenkel vorne rechts'),
  site('rdelt', 'l', 'Schulter links (hinten)'),
  site('rdelt', 'r', 'Schulter rechts (hinten)'),
  site('tri', 'l', 'Trizeps links'),
  site('tri', 'r', 'Trizeps rechts'),
  site('lat', 'l', 'Latissimus links'),
  site('lat', 'r', 'Latissimus rechts'),
  site('vg', 'l', 'Hüfte seitlich links (ventrogluteal)'),
  site('vg', 'r', 'Hüfte seitlich rechts (ventrogluteal)'),
  site('glute', 'l', 'Gesäß links'),
  site('glute', 'r', 'Gesäß rechts')
];
export const SITE_BY_ID = new Map(SITES.map((s) => [s.id, s]));
/** Stelle aus Bereich und Körperseite */
export const siteOf = (region: string, side: SiteSide): Site | undefined => SITE_BY_ID.get(`${region}-${side}`);
