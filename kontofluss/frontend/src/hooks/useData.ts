import { useMemo } from 'react';
import { useStore } from '../data/store';
import type { CategoryId, Transaction } from '../lib/types';

const EMPTY: Transaction[] = [];

/** Alle Transaktionen (neueste zuerst) */
export function useTransactions(): Transaction[] {
  return useStore((s) => s.data?.transactions ?? EMPTY);
}

/** Heutiges Datum – über den Store, damit Tests eine feste Zeit setzen können */
export function useToday(): Date {
  const now = useStore((s) => s.now);
  // pro Minute stabil, damit Berechnungen nicht bei jedem Rendern neu laufen
  const minute = Math.floor(now().getTime() / 60_000);
  return useMemo(() => now(), [minute, now]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Anzeigename einer Kategorie (lässt sich in den Einstellungen umbenennen) */
export function useCategoryName(): (id: CategoryId | null) => string {
  const names = useStore((s) => s.data?.categoryNames);
  return (id) => (id ? (names?.[id] ?? id) : '');
}
