import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { Icon } from '../../ui/Icon';
import { Bar, Empty, StatusTag } from '../../ui/common';
import { useSettings, useToday, useGuard } from '../../lib/hooks';
import { useProtocol } from '../protocol/data';
import { adherence, buildDay, buildRange, groupVersions, type DayItem } from '../../lib/schedule';
import { addDays, diffDays, fmtLong, fmtShort, fmtWdShort, relDays, ISO_WD_SHORT, isoWeekday } from '../../lib/date';
import { fmtNum, fmtSigned } from '../../lib/num';
import { SLOTS, SLOT_LABEL, ROUTE_SHORT, isInjection } from '../../db/types';
import { setStatus, snapshotDose } from '../../db/actions';
import { useToast } from '../../ui/toast';
import { DoseSheet } from '../protocol/DoseSheet';
import { db } from '../../db/db';
import { fmtKg } from '../../lib/display';
import { BodyValueForm, CheckInForm } from '../health/forms';
import { goalFor, sumMacros } from '../../lib/nutrition';
import { nextPlanDay } from '../../lib/training';
import { Sheet } from '../../ui/Sheet';
import { SITE_BY_ID } from '../../data/sites';
import { startWorkout } from '../training/start';

export function Today() {
  const today = useToday();
  const s = useSettings();
  const nav = useNavigate();
  const toast = useToast();
  const data = useProtocol();
  const byEntry = useMemo(() => groupVersions(data.versions), [data.versions]);
  const items = useMemo(() => buildDay(today, today, data, byEntry), [today, data, byEntry]);
  const tomorrow = useMemo(() => buildDay(addDays(today, 1), today, data, byEntry), [today, data, byEntry]);
  const unconfirmed = useMemo(() => {
    const range = buildRange(addDays(today, -14), addDays(today, -1), today, data);
    return [...range.values()].flat().filter((i) => i.display === 'unconfirmed');
  }, [today, data]);
  const ad = adherence(items);
  const [sheet, setSheet] = useState<null | 'weight' | 'checkin' | 'tomorrow' | 'unconfirmed'>(null);
  const [doseItem, setDoseItem] = useState<DayItem | null>(null);

  const extra = useLiveQuery(async () => {
    const [weights, checkin, meals, workouts, plans, panels, dayType] = await Promise.all([
      db.body.where('[type+date]').between(['weight', '0000'], ['weight', '9999']).toArray(),
      db.checkins.where('date').equals(today).first(),
      db.mealItems.where('date').equals(today).toArray(),
      db.workouts.toArray(),
      db.plans.toArray(),
      db.labPanels.where('status').equals('geplant').toArray(),
      db.dayTypes.get(today)
    ]);
    return { weights, checkin, meals, workouts, plans, panels, dayType };
  }, [today]);

  const toggle = useGuard(async (it: DayItem) => {
    const undo = await snapshotDose(it);
    const next = it.status === 'taken' ? 'open' : 'taken';
    await setStatus(it, next);
    toast.show(next === 'taken' ? `${it.name}: genommen${isInjection(it.route) ? ' · Stelle durch Antippen ergänzen' : ''}` : `${it.name}: wieder offen`, { undo });
  })[0];

  const weights = (extra?.weights ?? []).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
  const lastW = weights[weights.length - 1];
  const prevW = weights.filter((w) => w.date < (lastW?.date ?? '')).pop();
  const active = extra?.workouts.find((w) => w.status === 'aktiv');
  const doneToday = extra?.workouts.filter((w) => w.status === 'fertig' && w.date === today) ?? [];
  const next = extra ? nextPlanDay(extra.plans, extra.workouts) : null;
  const dayKind = extra?.dayType?.type ?? (doneToday.length || active ? 'training' : 'ruhe');
  const goal = goalFor(s, dayKind);
  const eaten = sumMacros(extra?.meals ?? []);
  const nextLab = (extra?.panels ?? []).filter((p) => p.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];

  const doseRow = (it: DayItem, compact = false) => (
    <div key={it.key} className={'dose' + (it.display === 'skipped' ? ' dose-skipped' : '')}>
      <button className="dose-check" data-s={it.display} aria-label={`${it.name} ${it.status === 'taken' ? 'als offen markieren' : 'als genommen bestätigen'}`} aria-pressed={it.status === 'taken'}
        onClick={() => (compact ? setDoseItem(it) : void toggle(it))}>
        <span className="box">{it.display === 'taken' ? <Icon name="check" size={18} stroke={3} /> : it.display === 'skipped' ? <Icon name="skip" size={16} stroke={3} /> : null}</span>
      </button>
      <button className="dose-body" onClick={() => setDoseItem(it)}>
        <span className="dose-name">{it.name}</span>
        <span className="dose-meta">
          {compact ? <span>{fmtWdShort(it.date)} · {SLOT_LABEL[it.slot]}</span> : null}
          {it.time ? <span className="num">{it.time}</span> : null}
          {it.route !== 'oral' ? <span>{ROUTE_SHORT[it.route]}</span> : null}
          {it.site ? <span>{SITE_BY_ID.get(it.site)?.label}</span> : null}
          {it.extra ? <span>Einzeldosis</span> : null}
          {it.display !== 'open' ? <StatusTag s={it.display} /> : null}
        </span>
      </button>
      <span className="dose-amt">{fmtNum(it.amount, 3)} {it.unit}</span>
    </div>
  );

  // Mini-Zeitachse: 14 Tage
  const mini = useMemo(() => {
    const from = addDays(today, -13);
    const range = buildRange(from, today, today, data);
    const wByDate = new Map(weights.map((w) => [w.date, w.value]));
    const trainDates = new Set((extra?.workouts ?? []).filter((w) => w.status === 'fertig').map((w) => w.date));
    return [...range.entries()].map(([date, its]) => ({ date, a: adherence(its), w: wByDate.get(date) ?? null, t: trainDates.has(date) }));
  }, [today, data, weights, extra?.workouts]);

  return (
    <Page brand>
      <div className="grid2">
        <div className="span2" style={{ marginBottom: 4 }}>
          <p className="silver" style={{ fontSize: 17, fontWeight: 560 }}>{fmtLong(today)}</p>
        </div>

        {s.modules.protocol ? (
          <section className="section" aria-labelledby="today-plan">
            <div className="section-head">
              <h2 id="today-plan">Heute</h2>
              {ad.total ? <span className="silver num" aria-label={`${ad.taken} von ${ad.total} genommen`}>{ad.taken} von {ad.total}</span> : null}
            </div>
            {unconfirmed.length ? (
              <button className="notice warn li" style={{ minHeight: 0 }} onClick={() => setSheet('unconfirmed')}>
                <Icon name="question" className="warn" />
                <span className="grow" style={{ textAlign: 'left' }}><b>{unconfirmed.length} unbestätigte Einnahme{unconfirmed.length === 1 ? '' : 'n'}</b> in den letzten 14 Tagen. Sie zählen nicht als genommen.</span>
                <Icon name="chevR" size={18} />
              </button>
            ) : null}
            {items.length ? (
              <div className="card pad0">
                {SLOTS.filter((sl) => items.some((i) => i.slot === sl)).map((sl) => (
                  <div key={sl}>
                    <div className="slot-label caps">{SLOT_LABEL[sl]}</div>
                    {items.filter((i) => i.slot === sl).map((it) => doseRow(it))}
                  </div>
                ))}
              </div>
            ) : (
              <Empty text={data.entries.length ? 'Für heute ist nichts geplant.' : 'Noch kein Plan. Lege im Protokoll Supplements oder Medikamente an – sie erscheinen dann hier zum Abhaken.'}
                action={data.entries.length ? null : <Link className="btn primary" to="/protokoll">Zum Protokoll</Link>} />
            )}
            {tomorrow.length ? (
              <button className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setSheet('tomorrow')}>Vorschau auf morgen ({tomorrow.length})</button>
            ) : null}
          </section>
        ) : null}

        <div className="stack">
          {s.modules.training ? (
            <div className="card row between">
              <div className="grow">
                <div className="caps">Training</div>
                {active ? <div className="mid ellipsis">{active.name} läuft</div>
                  : doneToday.length ? <div className="mid ellipsis">{doneToday.map((w) => w.name).join(', ')} <span className="ok small"><Icon name="check" size={16} /> erledigt</span></div>
                  : next ? <div className="mid ellipsis">{next.day.name}</div>
                  : <div className="silver">Kein Plan angelegt</div>}
              </div>
              {active ? <Link className="btn primary" to={`/training/workout/${active.id}`}><Icon name="play" size={18} /> Fortsetzen</Link>
                : next && !doneToday.length ? <button className="btn primary" onClick={async () => { const id = await startWorkout(today, next.plan, next.day); nav(`/training/workout/${id}`); }}><Icon name="play" size={18} /> Start</button>
                : <Link className="btn" to="/training">Training</Link>}
            </div>
          ) : null}

          {s.modules.nutrition ? (
            <Link to="/ernaehrung" className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div className="row between"><span className="caps">Ernährung · {dayKind === 'training' ? 'Trainingstag' : 'Ruhetag'}</span><Icon name="chevR" size={18} className="muted" /></div>
              <div className="row between mt1">
                <span className="mid num">{fmtNum(eaten.kcal, 0)}{goal ? <span className="muted"> / {fmtNum(goal.kcal, 0)}</span> : null} <span className="small muted">kcal</span></span>
                <span className="small muted num">E {fmtNum(eaten.protein, 0)} g · K {fmtNum(eaten.carbs, 0)} g · F {fmtNum(eaten.fat, 0)} g</span>
              </div>
              {goal ? <div className="mt1"><Bar value={eaten.kcal} max={goal.kcal} label="Kalorien heute" /></div> : <p className="small muted mt1">Ziele festlegen unter Ernährung → Ziele.</p>}
            </Link>
          ) : null}

          {s.modules.health ? (
            <div className="card row between">
              <div className="grow">
                <div className="caps">Gewicht</div>
                {lastW ? (
                  <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
                    <span className="mid num">{fmtKg(lastW.value, s)}</span>
                    {prevW ? <span className="small silver num">{fmtSigned((lastW.value - prevW.value) * (s.units.weight === 'lb' ? 2.20462 : 1))}</span> : null}
                    <span className="xs muted">{relDays(lastW.date, today)}</span>
                  </div>
                ) : <div className="silver">Noch kein Gewicht</div>}
              </div>
              <button className="icon-btn bordered" aria-label="Gewicht eintragen" onClick={() => setSheet('weight')}><Icon name="plus" /></button>
            </div>
          ) : null}

          {s.modules.health ? (
            <div className="card row between">
              <div className="grow">
                <div className="caps">Check-in</div>
                <div className="silver">{extra?.checkin ? 'Heute erfasst' : 'Wie geht es dir heute?'}</div>
              </div>
              <button className="btn" onClick={() => setSheet('checkin')}>{extra?.checkin ? 'Bearbeiten' : 'Check-in'}</button>
            </div>
          ) : null}

          {s.modules.health && s.modules.lab && nextLab ? (
            <Link to={`/gesundheit/labor/panel/${nextLab.id}`} className="card row between" style={{ textDecoration: 'none', color: 'inherit' }}>
              <div><div className="caps">Nächster Bluttest</div><div className="silver">{fmtWdShort(nextLab.date)}{nextLab.time ? `, ${nextLab.time} Uhr` : ''} · {relDays(nextLab.date, today)}</div></div>
              <Icon name="chevR" size={18} className="muted" />
            </Link>
          ) : null}
        </div>

        {s.modules.timeline ? (
          <section className="section span2" aria-labelledby="mini-tl">
            <div className="section-head"><h2 id="mini-tl">Letzte 14 Tage</h2><Link to="/zeitachse" className="btn ghost sm">Zeitachse <Icon name="chevR" size={16} /></Link></div>
            <div className="card">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(14, minmax(0,1fr))', gap: 3 }}>
                {mini.map((d) => {
                  const st = d.a.total === 0 ? null : d.a.unconfirmed ? 'unconfirmed' : d.a.taken === d.a.total ? 'taken' : d.a.taken + d.a.skipped === d.a.total ? 'skipped' : 'open';
                  return (
                    <div key={d.date} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }} title={fmtShort(d.date)}>
                      <span className="xs muted">{ISO_WD_SHORT[isoWeekday(d.date) - 1]!.slice(0, 1)}</span>
                      <span aria-label={`${fmtShort(d.date)}: ${st === null ? 'nichts geplant' : `${d.a.taken} von ${d.a.total} genommen${d.a.unconfirmed ? `, ${d.a.unconfirmed} unbestätigt` : ''}`}`}
                        style={{ width: 18, height: 18, borderRadius: 5, display: 'grid', placeItems: 'center', border: '1.5px solid ' + (st === 'taken' ? '#2FD08A' : st === 'unconfirmed' || st === 'skipped' ? '#F5B544' : '#3A4352'), background: st === 'taken' ? '#2FD08A' : 'transparent', borderStyle: st === 'unconfirmed' ? 'dashed' : 'solid', color: '#000' }}>
                        {st === 'taken' ? <Icon name="check" size={12} stroke={3} /> : st === 'unconfirmed' ? <span style={{ color: '#F5B544', fontSize: 11, fontWeight: 700 }}>?</span> : null}
                      </span>
                      <span style={{ width: 6, height: 6, borderRadius: 3, background: d.t ? '#5CA8FF' : 'transparent' }} aria-label={d.t ? 'Training' : undefined} />
                    </div>
                  );
                })}
              </div>
              <div className="chart-legend mt1"><span><Icon name="check" size={12} className="ok" /> alle genommen</span><span><span className="warn">?</span> unbestätigt</span><span><i style={{ background: '#5CA8FF', width: 6, height: 6, borderRadius: 3 }} />Training</span></div>
            </div>
          </section>
        ) : null}
      </div>

      {doseItem ? <DoseSheet item={doseItem} onClose={() => setDoseItem(null)} /> : null}
      {sheet === 'weight' ? <BodyValueForm type="weight" onClose={() => setSheet(null)} /> : null}
      {sheet === 'checkin' ? <CheckInForm existing={extra?.checkin} onClose={() => setSheet(null)} /> : null}
      {sheet === 'tomorrow' ? (
        <Sheet title={`Morgen · ${fmtWdShort(addDays(today, 1))}`} onClose={() => setSheet(null)}>
          <ul className="list">
            {tomorrow.map((it) => (
              <li key={it.key} className="li li-static">
                <div className="li-main"><div className="li-title">{it.name}</div><div className="li-sub">{SLOT_LABEL[it.slot]} · {ROUTE_SHORT[it.route]}</div></div>
                <div className="li-end num">{fmtNum(it.amount, 3)} {it.unit}</div>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}
      {sheet === 'unconfirmed' ? (
        <Sheet title="Unbestätigte Einnahmen" onClose={() => setSheet(null)}>
          <p className="small muted" style={{ marginBottom: 12 }}>Antippen, um nachzutragen: genommen oder ausgelassen. Unbestätigte Einnahmen zählen nie als genommen.</p>
          <div className="card pad0">
            {[...unconfirmed].sort((a, b) => b.date.localeCompare(a.date)).map((it) => doseRow(it, true))}
          </div>
          <p className="xs muted mt2">Ältere unbestätigte Einnahmen findest du im Kalender oder beim Eintrag. Ältester Tag hier: vor {diffDays(addDays(today, -14), today)} Tagen.</p>
        </Sheet>
      ) : null}
    </Page>
  );
}
