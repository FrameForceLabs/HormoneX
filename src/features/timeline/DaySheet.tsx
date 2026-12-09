import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '../../ui/Sheet';
import { db } from '../../db/db';
import { fmtLong } from '../../lib/date';
import { useProtocol, currentPhase } from '../protocol/data';
import { buildDay, type DayItem } from '../../lib/schedule';
import { useSettings, useToday } from '../../lib/hooks';
import { SLOT_LABEL, BODY_LABEL, MEASURE_TYPES } from '../../db/types';
import { fmtNum } from '../../lib/num';
import { StatusTag } from '../../ui/common';
import { DoseSheet } from '../protocol/DoseSheet';
import { sumMacros } from '../../lib/nutrition';
import { fmtCm, fmtKg } from '../../lib/display';
import { SCALES } from '../../data/scales';
import { volume } from '../../lib/training';

/** Alles von einem Tag: Einnahmen, Körper, Training, Ernährung, Befinden, Labor, Notizen */
export function DaySheet({ date, onClose }: { date: string; onClose: () => void }) {
  const today = useToday();
  const s = useSettings();
  const proto = useProtocol();
  const [dose, setDose] = useState<DayItem | null>(null);
  const d = useLiveQuery(async () => {
    const workouts = await db.workouts.where('date').equals(date).toArray();
    const sets = workouts.length ? await db.sets.where('workoutId').anyOf(workouts.map((w) => w.id)).toArray() : [];
    return {
      body: await db.body.where('date').equals(date).toArray(), workouts, sets,
      meals: await db.mealItems.where('date').equals(date).toArray(), checkins: await db.checkins.where('date').equals(date).toArray(),
      panels: await db.labPanels.where('date').equals(date).toArray(), notes: await db.notes.where('date').equals(date).toArray(),
      cardio: await db.cardio.where('date').equals(date).toArray(), photos: await db.photos.where('date').equals(date).count()
    };
  }, [date]);
  const items = buildDay(date, today, proto);
  const phase = currentPhase(proto.phases, date);
  const meals = sumMacros(d?.meals ?? []);
  if (dose) return <DoseSheet item={dose} onClose={() => setDose(null)} />;
  const empty = !items.length && d && !d.body.length && !d.workouts.length && !d.meals.length && !d.checkins.length && !d.panels.length && !d.notes.length && !d.cardio.length && !d.photos;
  return (
    <Sheet title={fmtLong(date, true)} onClose={onClose}>
      <div className="stack">
        {phase ? <div className="badge" style={{ alignSelf: 'flex-start' }}>{phase.type} · {phase.name}</div> : null}
        {empty ? <p className="small muted">An diesem Tag ist nichts erfasst.</p> : null}
        {items.length ? (
          <section className="stack tight"><div className="caps">Einnahmen</div>
            <ul className="list">{items.map((it) => (
              <li key={it.key}><button className="li" onClick={() => setDose(it)}><div className="li-main"><div className="li-title">{it.name}</div><div className="li-sub">{SLOT_LABEL[it.slot]}{it.time ? ` · ${it.time}` : ''} · {fmtNum(it.amount, 3)} {it.unit}</div></div><StatusTag s={it.display} /></button></li>
            ))}</ul>
          </section>
        ) : null}
        {d?.body.length ? (
          <section className="stack tight"><div className="caps">Körper</div>
            <ul className="list">{d.body.map((b) => (
              <li key={b.id} className="li li-static"><span className="li-main li-title">{BODY_LABEL[b.type]}</span><span className="li-end num">{b.type === 'weight' ? fmtKg(b.value, s) : MEASURE_TYPES.includes(b.type) ? fmtCm(b.value, s) : b.type === 'bp' ? `${b.value}/${b.value2} mmHg` : b.type === 'bodyfat' ? `${fmtNum(b.value, 1)} %` : b.type === 'rhr' ? `${b.value} bpm` : b.type === 'sleep' ? `${fmtNum(b.value, 1)} h` : fmtNum(b.value, 0)}</span></li>
            ))}</ul>
          </section>
        ) : null}
        {d?.workouts.length || d?.cardio.length ? (
          <section className="stack tight"><div className="caps">Training</div>
            <ul className="list">
              {d.workouts.map((w) => <li key={w.id}><Link className="li" to={`/training/workout/${w.id}`} onClick={onClose}><div className="li-main"><div className="li-title">{w.name}</div><div className="li-sub">{d.sets.filter((x) => x.workoutId === w.id && x.done).length} Sätze · {w.status === 'aktiv' ? 'läuft' : 'abgeschlossen'}</div></div><span className="li-end num">{fmtKg(volume(d.sets.filter((x) => x.workoutId === w.id)), s, 0)}</span></Link></li>)}
              {d.cardio.map((c) => <li key={c.id} className="li li-static"><span className="li-main li-title">{c.kind}</span><span className="li-end num">{c.minutes} min</span></li>)}
            </ul>
          </section>
        ) : null}
        {d?.meals.length ? <section className="stack tight"><div className="caps">Ernährung</div><div className="card small silver num">{fmtNum(meals.kcal, 0)} kcal · E {fmtNum(meals.protein, 0)} g · K {fmtNum(meals.carbs, 0)} g · F {fmtNum(meals.fat, 0)} g · {d.meals.length} Einträge</div></section> : null}
        {d?.checkins.length ? (
          <section className="stack tight"><div className="caps">Befinden</div>
            {d.checkins.map((c) => <div key={c.id} className="card small silver">{SCALES.filter((x) => c[x.key] != null).map((x) => `${x.label}: ${x.words[(c[x.key] as number) - 1]}`).join(' · ') || 'nur Zusatzwerte'}{c.note ? <div className="muted mt1">{c.note}</div> : null}</div>)}
          </section>
        ) : null}
        {d?.panels.length ? (
          <section className="stack tight"><div className="caps">Labor</div>
            <ul className="list">{d.panels.map((p) => <li key={p.id}><Link className="li" to={`/gesundheit/labor/panel/${p.id}`} onClick={onClose}><span className="li-main li-title">{p.status === 'geplant' ? 'Geplanter Bluttest' : 'Befund'}{p.lab ? ` · ${p.lab}` : ''}</span></Link></li>)}</ul>
          </section>
        ) : null}
        {d?.photos ? <Link to="/gesundheit/fotos" className="btn ghost" onClick={onClose}>{d.photos} Foto{d.photos === 1 ? '' : 's'} an diesem Tag</Link> : null}
        {d?.notes.length ? <section className="stack tight"><div className="caps">Notizen</div>{d.notes.map((n) => <div key={n.id} className="card small silver" style={{ whiteSpace: 'pre-wrap' }}>{n.text}</div>)}</section> : null}
      </div>
    </Sheet>
  );
}
