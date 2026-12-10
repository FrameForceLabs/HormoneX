import { useSyncExternalStore } from 'react';
import type { DeviceSync } from '../db/types';

/**
 * Merker „zuletzt etwas eingetragen oder geändert“ (nur auf diesem Gerät, in localStorage).
 * Grundlage für den Punkt am Knopf „Anderes Gerät“: Er zeigt, dass es seit der letzten
 * Sicherung für das andere Gerät neue Einträge gibt. Einstellungen zählen nicht,
 * Laden vom anderen Gerät auch nicht (läuft über quietly()).
 */
const KEY = 'hx-last-change';
const EVT = 'hx-change';
let quiet = 0;

export function noteChange(now = Date.now()): void {
  if (quiet > 0) return;
  try { globalThis.localStorage?.setItem(KEY, String(now)); } catch { return; }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVT));
}

/** Schreibvorgänge, die keine eigene Änderung sind (Laden vom anderen Gerät, Rückgängig) */
export async function quietly<T>(fn: () => Promise<T>): Promise<T> {
  quiet++;
  try { return await fn(); } finally { quiet--; }
}

export function lastChange(): number | null {
  try {
    const v = globalThis.localStorage?.getItem(KEY);
    const n = v ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/** Erst nach dem ersten Sichern oder Laden: Gibt es eigene Änderungen, die das andere Gerät noch nicht hat? */
export function hasUnsaved(ds: DeviceSync, last: number | null): boolean {
  if (!ds.lastExportAt && !ds.lastImportAt) return false;
  return last !== null && last > (ds.cleanAt ?? 0);
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) cb(); };
  window.addEventListener(EVT, cb);
  window.addEventListener('storage', onStorage);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener('storage', onStorage); };
}

export function useLastChange(): number | null {
  return useSyncExternalStore(subscribe, lastChange, () => null);
}
