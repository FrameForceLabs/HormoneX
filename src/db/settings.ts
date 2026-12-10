import { db } from './db';
import type { Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  key: 'app',
  onboarded: false,
  ageConfirmedAt: null,
  modules: { training: true, nutrition: true, protocol: true, health: true, lab: true, photos: true, timeline: true, calendar: true, notes: true },
  checkinExtras: { sideEffects: false, erection: false },
  units: { weight: 'kg', length: 'cm', glucose: 'mg/dL' },
  slotTimes: { morgens: '08:00', mittags: '13:00', abends: '20:00', nachts: '22:30' },
  profile: { sex: null, birthYear: null, heightCm: null, pal: 1.55 },
  goals: null,
  waterGoalMl: 3000,
  labRangeHint: true,
  blurThumbs: false,
  pin: null,
  lockAfterMin: 1,
  restDefaultSec: 120,
  barKg: 20,
  platesKg: [25, 20, 15, 10, 5, 2.5, 1.25],
  persisted: null,
  health: { setup: { import: false, weight: false, bp: false, glucose: false }, lastImportAt: null, lastImportVia: null },
  deviceSync: {
    savedOnce: false, account: 'HormoneX-Backup', includeMedia: true, pwCheck: null,
    lastExportAt: null, lastExportId: null, lastImportAt: null, lastImportId: null, lastImportFileAt: null, lastImportFrom: null, cleanAt: null
  }
};

/** Fehlende Felder (z. B. nach Updates) mit Standardwerten auffüllen, ohne Vorhandenes zu überschreiben */
export function withDefaults(s: Partial<Settings> | undefined): Settings {
  const d = DEFAULT_SETTINGS;
  if (!s) return { ...d };
  return {
    ...d, ...s,
    key: 'app',
    modules: { ...d.modules, ...(s.modules ?? {}) },
    checkinExtras: { ...d.checkinExtras, ...(s.checkinExtras ?? {}) },
    units: { ...d.units, ...(s.units ?? {}) },
    slotTimes: { ...d.slotTimes, ...(s.slotTimes ?? {}) },
    profile: { ...d.profile, ...(s.profile ?? {}) },
    health: { ...d.health, ...(s.health ?? {}), setup: { ...d.health.setup, ...(s.health?.setup ?? {}) } },
    deviceSync: { ...d.deviceSync, ...(s.deviceSync ?? {}) }
  };
}

export async function getSettings(): Promise<Settings> {
  return withDefaults(await db.settings.get('app'));
}

export async function updateSettings(patch: Partial<Settings> | ((s: Settings) => Partial<Settings>)): Promise<Settings> {
  return db.transaction('rw', db.settings, async () => {
    const cur = await getSettings();
    const p = typeof patch === 'function' ? patch(cur) : patch;
    const next = withDefaults({ ...cur, ...p });
    await db.settings.put(next);
    return next;
  });
}
