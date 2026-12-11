import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import type { Exercise, SetType, WorkSet, Workout } from '../../db/types';
import { SET_TYPE_LABEL } from '../../db/types';
import { useExercises } from './data';
import { Icon } from '../../ui/Icon';
import { NumberInput, TextArea } from '../../ui/fields';
import { useGuard, useSettings } from '../../lib/hooks';
import { displayToKg, fmtKg, kgToDisplay } from '../../lib/display';
import { fmtNum, round } from '../../lib/num';
import { fmtDuration, fmtWdShort } from '../../lib/date';
import { uid } from '../../lib/id';
import { ExercisePicker } from './ExercisePicker';
import { useToast } from '../../ui/toast';
import { Confirm, Sheet } from '../../ui/Sheet';
import { deleteWorkoutCascade } from '../../db/actions';
import { bestE1rm, volume } from '../../lib/training';
import { Empty } from '../../ui/common';
import { e1rm } from '../../lib/calc';

const NEXT_TYPE: Record<SetType, SetType> = { arbeit: 'aufwaermen', aufwaermen: 'drop', drop: 'arbeit' };

export default function WorkoutView() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const s = useSettings();
  const toast = useToast();
  const { byId } = useExercises();
  const d = useLiveQuery(async () => {
    const w = await db.workouts.get(id);
    const sets = await db.sets.where('workoutId').equals(id).toArray();
    const plan = w?.planId ? await db.plans.get(w.planId) : undefined;
    return { w, sets, plan };
  }, [id]);
  const history = useLiveQuery(async () => {
    if (!d?.w) return new Map<string, WorkSet[]>();
    const exIds = [...new Set(d.w.exerciseOrder)];
    const all = await db.sets.where('exerciseId').anyOf(exIds).toArray();
    return groupLast(all.filter((x) => x.workoutId !== id && x.done));
  }, [d?.w?.exerciseOrder.join(','), id]);
  const [picker, setPicker] = useState(false);
  const [confirm, setConfirm] = useState<null | 'discard' | 'finish' | 'delete'>(null);
  const [summary, setSummary] = useState<null | { volume: number; sets: number; minutes: number; prs: string[] }>(null);

  if (!d) return <Page title="Training" back="/training"><span /></Page>;
  const w = d.w;
  if (!w) return <Page title="Training" back="/training">{summary ? <Summary data={summary} onClose={() => nav('/training')} /> : <Empty text="Dieses Training existiert nicht mehr." />}</Page>;
  const activeW = w.status === 'aktiv';

  const restFor = (exId: string) => d.plan?.days.find((x) => x.id === w.planDayId)?.exercises.find((e) => e.exerciseId === exId)?.restSec ?? s.restDefaultSec;

  const addExercise = async (e: Exercise) => {
    setPicker(false);
    if (w.exerciseOrder.includes(e.id)) { toast.show(`${e.name} ist bereits im Training.`); return; }
    const last: WorkSet[] = history?.get(e.id) ?? [];
    await db.transaction('rw', db.workouts, db.sets, async () => {
      await db.workouts.update(w.id, { exerciseOrder: [...w.exerciseOrder, e.id] });
      await db.sets.bulkAdd([0, 1, 2].map((i) => ({ id: uid(), workoutId: w.id, exerciseId: e.id, order: i, weight: last.filter((x) => x.type === 'arbeit')[i]?.weight ?? null, reps: null, rir: null, type: 'arbeit' as SetType, done: false, completedAt: null })));
    });
  };

  const finish = async () => {
    const sets = d.sets;
    const minutes = Math.round((Date.now() - w.startedAt) / 60000);
    const prs: string[] = [];
    for (const exId of w.exerciseOrder) {
      const mine = sets.filter((x) => x.exerciseId === exId);
      const best = bestE1rm(mine);
      if (best === null) continue;
      const before = await db.sets.where('exerciseId').equals(exId).toArray();
      const prev = bestE1rm(before.filter((x) => x.workoutId !== w.id));
      if (prev === null || best > prev + 1e-9) prs.push(`${byId.get(exId)?.name ?? 'Übung'}: e1RM ${fmtKg(best, s)}${prev !== null ? ` (vorher ${fmtKg(prev, s)})` : ' (erster Wert)'}`);
    }
    await db.transaction('rw', db.workouts, db.sets, async () => {
      const empty = sets.filter((x) => !x.done && x.reps === null).map((x) => x.id);
      await db.sets.bulkDelete(empty);
      await db.workouts.update(w.id, { status: 'fertig', endedAt: Date.now(), restUntil: null });
    });
    setSummary({ volume: volume(sets), sets: sets.filter((x) => x.done && x.type !== 'aufwaermen').length, minutes, prs });
  };

  return (
    <Page title={w.name} back="/training">
      <div className="stack loose" style={{ paddingBottom: activeW ? 72 : 0 }}>
        <div className="row between top">
          <div className="grow">
            <div className="caps">{activeW ? 'Läuft' : 'Abgeschlossen'} · {fmtWdShort(w.date)}</div>
            <h1>{w.name}</h1>
            <p className="small muted mt1">gestartet {new Date(w.startedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr{w.endedAt ? ` · ${fmtDuration(w.endedAt - w.startedAt)}` : ''} · Volumen {fmtKg(volume(d.sets), s, 0)}</p>
          </div>
        </div>

        {w.exerciseOrder.length === 0 ? <Empty text="Noch keine Übung. Füge die erste hinzu." /> : null}
        {w.exerciseOrder.map((exId) => (
          <ExerciseBlock key={exId} w={w} ex={byId.get(exId)} exId={exId} sets={d.sets.filter((x) => x.exerciseId === exId).sort((a, b) => a.order - b.order)}
            last={history?.get(exId) ?? []} restSec={restFor(exId)} />
        ))}

        <button className="btn" onClick={() => setPicker(true)}><Icon name="plus" /> Übung hinzufügen</button>
        <TextArea label="Notiz zum Training" value={w.note ?? ''} onChange={(note) => void db.workouts.update(w.id, { note })} />

        {activeW ? (
          <div className="btn-row">
            <button className="btn danger" onClick={() => setConfirm('discard')}>Verwerfen</button>
            <button className="btn primary" onClick={() => setConfirm('finish')}><Icon name="check" /> Training beenden</button>
          </div>
        ) : (
          <button className="btn danger" onClick={() => setConfirm('delete')}><Icon name="trash" /> Training löschen</button>
        )}
      </div>

      {activeW ? <RestBar w={w} /> : null}
      {picker ? <ExercisePicker onPick={(e) => void addExercise(e)} onClose={() => setPicker(false)} /> : null}
      {confirm === 'finish' ? <Confirm title="Training beenden?" confirmLabel="Beenden" text="Leere, nicht erledigte Sätze werden entfernt. Erledigte Sätze bleiben gespeichert." onConfirm={finish} onClose={() => setConfirm(null)} /> : null}
      {confirm === 'discard' || confirm === 'delete' ? (
        <Confirm title={confirm === 'discard' ? 'Training verwerfen?' : 'Training löschen?'} danger confirmLabel={confirm === 'discard' ? 'Verwerfen' : 'Löschen'} text="Alle Sätze dieses Trainings werden gelöscht. Direkt danach rückgängig machbar."
          onConfirm={async () => { const undo = await deleteWorkoutCascade(w.id); toast.show('Training gelöscht', { undo }); nav('/training'); }} onClose={() => setConfirm(null)} />
      ) : null}
      {summary ? <Summary data={summary} onClose={() => nav('/training')} /> : null}
    </Page>
  );
}

function Summary({ data, onClose }: { data: { volume: number; sets: number; minutes: number; prs: string[] }; onClose: () => void }) {
  const s = useSettings();
  return (
    <Sheet title="Training gespeichert" onClose={onClose} footer={<button className="btn primary" onClick={onClose}>Fertig</button>}>
      <div className="stack">
        <div className="kpis">
          <div className="kpi"><div className="label">Dauer</div><div className="mid num">{data.minutes} min</div></div>
          <div className="kpi"><div className="label">Arbeitssätze</div><div className="mid num">{data.sets}</div></div>
          <div className="kpi"><div className="label">Volumen</div><div className="mid num">{fmtKg(data.volume, s, 0)}</div></div>
        </div>
        {data.prs.length ? (
          <div className="card stack tight"><div className="row"><Icon name="trophy" className="accent" /><b>Neue Rekorde</b></div>{data.prs.map((p) => <div key={p} className="small silver">{p}</div>)}</div>
        ) : <p className="small muted">Keine neuen e1RM-Rekorde in diesem Training.</p>}
      </div>
    </Sheet>
  );
}

function groupLast(sets: WorkSet[]): Map<string, WorkSet[]> {
  const byEx = new Map<string, Map<string, WorkSet[]>>();
  for (const x of sets) {
    let m = byEx.get(x.exerciseId); if (!m) { m = new Map(); byEx.set(x.exerciseId, m); }
    const a = m.get(x.workoutId); if (a) a.push(x); else m.set(x.workoutId, [x]);
  }
  const out = new Map<string, WorkSet[]>();
  for (const [ex, m] of byEx) {
    let best: WorkSet[] | null = null; let bt = -1;
    for (const arr of m.values()) { const t = Math.max(...arr.map((x) => x.completedAt ?? 0)); if (t > bt) { bt = t; best = arr; } }
    if (best) out.set(ex, best.sort((a, b) => a.order - b.order));
  }
  return out;
}

function ExerciseBlock({ w, ex, exId, sets, last, restSec }: { w: Workout; ex?: Exercise; exId: string; sets: WorkSet[]; last: WorkSet[]; restSec: number }) {
  const s = useSettings();
  const toast = useToast();
  const lastWork = last.filter((x) => x.type !== 'aufwaermen');
  const [toggle] = useGuard(async (st: WorkSet, i: number) => {
    if (st.done) { await db.sets.update(st.id, { done: false, completedAt: null }); return; }
    const ref = lastWork[i] ?? lastWork[lastWork.length - 1];
    const weight = st.weight ?? ref?.weight ?? null;
    const reps = st.reps ?? ref?.reps ?? null;
    if (!reps || reps <= 0) { toast.show('Bitte Wiederholungen eintragen.', { error: true }); return; }
    const now = Date.now();
    await db.transaction('rw', db.sets, db.workouts, async () => {
      await db.sets.update(st.id, { done: true, completedAt: now, weight, reps });
      if (w.status === 'aktiv') await db.workouts.update(w.id, { restUntil: now + restSec * 1000, restTotal: restSec });
    });
  });
  let workNo = 0;
  return (
    <section className="card stack tight" aria-label={ex?.name ?? 'Übung'}>
      <div className="row between">
        <Link to={`/training/uebung/${exId}`} className="grow ex-link" style={{ color: 'inherit', textDecoration: 'none' }}>
          <h3 className="ellipsis">{ex?.name ?? 'Unbekannte Übung'}</h3>
          <div className="xs muted ellipsis">{last.length ? `Letztes Mal: ${lastWork.map((x) => `${fmtNum(kgToDisplay(x.weight ?? 0, s), 1)}×${x.reps}`).join(', ')} ${s.units.weight}` : 'Noch keine frühere Leistung'}</div>
        </Link>
        <button className="icon-btn" aria-label={`${ex?.name ?? 'Übung'} entfernen`} onClick={async () => {
          const before = { order: w.exerciseOrder, sets };
          await db.transaction('rw', db.workouts, db.sets, async () => { await db.workouts.update(w.id, { exerciseOrder: w.exerciseOrder.filter((x) => x !== exId) }); await db.sets.bulkDelete(sets.map((x) => x.id)); });
          toast.show('Übung entfernt', { undo: async () => { await db.transaction('rw', db.workouts, db.sets, async () => { await db.workouts.update(w.id, { exerciseOrder: before.order }); await db.sets.bulkPut(before.sets); }); } });
        }}><Icon name="trash" size={18} /></button>
      </div>
      <div className="set-head"><span>Satz</span><span style={{ textAlign: 'center' }}>{s.units.weight}</span><span style={{ textAlign: 'center' }}>Wdh.</span><span style={{ textAlign: 'center' }}>RIR</span><span style={{ textAlign: 'center' }}>✓</span></div>
      {sets.map((st, i) => {
        if (st.type === 'arbeit') workNo++;
        const ref = lastWork[i] ?? lastWork[lastWork.length - 1];
        const est = st.done && st.weight && st.reps ? e1rm(st.weight, st.reps) : null;
        return (
          <div key={st.id} className={'set-row' + (st.done ? ' done' : '')}>
            <button className={'set-type ' + st.type} aria-label={`${SET_TYPE_LABEL[st.type]} – antippen zum Wechseln`} onClick={() => void db.sets.update(st.id, { type: NEXT_TYPE[st.type] })}>
              {st.type === 'arbeit' ? workNo : st.type === 'aufwaermen' ? 'Auf' : 'D'}
            </button>
            <NumberInput value={st.weight === null ? null : round(kgToDisplay(st.weight, s), 2)} placeholder={ref?.weight ? fmtNum(kgToDisplay(ref.weight, s), 1) : '–'} decimals={2} ariaLabel={`Gewicht Satz ${i + 1}`}
              onChange={(v) => void db.sets.update(st.id, { weight: v === null ? null : displayToKg(v, s) })} />
            <NumberInput value={st.reps} placeholder={ref?.reps ? String(ref.reps) : '–'} integer decimals={0} ariaLabel={`Wiederholungen Satz ${i + 1}`} onChange={(v) => void db.sets.update(st.id, { reps: v })} />
            <NumberInput value={st.rir} placeholder={ref?.rir != null ? String(ref.rir) : '–'} integer decimals={0} ariaLabel={`RIR Satz ${i + 1}`} onChange={(v) => void db.sets.update(st.id, { rir: v === null ? null : Math.max(0, Math.min(10, v)) })} />
            <button className="set-done" aria-pressed={st.done} aria-label={st.done ? `Satz ${i + 1} erledigt – antippen zum Zurücknehmen` : `Satz ${i + 1} abhaken`} title={est ? `e1RM ${fmtKg(est, s)}` : undefined} onClick={() => void toggle(st, i)}>
              {st.done ? <Icon name="check" size={20} stroke={3} /> : null}
            </button>
          </div>
        );
      })}
      <div className="row between">
        <button className="btn ghost sm" onClick={async () => {
          const prev = sets[sets.length - 1];
          await db.sets.add({ id: uid(), workoutId: w.id, exerciseId: exId, order: (prev?.order ?? -1) + 1, weight: prev?.weight ?? null, reps: null, rir: null, type: prev?.type === 'aufwaermen' ? 'arbeit' : prev?.type ?? 'arbeit', done: false, completedAt: null });
        }}><Icon name="plus" size={18} /> Satz</button>
        {sets.length ? <button className="btn ghost sm" onClick={async () => { const l = sets[sets.length - 1]!; await db.sets.delete(l.id); toast.show('Satz entfernt', { undo: async () => { await db.sets.put(l); } }); }}>Letzten Satz entfernen</button> : null}
      </div>
    </section>
  );
}

/** Pausentimer aus Zeitstempeln: läuft nur, solange eine Pause aktiv ist, übersteht Neuladen */
function RestBar({ w }: { w: Workout }) {
  const [now, setNow] = useState(Date.now());
  const until = w.restUntil ?? 0;
  useEffect(() => {
    if (!until || Date.now() > until + 15_000) return;
    const t = window.setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= until && n < until + 1000 && 'vibrate' in navigator) navigator.vibrate?.(200);
      if (n > until + 15_000) window.clearInterval(t);
    }, 1000);
    return () => window.clearInterval(t);
  }, [until]);
  const left = until - now;
  const visible = useMemo(() => !!until && now <= until + 15_000, [until, now]);
  if (!visible) return null;
  return (
    <div className="rest-bar" role="timer" aria-live="off" aria-label="Pausentimer">
      <Icon name="timer" className={left > 0 ? 'accent' : 'ok'} />
      <div className="grow">
        <div className="mid num">{left > 0 ? fmtDuration(left) : 'Pause vorbei'}</div>
        {w.restTotal ? <div className="bar" style={{ marginTop: 4 }}><i style={{ width: `${Math.max(0, Math.min(100, (left / (w.restTotal * 1000)) * 100))}%` }} /></div> : null}
      </div>
      <button className="btn sm" onClick={() => void db.workouts.update(w.id, { restUntil: Math.max(Date.now(), until) + 15_000 })}>+15 s</button>
      <button className="btn sm" onClick={() => void db.workouts.update(w.id, { restUntil: null })}>Fertig</button>
    </div>
  );
}
