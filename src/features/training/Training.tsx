import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { LinkRow, PageTitle, SectionHead } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { useGuard, useSettings, useToday } from '../../lib/hooks';
import { addDays, fmtShort, fmtWdShort, startOfWeek } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { PPL_TEMPLATE, nextPlanDay, setsPerMuscle, volume } from '../../lib/training';
import { useExercises } from './data';
import { startWorkout } from './start';
import { Sheet } from '../../ui/Sheet';
import { DateField, NumField, SelectField } from '../../ui/fields';
import { CARDIO_KINDS } from '../../data/exercises';
import { uid } from '../../lib/id';
import { useToast } from '../../ui/toast';
import type { Cardio, Plan } from '../../db/types';
import { fmtKg } from '../../lib/display';
import { BarChart } from '../../ui/charts';
import { HealthWorkoutsSection } from '../connect/HealthCards';

export default function Training() {
  const today = useToday();
  const s = useSettings();
  const nav = useNavigate();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const { byId } = useExercises();
  const d = useLiveQuery(async () => ({
    plans: await db.plans.toArray(), workouts: await db.workouts.orderBy('date').reverse().toArray(),
    sets: await db.sets.toArray(), cardio: await db.cardio.orderBy('date').reverse().toArray()
  }), []);
  const [startOpen, setStartOpen] = useState(false);
  const [weekOpen, setWeekOpen] = useState(false);
  const [allHistory, setAllHistory] = useState(false);
  const [cardio, setCardio] = useState<Cardio | 'new' | null>(null);
  useEffect(() => { if (sp.get('start') === '1') { setStartOpen(true); setSp({}, { replace: true }); } }, [sp, setSp]);

  const plans = d?.plans ?? [];
  const workouts = d?.workouts ?? [];
  const active = workouts.find((w) => w.status === 'aktiv');
  const next = nextPlanDay(plans, workouts);
  const ws = startOfWeek(today);
  const weekWorkouts = workouts.filter((w) => w.status === 'fertig' && w.date >= ws && w.date <= addDays(ws, 6));
  const weekIds = new Set(weekWorkouts.map((w) => w.id));
  const weekSets = (d?.sets ?? []).filter((x) => weekIds.has(x.workoutId));
  const perMuscle = [...setsPerMuscle(weekSets, byId).entries()].sort((a, b) => b[1] - a[1]);

  const weeklyVolume = useMemo(() => {
    const out: { x: string; y: number; label: string }[] = [];
    for (let i = 7; i >= 0; i--) {
      const from = addDays(ws, -7 * i);
      const ids = new Set(workouts.filter((w) => w.status === 'fertig' && w.date >= from && w.date <= addDays(from, 6)).map((w) => w.id));
      const v = volume((d?.sets ?? []).filter((x) => ids.has(x.workoutId)));
      out.push({ x: from, y: v, label: `Woche ab ${fmtShort(from)}: ${fmtNum(v, 0)} kg` });
    }
    return out;
  }, [workouts, d?.sets, ws]);

  const [go] = useGuard(async (plan?: Plan, dayId?: string) => {
    const day = plan?.days.find((x) => x.id === dayId) ?? null;
    const id = await startWorkout(today, plan ?? null, day);
    setStartOpen(false);
    nav(`/training/workout/${id}`);
  });
  const [createTemplate] = useGuard(async () => {
    const plan: Plan = { id: uid(), name: PPL_TEMPLATE.name, createdAt: Date.now(), days: PPL_TEMPLATE.days.map((dd) => ({ id: uid(), name: dd.name, exercises: dd.ex.map((e) => ({ exerciseId: e, sets: 3, repsMin: 6, repsMax: 12, restSec: s.restDefaultSec })) })) };
    await db.plans.put(plan);
    toast.show('Vorlage angelegt – alles editierbar');
    nav(`/training/plan/${plan.id}`);
  });

  return (
    <Page title="Training">
      <div className="stack loose">
        <PageTitle large>Training</PageTitle>

        {/* Hauptkarte: genau eine Hauptaktion (fortsetzen, nächsten Plantag starten oder auswählen) */}
        {active ? (
          <article className="hero card side-hero">
            <div className="hero-top"><span className="caps">Läuft · seit {new Date(active.startedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr</span></div>
            <div className="hero-name hero-gap">{active.name}</div>
            <div className="hero-actions one">
              <Link className="btn primary hero-cta" to={`/training/workout/${active.id}`}><Icon name="play" size={18} /> Fortsetzen</Link>
            </div>
          </article>
        ) : next ? (
          <article className="hero card side-hero">
            <div className="hero-top"><span className="caps">Als Nächstes</span><span className="hero-time num">{next.day.exercises.length} Übungen</span></div>
            <div className="hero-name hero-gap">{next.day.name}<span className="muted"> · {next.plan.name}</span></div>
            <div className="hero-actions">
              <button className="btn primary hero-cta" aria-label={`Starten: ${next.day.name}`} onClick={() => void go(next.plan, next.day.id)}><Icon name="play" size={18} /> Starten</button>
              <button className="btn" aria-label="Anderes Training starten" onClick={() => setStartOpen(true)}>Andere</button>
            </div>
          </article>
        ) : (
          <article className="hero card side-hero">
            <div className="hero-top"><span className="caps">{plans.length ? 'Kein Plantag offen' : 'Ohne Plan'}</span></div>
            <div className="hero-name hero-gap">Freies Training</div>
            <div className="hero-actions one">
              <button className="btn primary hero-cta" onClick={() => setStartOpen(true)}><Icon name="play" size={18} /> Training starten</button>
            </div>
          </article>
        )}

        <button className="card week-card" onClick={() => setWeekOpen(true)}>
          <span className="row between"><span className="caps">Diese Woche</span><Icon name="chevR" size={18} className="muted" /></span>
          <span className="stat-row">
            <span><span className="label">Trainings</span><span className="stat-v num">{weekWorkouts.length}</span></span>
            <span><span className="label">Volumen</span><span className="stat-v num">{fmtKg(volume(weekSets), s, 0)}</span></span>
            <span><span className="label">Sätze</span><span className="stat-v num">{weekSets.filter((x) => x.done && x.type !== 'aufwaermen').length}</span></span>
          </span>
        </button>

        <section className="section">
          <SectionHead title="Pläne" action={<Link className="btn ghost sm" to="/training/plan/neu"><Icon name="plus" size={18} /> Plan</Link>} />
          {plans.length ? (
            <ul className="list">{plans.map((p) => <li key={p.id}><LinkRow to={`/training/plan/${p.id}`} title={p.name} end={<span className="small muted num">{p.days.length} {p.days.length === 1 ? 'Tag' : 'Tage'}</span>} /></li>)}</ul>
          ) : (
            <div className="card inline-empty">
              <span className="muted">Noch kein Plan</span>
              <span className="btn-row"><button className="btn sm" onClick={() => void createTemplate()}>PPL-Vorlage</button><Link className="btn sm" to="/training/plan/neu">Eigener Plan</Link></span>
            </div>
          )}
        </section>

        <section className="section">
          <SectionHead title="Verlauf" />
          {workouts.filter((w) => w.status === 'fertig').length ? (
            <>
              <ul className="list">
                {workouts.filter((w) => w.status === 'fertig').slice(0, allHistory ? 20 : 5).map((w) => {
                  const st = (d?.sets ?? []).filter((x) => x.workoutId === w.id);
                  return <li key={w.id}><LinkRow to={`/training/workout/${w.id}`} title={<>{w.name}<span className="muted"> · {fmtWdShort(w.date)}</span></>} end={<span className="num small">{fmtKg(volume(st), s, 0)}</span>} /></li>;
                })}
              </ul>
              {!allHistory && workouts.filter((w) => w.status === 'fertig').length > 5 ? (
                <button className="card more-row" onClick={() => setAllHistory(true)}><span>Mehr anzeigen</span><Icon name="chevR" size={18} /></button>
              ) : null}
            </>
          ) : <p className="small muted">Noch keine abgeschlossenen Trainings.</p>}
        </section>

        <section className="section">
          <SectionHead title="Cardio" action={<button className="btn ghost sm" onClick={() => setCardio('new')}><Icon name="plus" size={18} /> Cardio</button>} />
          {d?.cardio.length ? (
            <ul className="list">
              {d.cardio.slice(0, 10).map((c) => (
                <li key={c.id}><button className="li" onClick={() => setCardio(c)}><Icon name="run" className="silver" /><div className="li-main"><div className="li-title">{c.kind}<span className="muted"> · {fmtWdShort(c.date)}</span></div></div><div className="li-end num">{c.minutes} min</div></button></li>
              ))}
            </ul>
          ) : <p className="small muted">Noch kein Cardio.</p>}
        </section>

        <HealthWorkoutsSection />

        <ul className="list">
          <li><LinkRow to="/training/uebungen" icon="trophy" title="Übungen und Rekorde" /></li>
          <li><LinkRow to="/rechner?tab=scheiben" icon="calc" title="Scheibenrechner" /></li>
        </ul>
      </div>

      {weekOpen ? (
        <Sheet title="Diese Woche" onClose={() => setWeekOpen(false)}>
          <div className="stack">
            {perMuscle.length ? (
              <div className="card stack tight">
                <div className="row between"><span className="caps">Sätze pro Muskel</span><span className="xs subtle">Nebenmuskeln zählen ½</span></div>
                {perMuscle.map(([m, n]) => (
                  <div key={m} className="row" style={{ gap: 12 }}>
                    <span style={{ width: 96, flex: 'none' }} className="small">{m}</span>
                    <div className="bar grow"><i style={{ width: `${Math.min(100, (n / Math.max(...perMuscle.map((x) => x[1]))) * 100)}%` }} /></div>
                    <span className="num small" style={{ width: 36, textAlign: 'right' }}>{fmtNum(n, 1)}</span>
                  </div>
                ))}
              </div>
            ) : <p className="small muted">In dieser Woche noch keine Sätze.</p>}
            {workouts.some((w) => w.status === 'fertig') ? (
              <div className="card">
                <div className="caps">Volumen je Woche</div>
                <BarChart ariaLabel="Trainingsvolumen der letzten 8 Wochen" bars={weeklyVolume} fmtY={(n) => fmtNum(n / 1000, 0) + ' t'} fmtX={(x) => fmtShort(x)} />
              </div>
            ) : null}
          </div>
        </Sheet>
      ) : null}


      {startOpen ? (
        <Sheet title="Training starten" onClose={() => setStartOpen(false)}>
          <div className="stack">
            {plans.map((p) => (
              <div key={p.id} className="stack tight">
                <div className="caps">{p.name}</div>
                <ul className="list">
                  {p.days.map((day) => <li key={day.id}><button className="li" onClick={() => void go(p, day.id)}><div className="li-main"><div className="li-title">{day.name}</div><div className="li-sub">{day.exercises.length} Übungen</div></div><Icon name="play" size={18} className="accent" /></button></li>)}
                </ul>
              </div>
            ))}
            <button className="btn" onClick={() => void go()}><Icon name="plus" /> Freies Training ohne Plan</button>
          </div>
        </Sheet>
      ) : null}
      {cardio ? <CardioForm existing={cardio === 'new' ? undefined : cardio} onClose={() => setCardio(null)} /> : null}
    </Page>
  );
}

function CardioForm({ existing, onClose }: { existing?: Cardio; onClose: () => void }) {
  const today = useToday();
  const toast = useToast();
  const [c, setC] = useState({ id: existing?.id ?? uid(), date: existing?.date ?? today, kind: existing?.kind ?? 'Laufen', minutes: existing?.minutes ?? (null as number | null), distanceKm: existing?.distanceKm ?? null, kcal: existing?.kcal ?? null, avgHr: existing?.avgHr ?? null });
  const [err, setErr] = useState<string | null>(null);
  const [save, busy] = useGuard(async () => {
    if (!c.minutes || c.minutes <= 0 || c.minutes > 1440) { setErr('Bitte die Dauer in Minuten eingeben.'); return; }
    await db.cardio.put({ ...c, minutes: c.minutes, createdAt: existing?.createdAt ?? Date.now() });
    toast.show('Cardio gespeichert');
    onClose();
  });
  return (
    <Sheet title={existing ? 'Cardio bearbeiten' : 'Cardio'} onClose={onClose} footer={<>
      {existing ? <button className="btn danger" onClick={async () => { await db.cardio.delete(existing.id); toast.show('Cardio gelöscht', { undo: async () => { await db.cardio.put(existing); } }); onClose(); }}><Icon name="trash" /> Löschen</button> : <button className="btn" onClick={onClose}>Abbrechen</button>}
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack">
        <SelectField label="Art" value={c.kind} onChange={(kind) => setC({ ...c, kind })} options={CARDIO_KINDS.map((k) => ({ value: k, label: k }))} />
        <div className="form-row">
          <DateField label="Datum" value={c.date} onChange={(date) => setC({ ...c, date })} max={today} />
          <NumField label="Dauer" unit="min" value={c.minutes} onChange={(minutes) => setC({ ...c, minutes })} integer decimals={0} error={err} />
        </div>
        <div className="form-row three">
          <NumField label="Strecke" unit="km" value={c.distanceKm} onChange={(distanceKm) => setC({ ...c, distanceKm })} decimals={2} />
          <NumField label="Ø Puls" unit="bpm" value={c.avgHr} onChange={(avgHr) => setC({ ...c, avgHr })} integer decimals={0} />
          <NumField label="kcal" value={c.kcal} onChange={(kcal) => setC({ ...c, kcal })} integer decimals={0} />
        </div>
      </div>
    </Sheet>
  );
}
