/** Feste Wortbeschreibungen je Stufe. "Nicht erfasst" ist nie 0. */
export interface ScaleDef { key: 'mood' | 'energy' | 'sleep' | 'libido' | 'irritability'; label: string; words: [string, string, string, string, string] }
export const SCALES: ScaleDef[] = [
  { key: 'mood', label: 'Stimmung', words: ['sehr gedrückt', 'gedrückt', 'ausgeglichen', 'gut', 'sehr gut'] },
  { key: 'energy', label: 'Energie', words: ['erschöpft', 'müde', 'normal', 'wach', 'voller Energie'] },
  { key: 'sleep', label: 'Schlaf', words: ['sehr schlecht', 'unruhig', 'in Ordnung', 'erholsam', 'sehr erholsam'] },
  { key: 'libido', label: 'Libido', words: ['keine', 'gering', 'normal', 'erhöht', 'stark erhöht'] },
  { key: 'irritability', label: 'Reizbarkeit', words: ['sehr ruhig', 'ruhig', 'normal', 'gereizt', 'sehr gereizt'] }
];
export interface SideDef { key: 'acne' | 'water' | 'hair' | 'breast'; label: string }
export const SIDE_EFFECTS: SideDef[] = [
  { key: 'acne', label: 'Akne' }, { key: 'water', label: 'Wassereinlagerungen' }, { key: 'hair', label: 'Haarausfall' }, { key: 'breast', label: 'Empfindliche Brust' }
];
export const SIDE_WORDS = ['keine', 'leicht', 'deutlich', 'stark'];
export interface ErDef { key: 'erMorning' | 'erForenoon' | 'erEvening' | 'erSex'; label: string }
export const ERECTION: ErDef[] = [
  { key: 'erMorning', label: 'Morgens' }, { key: 'erForenoon', label: 'Vormittags' }, { key: 'erEvening', label: 'Abends' }, { key: 'erSex', label: 'Beim Sex' }
];
export const ER_WORDS = ['keine', 'schwach', 'mittel', 'fest', 'sehr fest'];
