import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import type { Plan, PlanDay } from '../../db/types';
import { uid } from '../../lib/id';
import { useGuard, useSettings } from '../../lib/hooks';
import { NumberInput, TextField } from '../../ui/fields';
import { Icon } from '../../ui/Icon';
import { useExercises } from './data';
import { ExercisePicker } from './ExercisePicker';
import { useToast } from '../../ui/toast';
import { Confirm } from '../../ui/Sheet';

export default function PlanEdit() {
  const { id = 'neu' } = useParams();
  const existing = useLiveQuery(async (): Promise<Plan | null> => (id === 'neu' ? null : (await db.plans.get(id)) ?? null), [id]);
  if (existing === undefined) return <Page title="Plan" back="/training"><span /></Page>;
  return <Editor key={existing?.id ?? 'neu'} initial={existing} />;
}

function Editor({ initial }: { initial: Plan | null }) {
  const nav = useNavigate();
  const s = useSettings();
  const toast = useToast();
  const { byId } = useExercises();
  const [plan, setPlan] = useState<Plan>(() => initial ?? { id: uid(), name: '', createdAt: Date.now(), days: [{ id: uid(), name: 'Tag A', exercises: [] }] });
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const setDay = (dayId: string, fn: (d: PlanDay) => PlanDay) => setPlan((p) => ({ ...p, days: p.days.map((d) => (d.id === dayId ? fn(d) : d)) }));
  const [save, busy] = useGuard(async () => {
    if (!plan.name.trim()) { setErr('Bitte einen Namen eingeben.'); return; }
    if (plan.days.some((d) => !d.name.trim())) { setErr('Jeder Tag braucht einen Namen.'); return; }
    await db.plans.put({ ...plan, name: plan.name.trim() });
    toast.show('Plan gespeichert');
    nav('/training');
  });

  return (
    <Page title={initial ? 'Plan bearbeiten' : 'Neuer Plan'} back="/training">
      <div className="stack loose">
        <TextField label="Name des Plans" value={plan.name} onChange={(name) => { setErr(null); setPlan({ ...plan, name }); }} placeholder="z. B. Push / Pull / Beine" error={err} maxLength={60} />
        {plan.days.map((day, di) => (
          <section key={day.id} className="card stack">
            <div className="row" style={{ alignItems: 'end' }}>
              <div className="grow"><TextField label={`Tag ${di + 1}`} value={day.name} onChange={(name) => setDay(day.id, (d) => ({ ...d, name }))} maxLength={40} /></div>
              <button className="icon-btn" aria-label={`${day.name} entfernen`} disabled={plan.days.length === 1} onClick={() => setPlan({ ...plan, days: plan.days.filter((d) => d.id !== day.id) })}><Icon name="trash" size={18} /></button>
            </div>
            {day.exercises.length ? (
              <ul className="list">
                {day.exercises.map((pe, i) => (
                  <li key={pe.exerciseId + i} className="stack tight" style={{ padding: '10px 12px' }}>
                    <div className="row between">
                      <span className="ellipsis grow" style={{ fontWeight: 560 }}>{byId.get(pe.exerciseId)?.name ?? 'Unbekannte Übung'}</span>
                      <button className="icon-btn" aria-label="Nach oben" disabled={i === 0} onClick={() => setDay(day.id, (d) => { const ex = [...d.exercises]; [ex[i - 1], ex[i]] = [ex[i]!, ex[i - 1]!]; return { ...d, exercises: ex }; })}><Icon name="chevU" size={18} /></button>
                      <button className="icon-btn" aria-label="Nach unten" disabled={i === day.exercises.length - 1} onClick={() => setDay(day.id, (d) => { const ex = [...d.exercises]; [ex[i + 1], ex[i]] = [ex[i]!, ex[i + 1]!]; return { ...d, exercises: ex }; })}><Icon name="chevD" size={18} /></button>
                      <button className="icon-btn" aria-label="Entfernen" onClick={() => setDay(day.id, (d) => ({ ...d, exercises: d.exercises.filter((_, j) => j !== i) }))}><Icon name="close" size={18} /></button>
                    </div>
                    <div className="form-row three" style={{ gridTemplateColumns: '1fr 1.4fr 1fr' }}>
                      <label className="field"><span className="xs muted">Sätze</span><NumberInput value={pe.sets} integer decimals={0} ariaLabel="Sätze" onChange={(v) => setDay(day.id, (d) => ({ ...d, exercises: d.exercises.map((x, j) => (j === i ? { ...x, sets: Math.max(1, Math.min(20, v ?? 1)) } : x)) }))} /></label>
                      <div className="field"><span className="xs muted">Wdh. von–bis</span><div className="row" style={{ gap: 4 }}>
                        <NumberInput value={pe.repsMin} integer decimals={0} ariaLabel="Wiederholungen von" onChange={(v) => setDay(day.id, (d) => ({ ...d, exercises: d.exercises.map((x, j) => (j === i ? { ...x, repsMin: v ?? 1 } : x)) }))} />
                        <NumberInput value={pe.repsMax} integer decimals={0} ariaLabel="Wiederholungen bis" onChange={(v) => setDay(day.id, (d) => ({ ...d, exercises: d.exercises.map((x, j) => (j === i ? { ...x, repsMax: v ?? 1 } : x)) }))} />
                      </div></div>
                      <label className="field"><span className="xs muted">Pause s</span><NumberInput value={pe.restSec} integer decimals={0} ariaLabel="Pause in Sekunden" onChange={(v) => setDay(day.id, (d) => ({ ...d, exercises: d.exercises.map((x, j) => (j === i ? { ...x, restSec: Math.max(0, Math.min(900, v ?? 0)) } : x)) }))} /></label>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="small muted">Noch keine Übungen.</p>}
            <button className="btn" onClick={() => setPickFor(day.id)}><Icon name="plus" /> Übung</button>
          </section>
        ))}
        <button className="btn" onClick={() => setPlan({ ...plan, days: [...plan.days, { id: uid(), name: `Tag ${String.fromCharCode(65 + plan.days.length)}`, exercises: [] }] })}><Icon name="plus" /> Tag hinzufügen</button>
        <div className="btn-row">
          {initial ? <button className="btn danger" onClick={() => setDel(true)}><Icon name="trash" /> Löschen</button> : null}
          <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
        </div>
      </div>
      {pickFor ? <ExercisePicker onClose={() => setPickFor(null)} onPick={(e) => { setDay(pickFor, (d) => ({ ...d, exercises: [...d.exercises, { exerciseId: e.id, sets: 3, repsMin: 6, repsMax: 12, restSec: s.restDefaultSec }] })); setPickFor(null); }} /> : null}
      {del && initial ? <Confirm title="Plan löschen?" danger confirmLabel="Löschen" text="Abgeschlossene Trainings bleiben erhalten." onClose={() => setDel(false)}
        onConfirm={async () => { await db.plans.delete(initial.id); toast.show('Plan gelöscht', { undo: async () => { await db.plans.put(initial); } }); nav('/training'); }} /> : null}
    </Page>
  );
}
