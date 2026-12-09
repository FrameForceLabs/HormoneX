import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { Dose, Entry, EntryVersion, Phase } from '../../db/types';

export interface ProtocolData { entries: Entry[]; versions: EntryVersion[]; doses: Dose[]; phases: Phase[] }
const EMPTY: ProtocolData = { entries: [], versions: [], doses: [], phases: [] };

export function useProtocol(): ProtocolData & { loaded: boolean } {
  const d = useLiveQuery(async () => {
    const [entries, versions, doses, phases] = await Promise.all([db.entries.toArray(), db.versions.toArray(), db.doses.toArray(), db.phases.orderBy('start').toArray()]);
    return { entries, versions, doses, phases };
  }, []);
  return d ? { ...d, loaded: true } : { ...EMPTY, loaded: false };
}

export function currentPhase(phases: Phase[], date: string): Phase | null {
  const act = phases.filter((p) => p.start <= date && (!p.end || date <= p.end));
  return act.sort((a, b) => b.start.localeCompare(a.start))[0] ?? null;
}
