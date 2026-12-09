import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../../db/db';
import type { Exercise } from '../../db/types';
import { allExercises } from '../../lib/training';

export function useExercises(): { list: Exercise[]; byId: Map<string, Exercise> } {
  const custom = useLiveQuery(() => db.exercises.toArray(), []) ?? [];
  return useMemo(() => {
    const list = allExercises(custom);
    return { list, byId: new Map(list.map((e) => [e.id, e])) };
  }, [custom]);
}
