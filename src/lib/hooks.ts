import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { DEFAULT_SETTINGS, withDefaults } from '../db/settings';
import type { Settings } from '../db/types';
import { localDate } from './date';

/**
 * Einstellungen kommen über einen Kontext aus App, die erst rendert, wenn sie geladen sind.
 * So startet kein Formular mit Standardwerten (z. B. kg statt lb), nur weil die Abfrage noch läuft.
 */
export const SettingsCtx = createContext<Settings>(DEFAULT_SETTINGS);
export function useSettings(): Settings {
  return useContext(SettingsCtx);
}
export function useSettingsLoaded(): Settings | undefined | null {
  const s = useLiveQuery(async () => (await db.settings.get('app')) ?? null, []);
  return useMemo(() => (s === undefined ? undefined : s === null ? null : withDefaults(s)), [s]);
}

/** Heutiges lokales Datum; aktualisiert sich um Mitternacht und bei Rückkehr in die App (kein Polling). */
export function useToday(): string {
  const [today, setToday] = useState(localDate());
  useEffect(() => {
    let t = 0;
    const schedule = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
      t = window.setTimeout(() => { setToday(localDate()); schedule(); }, next.getTime() - now.getTime());
    };
    schedule();
    const onVis = () => { if (document.visibilityState === 'visible') setToday(localDate()); };
    document.addEventListener('visibilitychange', onVis);
    return () => { window.clearTimeout(t); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  return today;
}

/** Doppeltippen-Schutz: Aktion läuft höchstens einmal gleichzeitig */
export function useGuard<A extends unknown[]>(fn: (...a: A) => Promise<void> | void): [(...a: A) => Promise<void>, boolean] {
  const busy = useRef(false);
  const [running, setRunning] = useState(false);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const run = useCallback(async (...a: A) => {
    if (busy.current) return;
    busy.current = true; setRunning(true);
    try { await fnRef.current(...a); } finally { busy.current = false; setRunning(false); }
  }, []);
  return [run, running];
}

/** Formularentwurf, der Fehlermeldungen, Neuladen und App-Wechsel übersteht */
export function useDraft<T>(key: string | null, initial: () => T): [T, (v: T | ((p: T) => T)) => void, () => void] {
  const storageKey = key ? 'hx-draft:' + key : null;
  const [state, setState] = useState<T>(() => {
    if (storageKey) {
      try { const raw = localStorage.getItem(storageKey); if (raw) return { ...initial(), ...JSON.parse(raw) } as T; } catch { /* ignorieren */ }
    }
    return initial();
  });
  const set = useCallback((v: T | ((p: T) => T)) => {
    setState((prev) => {
      const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v;
      if (storageKey) { try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* voll */ } }
      return next;
    });
  }, [storageKey]);
  const clear = useCallback(() => { if (storageKey) localStorage.removeItem(storageKey); }, [storageKey]);
  return [state, set, clear];
}

/** Tastaturhöhe (iOS) als CSS-Variable --kb, damit Blätter über der Tastatur bleiben */
export function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--kb', (kb > 80 ? kb : 0) + 'px');
    };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    update();
    return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
  }, []);
}

export function useMedia(q: string): boolean {
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return m;
}

/** Objekt-URL für Blobs mit Aufräumen */
export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}
