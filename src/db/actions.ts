import { db } from './db';
import type { Dose, DoseStatus, Entry, EntryVersion, Slot } from './types';
import type { DayItem } from '../lib/schedule';
import { uid } from '../lib/id';
import { localTime } from '../lib/date';
import type { Table } from 'dexie';

/** Gespeicherte Fassung einer Plan-Einnahme anlegen oder ändern (planKey eindeutig → keine Duplikate) */
export async function upsertDose(item: DayItem, patch: Partial<Dose>): Promise<Dose> {
  return db.transaction('rw', db.doses, async () => {
    const existing = item.stored ?? (await db.doses.where('planKey').equals(item.key).first());
    const base: Dose = existing ?? {
      id: uid(), entryId: item.entryId, planKey: item.key, plannedDate: item.plannedDate, plannedSlot: item.plannedSlot,
      date: item.date, time: item.time, slot: item.slot, status: 'open', amount: item.amount, unit: item.unit, route: item.route,
      site: item.site, extra: item.extra, updatedAt: Date.now()
    };
    const next: Dose = { ...base, ...patch, updatedAt: Date.now() };
    await db.doses.put(next);
    return next;
  });
}

export async function setStatus(item: DayItem, status: DoseStatus, extra: Partial<Dose> = {}) {
  const patch: Partial<Dose> = { status, ...extra };
  if (status === 'taken' && !item.stored?.time && !extra.time) patch.time = item.time ?? localTimeIfToday(item.date);
  return upsertDose(item, patch);
}
function localTimeIfToday(date: string): string | null {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return date === today ? localTime(now) : null;
}

/** Zustand vor einer Aktion merken, um sie rückgängig zu machen */
export async function snapshotDose(item: DayItem): Promise<() => Promise<void>> {
  const before = item.stored ? { ...item.stored } : await db.doses.where('planKey').equals(item.key).first();
  return async () => {
    if (before) await db.doses.put(before);
    else await db.doses.where('planKey').equals(item.key).delete();
  };
}

export async function moveSlot(item: DayItem, slot: Slot) { return upsertDose(item, { slot }); }
export async function setTime(item: DayItem, time: string | null) { return upsertDose(item, { time }); }
export async function setSite(item: DayItem, site: string | null) { return upsertDose(item, { site }); }
export async function setAmount(item: DayItem, amount: number) { return upsertDose(item, { amount }); }

/** Einzeldosis außerhalb des Plans. id kommt vom Formular → doppeltes Speichern bleibt ein Eintrag. */
export async function saveExtraDose(d: Omit<Dose, 'planKey' | 'extra' | 'updatedAt'>) {
  await db.doses.put({ ...d, planKey: 'extra|' + d.id, extra: true, updatedAt: Date.now() });
}

export async function createEntry(entry: Entry, version: EntryVersion) {
  await db.transaction('rw', db.entries, db.versions, async () => {
    await db.entries.put(entry);
    await db.versions.put(version);
  });
}

/** Löschen mit Rückgängig: liefert eine Funktion, die alles wiederherstellt */
export async function deleteRows<T>(table: Table<T, string>, ids: string[]): Promise<() => Promise<void>> {
  const rows = (await table.bulkGet(ids)).filter(Boolean) as T[];
  await table.bulkDelete(ids);
  return async () => { await table.bulkPut(rows); };
}

export async function deleteEntryCascade(entryId: string): Promise<() => Promise<void>> {
  return db.transaction('rw', db.entries, db.versions, db.doses, async () => {
    const e = await db.entries.get(entryId);
    const vs = await db.versions.where('entryId').equals(entryId).toArray();
    const ds = await db.doses.where('entryId').equals(entryId).toArray();
    await db.entries.delete(entryId);
    await db.versions.bulkDelete(vs.map((v) => v.id));
    await db.doses.bulkDelete(ds.map((d) => d.id));
    return async () => {
      await db.transaction('rw', db.entries, db.versions, db.doses, async () => {
        if (e) await db.entries.put(e);
        await db.versions.bulkPut(vs);
        await db.doses.bulkPut(ds);
      });
    };
  });
}

export async function deleteWorkoutCascade(workoutId: string): Promise<() => Promise<void>> {
  const w = await db.workouts.get(workoutId);
  const sets = await db.sets.where('workoutId').equals(workoutId).toArray();
  await db.transaction('rw', db.workouts, db.sets, async () => {
    await db.workouts.delete(workoutId);
    await db.sets.bulkDelete(sets.map((s) => s.id));
  });
  return async () => {
    await db.transaction('rw', db.workouts, db.sets, async () => {
      if (w) await db.workouts.put(w);
      await db.sets.bulkPut(sets);
    });
  };
}

export async function deletePanelCascade(panelId: string): Promise<() => Promise<void>> {
  const p = await db.labPanels.get(panelId);
  const vals = await db.labValues.where('panelId').equals(panelId).toArray();
  const att = await db.attachments.where('ownerId').equals(panelId).toArray();
  await db.transaction('rw', db.labPanels, db.labValues, db.attachments, async () => {
    await db.labPanels.delete(panelId);
    await db.labValues.bulkDelete(vals.map((v) => v.id));
    await db.attachments.bulkDelete(att.map((a) => a.id));
  });
  return async () => {
    await db.transaction('rw', db.labPanels, db.labValues, db.attachments, async () => {
      if (p) await db.labPanels.put(p);
      await db.labValues.bulkPut(vals);
      await db.attachments.bulkPut(att);
    });
  };
}
