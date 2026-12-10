import Dexie, { type Table } from 'dexie';
import { noteChange } from '../lib/changes';
import type {
  Phase, Entry, EntryVersion, Dose, Stack, LabPanel, LabValue, MarkerPrice, CustomMarker, Attachment, BodyValue,
  CheckIn, Photo, Note, Exercise, Plan, Workout, WorkSet, Cardio, Food, Recipe, MealItem, WaterLog, DayType, Settings,
  HealthDay, HealthWorkout
} from './types';

export const DB_NAME = 'hormonex';

/** Schema-Historie. Neue Versionen werden NUR angehängt, nie geändert. */
export const SCHEMA_V1: Record<string, string> = {
  phases: 'id, start, type',
  entries: 'id, name, startDate',
  versions: 'id, entryId, validFrom',
  doses: 'id, &planKey, entryId, date, status, site',
  stacks: 'id',
  labPanels: 'id, date, status',
  labValues: 'id, panelId, markerId, name',
  markerPrices: 'markerKey',
  customMarkers: 'id, name',
  attachments: 'id, ownerId',
  body: 'id, [type+date], date, type',
  checkins: 'id, date',
  photos: 'id, date, pose',
  notes: 'id, date, updatedAt',
  exercises: 'id, name, muscle',
  plans: 'id',
  workouts: 'id, date, status',
  sets: 'id, workoutId, exerciseId',
  cardio: 'id, date',
  foods: 'id, name, barcode, lastUsed',
  recipes: 'id, name',
  mealItems: 'id, date, [date+meal]',
  water: 'id, date',
  dayTypes: 'date',
  settings: 'key'
};

/** Version 2: Apple-Health-Brücke. Nur Änderungen gegenüber Version 1. */
export const SCHEMA_V2_CHANGES: Record<string, string> = {
  body: 'id, [type+date], date, type, extKey',
  healthDays: 'date',
  healthWorkouts: 'id, date'
};
/** Aktuelles Gesamtschema (Grundlage für Backup und „Alle Daten löschen“) */
export const LATEST_SCHEMA: Record<string, string> = { ...SCHEMA_V1, ...SCHEMA_V2_CHANGES };

export const DATA_TABLES = Object.keys(LATEST_SCHEMA);
export const CURRENT_DB_VERSION = 2;

export class HXDB extends Dexie {
  phases!: Table<Phase, string>;
  entries!: Table<Entry, string>;
  versions!: Table<EntryVersion, string>;
  doses!: Table<Dose, string>;
  stacks!: Table<Stack, string>;
  labPanels!: Table<LabPanel, string>;
  labValues!: Table<LabValue, string>;
  markerPrices!: Table<MarkerPrice, string>;
  customMarkers!: Table<CustomMarker, string>;
  attachments!: Table<Attachment, string>;
  body!: Table<BodyValue, string>;
  checkins!: Table<CheckIn, string>;
  photos!: Table<Photo, string>;
  notes!: Table<Note, string>;
  exercises!: Table<Exercise, string>;
  plans!: Table<Plan, string>;
  workouts!: Table<Workout, string>;
  sets!: Table<WorkSet, string>;
  cardio!: Table<Cardio, string>;
  foods!: Table<Food, string>;
  recipes!: Table<Recipe, string>;
  mealItems!: Table<MealItem, string>;
  water!: Table<WaterLog, string>;
  dayTypes!: Table<DayType, string>;
  settings!: Table<Settings, string>;
  healthDays!: Table<HealthDay, string>;
  healthWorkouts!: Table<HealthWorkout, string>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores(SCHEMA_V1);
    // Version 2 ergänzt nur: Index für Doppelimport-Schutz und zwei neue Tabellen. Vorhandene Daten bleiben unverändert.
    this.version(2).stores(SCHEMA_V2_CHANGES);
    // Künftige Versionen hier anhängen, z. B.:
    // this.version(3).stores({ ... }).upgrade(async (tx) => { ... });

    // Merker für eigene Änderungen (Punkt am Knopf „Anderes Gerät“). Ändert keine Daten; Einstellungen zählen nicht.
    this.use({
      stack: 'dbcore',
      name: 'hx-change-note',
      create: (down) => ({
        ...down,
        table: (tableName: string) => {
          const t = down.table(tableName);
          if (tableName === 'settings') return t;
          return { ...t, mutate: (req) => t.mutate(req).then((res) => { noteChange(); return res; }) };
        }
      })
    });
  }
}

export const db = new HXDB();

/** Speicher dauerhaft anfordern (Browser darf dann nicht automatisch löschen) */
export async function requestPersist(): Promise<boolean | null> {
  try {
    if (typeof navigator === 'undefined' || !navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}
