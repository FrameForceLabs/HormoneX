import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { useExercises } from './data';
import { bestE1rm, records } from '../../lib/training';
import { useSettings } from '../../lib/hooks';
import { fmtKg, kgToDisplay } from '../../lib/display';
import { fmtNum } from '../../lib/num';
import { fmtShort, fmtWdShort, localDate, toDateTime } from '../../lib/date';
import { LineChart } from '../../ui/charts';
import { C } from '../../ui/tokens';
import { Empty } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { ExerciseForm } from './ExercisePicker';
import { useToast } from '../../ui/toast';
import { epleyLabel } from '../../lib/calc';

export default function ExerciseDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const s = useSettings();
  const toast = useToast();
  const { byId } = useExercises();
  const ex = byId.get(id);
  const [edit, setEdit] = useState(false);
  const d = useLiveQuery(async () => {
    const sets = await db.sets.where('exerciseId').equals(id).toArray();
    const wIds = [...new Set(sets.map((x) => x.workoutId))];
    const ws = (await db.workouts.bulkGet(wIds)).filter((w): w is NonNullable<typeof w> => !!w);
    return { sets, ws };
  }, [id]);
  const sessions = useMemo(() => {
    if (!d) return [];
    return d.ws.map((w) => ({ w, sets: d.sets.filter((x) => x.workoutId === w.id && x.done).sort((a, b) => a.order - b.order) })).filter((x) => x.sets.length).sort((a, b) => b.w.date.localeCompare(a.w.date));
  }, [d]);
  if (!ex) return <Page title="Übung" back="/training/uebungen"><Empty text="Übung nicht gefunden." /></Page>;
  const r = records(d?.sets ?? []);
  const pts = [...sessions].reverse().map((x) => ({ x: toDateTime(x.w.date).getTime(), y: bestE1rm(x.sets) })).filter((p): p is { x: number; y: number } => p.y !== null).map((p) => ({ x: p.x, y: kgToDisplay(p.y, s) }));
  return (
    <Page title={ex.name} back="/training/uebungen">
      <div className="stack loose">
        <div className="row between top">
          <div><div className="caps">{ex.muscle} · {ex.equipment}</div><h1>{ex.name}</h1>{ex.secondary?.length ? <p className="small muted mt1">Nebenmuskeln: {ex.secondary.join(', ')}</p> : null}</div>
          {ex.custom ? <button className="icon-btn bordered" aria-label="Bearbeiten" onClick={() => setEdit(true)}><Icon name="edit" /></button> : null}
        </div>
        <div className="kpis">
          <div className="kpi"><div className="label">Bestes e1RM</div><div className="mid num">{r.maxE1rm ? fmtKg(r.maxE1rm, s) : '–'}</div></div>
          <div className="kpi"><div className="label">Höchstes Gewicht</div><div className="mid num">{r.maxWeight ? fmtKg(r.maxWeight, s) : '–'}</div></div>
          <div className="kpi"><div className="label">Meiste Wdh.</div><div className="mid num">{r.maxReps ?? '–'}</div></div>
          <div className="kpi"><div className="label">Bester Satz (Vol.)</div><div className="mid num">{r.maxVolumeSet ? fmtKg(r.maxVolumeSet, s, 0) : '–'}</div></div>
        </div>
        {pts.length > 1 ? (
          <div className="card">
            <LineChart ariaLabel="e1RM-Verlauf" series={[{ id: 'e', points: pts, color: C.accent, dots: true, label: `e1RM (${s.units.weight})` }]} fmtX={(x) => fmtShort(localDate(new Date(x)))} fmtY={(y) => fmtNum(y, 0)} />
            <p className="xs muted mt1">{epleyLabel()}. Aufwärmsätze zählen nicht.</p>
          </div>
        ) : null}
        <section className="section">
          <h2>Verlauf</h2>
          {sessions.length ? (
            <ul className="list">
              {sessions.slice(0, 30).map(({ w, sets }) => (
                <li key={w.id}><Link className="li" to={`/training/workout/${w.id}`}><div className="li-main"><div className="li-title">{fmtWdShort(w.date)} · {w.name}</div><div className="li-sub num">{sets.map((x) => `${fmtNum(kgToDisplay(x.weight ?? 0, s), 1)}×${x.reps}${x.type === 'aufwaermen' ? ' (Auf)' : x.type === 'drop' ? ' (D)' : ''}`).join(', ')}</div></div><Icon name="chevR" size={18} className="muted" /></Link></li>
              ))}
            </ul>
          ) : <p className="small muted">Noch keine erledigten Sätze.</p>}
        </section>
        {ex.custom ? (
          <button className="btn danger" onClick={async () => { const e = ex; await db.exercises.delete(e.id); toast.show('Übung gelöscht', { undo: async () => { await db.exercises.put(e); } }); nav('/training/uebungen'); }}><Icon name="trash" /> Eigene Übung löschen</button>
        ) : null}
      </div>
      {edit ? <ExerciseForm existing={ex} onClose={() => setEdit(false)} /> : null}
    </Page>
  );
}
