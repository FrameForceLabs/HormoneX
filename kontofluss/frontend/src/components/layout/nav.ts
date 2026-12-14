import { ArrowLeftRight, ChartColumn, LayoutGrid, Repeat, Settings, Target, type LucideIcon } from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** in der unteren Leiste auf dem iPhone sichtbar */
  tab: boolean;
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Übersicht', icon: LayoutGrid, tab: true },
  { to: '/umsaetze', label: 'Umsätze', icon: ArrowLeftRight, tab: true },
  { to: '/statistik', label: 'Statistik', icon: ChartColumn, tab: true },
  { to: '/budgets', label: 'Budgets', icon: Target, tab: true },
  { to: '/abos', label: 'Abos', icon: Repeat, tab: true },
  { to: '/einstellungen', label: 'Einstellungen', icon: Settings, tab: false }
];
