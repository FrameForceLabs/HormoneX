import type { LucideIcon } from 'lucide-react';
import {
  CircleEllipsis,
  HeartPulse,
  Repeat,
  ShoppingBag,
  ShoppingCart,
  Ticket,
  TrainFront,
  UtensilsCrossed
} from 'lucide-react';
import type { CategoryId } from './types';

export interface CategoryMeta {
  id: CategoryId;
  name: string;
  icon: LucideIcon;
  /** CSS-Farbe (Variable), damit Hell/Dunkel automatisch passt */
  color: string;
}

/**
 * Die Reihenfolge ist fest und wird überall gleich benutzt (Donut, Listen).
 * Die Farben wurden so gewählt, dass benachbarte Segmente im Donut auch bei
 * Rot-Grün-Schwäche unterscheidbar bleiben – deshalb die Reihenfolge nicht ändern.
 */
export const CATEGORY_ORDER: CategoryId[] = [
  'lebensmittel',
  'essen',
  'abos',
  'transport',
  'shopping',
  'freizeit',
  'gesundheit',
  'sonstiges'
];

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  lebensmittel: { id: 'lebensmittel', name: 'Lebensmittel', icon: ShoppingCart, color: 'var(--cat-lebensmittel)' },
  essen: { id: 'essen', name: 'Essen & Trinken', icon: UtensilsCrossed, color: 'var(--cat-essen)' },
  abos: { id: 'abos', name: 'Abos', icon: Repeat, color: 'var(--cat-abos)' },
  transport: { id: 'transport', name: 'Transport', icon: TrainFront, color: 'var(--cat-transport)' },
  shopping: { id: 'shopping', name: 'Shopping', icon: ShoppingBag, color: 'var(--cat-shopping)' },
  freizeit: { id: 'freizeit', name: 'Freizeit', icon: Ticket, color: 'var(--cat-freizeit)' },
  gesundheit: { id: 'gesundheit', name: 'Gesundheit', icon: HeartPulse, color: 'var(--cat-gesundheit)' },
  sonstiges: { id: 'sonstiges', name: 'Sonstiges', icon: CircleEllipsis, color: 'var(--cat-sonstiges)' }
};

export const DEFAULT_CATEGORY_NAMES = Object.fromEntries(
  CATEGORY_ORDER.map((id) => [id, CATEGORIES[id].name])
) as Record<CategoryId, string>;
