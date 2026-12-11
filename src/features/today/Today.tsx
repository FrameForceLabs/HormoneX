import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { Icon, type IconName } from '../../ui/Icon';
import { Empty, Skeleton, StatusTag } from '../../ui/common';
import { useSettings, useToday, useGuard } from '../../lib/hooks';
import { useProtocol } from '../protocol/data';
import { adherence, buildDay, buildRange, groupVersions, type DayItem } from '../../lib/schedule';
import { addDays, diffDays, fmtLong, fmtShort, fmtWdShort, relDays, ISO_WD_SHORT, isoWeekday } from '../../lib/date';
import { fmtNum, fmtSigned } from '../../lib/num';
import { SLOTS, SLOT_LABEL, ROUTE_SHORT, isInjection, type Route } from '../../db/types';
import { setStatus, snapshotDose } from '../../db/actions';
import { useToast } from '../../ui/toast';
import { DoseSheet } from '../protocol/DoseSheet';
import { db } from '../../db/db';
import { fmtKg } from '../../lib/display';
import { BodyValueForm, CheckInForm } from '../health/forms';
import { ExtraDoseForm } from '../protocol/forms';
import { goalFor, sumMacros } from '../../lib/nutrition';
import { nextPlanDay } from '../../lib/training';
import { Sheet } from '../../ui/Sheet';
import { SITE_BY_ID } from '../../data/sites';
import { startWorkout } from '../training/start';
import { docVolume, lastSiteFor, nextDue } from '../../lib/protocolView';
import { entryHue } from '../../ui/tokens';
import { Burst, Ring, Syringe } from '../../ui/viz';
import { SwipeRow, useChangeTick } from '../../ui/gestures';

/** Symbol je Anwendungsweg */
export const ROUTE_ICON: Record<Route, IconName> = { im: 'syringe', sc: 'syringe', oral: 'capsule', transdermal: 'drop', nasal: 'drop', sonstige: 'vial' };

type SheetKind = null | 'weight' | 'checkin' | 'tomorrow' | 'unconfirmed' | 'extra' | 'bp';

export function Today() {
  const today = useToday();
  const s = useSettings();
  const nav = useNavigate();
  const toast = useToast();
  const data = useProtocol();
  const byEntry = useMemo(() => groupVersions(data.versions), [data.versions]);
  const versionsById = useMemo(() => new Map(data.versions.map((v) => [v.id, v])), [data.versions]);
  const items = useMemo(() => buildDay(today, today, data, byEntry), [today, data, byEntry]);
  const tomorrow = useMemo(() => buildDay(addDays(today, 1), today, data, byEntry), [today, data, byEntry]);
  const unconfirmed = useMemo(() => {
    const range = buildRange(addDays(today, -14), addDays(today, -1), today, data);
    return [...range.values()].flat().filter((i) => i.display === 'unconfirmed');
  }, [today, data]);
  const ad = adherence(items);
  // Zähler hüpft kurz, wenn sich die Zahl der genommenen ändert
  const pillTick = useChangeTick(ad.taken);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [doseItem, setDoseItem] = useState<DayItem | null>(null);

  const extra = useLiveQuery(async () => {
    const [weights, checkin, meals, workouts, plans, panels, dayType, steps] = await Promise.all([
      db.body.where('[type+date]').between(['weight', '0000'], ['weight', '9999']).toArray(),
      db.checkins.where('date').equals(today).first(),
      db.mealItems.where('date').equals(today).toArray(),
      db.workouts.toArray(),
      db.plans.toArray(),
      db.labPanels.where('status').equals('geplant').toArray(),
      db.dayTypes.get(today),
      db.body.where('[type+date]').between(['steps', addDays(today, -1)], ['steps', today], true, true).toArray()
    ]);
    return { weights, checkin, meals, workouts, plans, panels, dayType, steps };
  }, [today]);

  // gerade bestätigte Zeile: der Haken bekommt einen kurzen Leuchtring
  const [justTaken, setJustTaken] = useState<string | null>(null);
  const toggle = useGuard(async (it: DayItem) => {
    const undo = await snapshotDose(it);
    const next = it.status === 'taken' ? 'open' : 'taken';
    await setStatus(it, next);
    setJustTaken(next === 'taken' ? it.key : null);
    toast.show(next === 'taken' ? `${it.name}: genommen${isInjection(it.route) ? ' · Stelle durch Antippen ergänzen' : ''}` : `${it.name}: wieder offen`, { undo });
  })[0];
  // Nach links wischen: ausgelassen (oder zurück auf offen) – mit Rückgängig
  const skip = useGuard(async (it: DayItem) => {
    const undo = await snapshotDose(it);
    const next = it.status === 'skipped' ? 'open' : 'skipped';
    await setStatus(it, next);
    toast.show(next === 'skipped' ? `${it.name}: ausgelassen` : `${it.name}: wieder offen`, { undo });
  })[0];
  // Einmaliger Hinweis, dass Zeilen wischbar sind
  const [peek] = useState(() => { try { return !localStorage.getItem('hx-swipe-hint'); } catch { return false; } });
  useEffect(() => {
    if (!peek || !items.length) return;
    const t = window.setTimeout(() => { try { localStorage.setItem('hx-swipe-hint', '1'); } catch { /* egal */ } }, 2000);
    return () => window.clearTimeout(t);
  }, [peek, items.length]);

  // Kurzer Partikel-Ausbruch nur im Moment, in dem der letzte offene Punkt bestätigt wird
  const prevOpen = useRef<number | null>(null);
  const [burst, setBurst] = useState(0);
  useEffect(() => {
    if (!data.loaded) return;
    if (prevOpen.current !== null && prevOpen.current > 0 && ad.open === 0 && ad.total > 0) setBurst((b) => b + 1);
    prevOpen.current = ad.open;
  }, [ad.open, ad.total, data.loaded]);

  const weights = (extra?.weights ?? []).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''));
  const lastW = weights[weights.length - 1];
  const active = extra?.workouts.find((w) => w.status === 'aktiv');
  const doneToday = extra?.workouts.filter((w) => w.status === 'fertig' && w.date === today) ?? [];
  const nextTraining = extra ? nextPlanDay(extra.plans, extra.workouts) : null;
  const dayKind = extra?.dayType?.type ?? (doneToday.length || active ? 'training' : 'ruhe');
  const goal = goalFor(s, dayKind);
  const eaten = sumMacros(extra?.meals ?? []);
  const nextLab = (extra?.panels ?? []).filter((p) => p.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const lastSteps = (extra?.steps ?? []).sort((a, b) => a.date.localeCompare(b.date)).pop();

  const next = items.find((i) => i.status === 'open');
  // nichts heute geplant: nächster Plantag über alle Einträge (nur Anzeige)
  const upcoming = useMemo(() => {
    if (items.length || !data.entries.length) return null;
    let best: DayItem | null = null;
    for (const e of data.entries) {
      const n = nextDue(e, byEntry.get(e.id) ?? [], data.doses, today, 60);
      if (n && (!best || n.date < best.date)) best = n;
    }
    return best;
  }, [items.length, data.entries, data.doses, byEntry, today]);

  const doseRow = (it: DayItem, compact = false, idx = 0, hint = false) => (
    <SwipeRow key={it.key} style={{ '--k': idx } as CSSProperties} peek={hint}
      right={it.status === 'taken' ? { label: 'Offen', icon: 'undo', tone: 'neutral', run: () => void toggle(it) } : { label: 'Genommen', icon: 'check', tone: 'ok', run: () => void toggle(it) }}
      left={it.status === 'skipped' ? { label: 'Offen', icon: 'undo', tone: 'neutral', run: () => void skip(it) } : { label: 'Ausgelassen', icon: 'skip', tone: 'warn', run: () => void skip(it) }}>
    <div className={'dose' + (it.display === 'skipped' ? ' dose-skipped' : '') + (justTaken === it.key && it.display === 'taken' ? ' just' : '')}>
      <button className="dose-check" data-s={it.display} aria-label={`${it.name} ${it.status === 'taken' ? 'als offen markieren' : 'als genommen bestätigen'}`} aria-pressed={it.status === 'taken'}
        onClick={() => (compact ? setDoseItem(it) : void toggle(it))}>
        <span className="box">{it.display === 'taken' ? <Icon name="check" size={16} stroke={3} /> : it.display === 'skipped' ? <Icon name="skip" size={14} stroke={3} /> : null}</span>
      </button>
      <button className="dose-body" onClick={() => setDoseItem(it)}>
        <span className="dose-name">{it.name}</span>
        {/* Offene Einnahmen: nur Name und Menge. Eine zweite Zeile gibt es nur für den Status (Symbol plus Wort) und Einzeldosen; Weg und Stelle stehen in den Details. */}
        {compact || it.extra || it.display !== 'open' ? (
          <span className="dose-meta">
            {compact ? <span>{fmtWdShort(it.date)} · {SLOT_LABEL[it.slot]}</span> : null}
            {it.display !== 'open' ? <StatusTag s={it.display} /> : null}
            {it.time ? <span className="num">{it.time}</span> : null}
            {it.extra ? <span>Einzeldosis</span> : null}
          </span>
        ) : null}
      </button>
      <span className="dose-amt">{fmtNum(it.amount, 3)} <span className="unit">{it.unit}</span></span>
    </div>
    </SwipeRow>
  );

  // Mini-Zeitachse: 14 Tage
  const mini = useMemo(() => {
    const from = addDays(today, -13);
    const range = buildRange(from, today, today, data);
    const trainDates = new Set((extra?.workouts ?? []).filter((w) => w.status === 'fertig').map((w) => w.date));
    return [...range.entries()].map(([date, its]) => ({ date, a: adherence(its), t: trainDates.has(date) }));
  }, [today, data, extra?.workouts]);

  const heroVol = next ? docVolume(next, versionsById) : null;
  const heroSite = next && isInjection(next.route) ? lastSiteFor(next.entryId, data.doses) : null;
  const allDone = ad.total > 0 && ad.open === 0;

  return (
    <Page caption={fmtLong(today)} title="Heute">
      <div className="today">
        <header className="today-head">
          <div className="row between">
            <h1>Heute</h1>
            {s.modules.protocol && ad.total ? (
              <span key={pillTick} className={'count-pill' + (allDone ? ' done' : '') + (pillTick ? ' bump' : '')} aria-label={`${ad.taken} von ${ad.total} genommen`}>{ad.taken} von {ad.total}</span>
            ) : null}
          </div>
        </header>

        <div className="grid2 today-grid">
          {s.modules.protocol ? (
            <section className="section" aria-labelledby="today-plan">
              <h2 id="today-plan" className="sr-only">Einnahmen heute</h2>
              {!data.loaded ? <Skeleton card={1} lines={2} /> : next ? (
                <article className="hero card" style={{ '--hue': entryHue(next.entryId) } as CSSProperties} aria-label={`Als Nächstes: ${next.name}`}>
                  <div className="hero-top">
                    <span className="caps">Als Nächstes · {SLOT_LABEL[next.slot]}</span>
                    <span className="hero-time num">{next.time ?? s.slotTimes[next.slot]}</span>
                  </div>
                  <div className="hero-main">
                    <div className="hero-info">
                      <div className="hero-title">
                        <div className="hero-name">{next.name}{next.abbr ? <span className="muted"> · {next.abbr}</span> : null}</div>
                      </div>
                      <div className="hero-dose num">{fmtNum(next.amount, 3)}<span className="unit"> {next.unit}</span></div>
                      <p className="hero-route">{ROUTE_SHORT[next.route]}{heroVol !== null && next.unit !== 'ml' ? <span className="hero-vol num"> · in {fmtNum(heroVol, 3)} ml dokumentiert</span> : null}</p>
                      {heroSite ? <p className="hero-meta">zuletzt: {SITE_BY_ID.get(heroSite.site)?.label ?? 'Stelle'} · {relDays(heroSite.date, today)}</p> : null}
                    </div>
                    {isInjection(next.route) && heroVol !== null ? <Syringe ml={heroVol} scale className="hero-syr" color={entryHue(next.entryId)} /> : null}
                  </div>
                  <div className="hero-actions">
                    <button className="btn primary hero-cta" aria-label={`Bestätigen: ${next.name} genommen`} onClick={() => void toggle(next)}><Icon name="check" size={20} stroke={2.4} /> Bestätigen</button>
                    <button className="btn" onClick={() => setDoseItem(next)}>Details</button>
                  </div>
                </article>
              ) : allDone ? (
                <article className="hero card hero-done">
                  <div className="done-ring">
                    <Ring value={1} size={72} stroke={6} color="#34D399"><Icon name="check" size={30} stroke={2.6} className="ok" /></Ring>
                    {burst ? <Burst key={burst} /> : null}
                  </div>
                  <div className="grow">
                    <div className="hero-name">Alles erledigt</div>
                    <p className="small muted">{ad.taken} genommen{ad.skipped ? ` · ${ad.skipped} ausgelassen` : ''}. Jede Einnahme ist bestätigt.</p>
                    {tomorrow.length ? <button className="btn ghost sm self-start" style={{ marginLeft: -10 }} onClick={() => setSheet('tomorrow')}>Morgen: {tomorrow.length} {tomorrow.length === 1 ? 'Einnahme' : 'Einnahmen'} <Icon name="chevR" size={16} /></button> : null}
                  </div>
                </article>
              ) : data.entries.length ? (
                <article className="hero card hero-quiet">
                  <div className="grow">
                    <div className="hero-name">Für heute ist nichts geplant.</div>
                    <p className="small muted">{upcoming ? <>Nächste Einnahme: {fmtWdShort(upcoming.date)} · {upcoming.name}</> : 'Keine weiteren Einnahmen im Plan.'}</p>
                  </div>
                </article>
              ) : (
                <Empty art="syringe" title="Noch kein Plan" text="Lege im Protokoll Supplements oder Medikamente an – sie erscheinen dann hier zum Abhaken."
                  action={<Link className="btn primary" to="/protokoll">Zum Protokoll</Link>} />
              )}

              {unconfirmed.length ? (
                <button className="notice warn" onClick={() => setSheet('unconfirmed')}>
                  <Icon name="alert" className="warn" />
                  <span className="grow"><b>{unconfirmed.length} unbestätigte Einnahme{unconfirmed.length === 1 ? '' : 'n'}</b> in den letzten 14 Tagen. {unconfirmed.length === 1 ? 'Sie zählt' : 'Sie zählen'} nicht als genommen.</span>
                </button>
              ) : null}

              {items.length ? (
                <div className="card pad0 dose-card">
                  {SLOTS.filter((sl) => items.some((i) => i.slot === sl)).map((sl) => (
                    <div key={sl}>
                      <div className="slot-label caps">{SLOT_LABEL[sl]}<span className="num subtle">{s.slotTimes[sl]}</span></div>
                      {items.filter((i) => i.slot === sl).map((it, i) => doseRow(it, false, i, peek && it.key === items[0]?.key))}
                    </div>
                  ))}
                </div>
              ) : null}
              {tomorrow.length && !allDone ? (
                <button className="card more-row" onClick={() => setSheet('tomorrow')}><span>Vorschau auf morgen ({tomorrow.length})</span><Icon name="chevR" size={18} /></button>
              ) : null}
            </section>
          ) : null}

          {s.modules.health || s.modules.nutrition || s.modules.training ? (
            <section className="section" aria-labelledby="today-ov">
              <h2 id="today-ov">Überblick</h2>
              <ul className="list ov-list">
                {s.modules.health ? (
                  <li>
                    <Link to="/gesundheit/koerper?typ=weight" className="ov-row">
                      <span className="ov-ic" aria-hidden="true"><Icon name="scale" size={18} /></span>
                      <span className="ov-main"><span className="ov-title">Gewicht</span></span>
                      {lastW ? <span className="ov-val num">{fmtKg(lastW.value, s)}</span> : null}
                    </Link>
                    <button className="icon-btn bordered ov-act" aria-label="Gewicht eintragen" onClick={() => setSheet('weight')}><Icon name="plus" size={20} /></button>
                  </li>
                ) : null}

                {s.modules.nutrition ? (
                  <li>
                    <Link to="/ernaehrung" className="ov-row" aria-label={`Ernährung: ${fmtNum(eaten.kcal, 0)}${goal ? ` von ${fmtNum(goal.kcal, 0)}` : ''} kcal`}>
                      <span className="ov-ic" aria-hidden="true"><Icon name="nutrition" size={18} /></span>
                      <span className="ov-main"><span className="ov-title">Ernährung</span></span>
                      <span className="ov-val num">{fmtNum(eaten.kcal, 0)} <span className="unit">kcal</span></span>
                      {goal ? <Ring value={eaten.kcal / goal.kcal} size={28} stroke={4} color={eaten.kcal > goal.kcal ? '#FBBF24' : undefined} /> : null}
                      <Icon name="chevR" size={18} className="ov-chev" />
                    </Link>
                  </li>
                ) : null}

                {s.modules.training ? (
                  <li>
                    <Link to="/training" className="ov-row">
                      <span className="ov-ic" aria-hidden="true"><Icon name="training" size={18} /></span>
                      <span className="ov-main"><span className="ov-title">Training</span></span>
                      {!active && !doneToday.length && nextTraining ? <span className="ov-note ellipsis">{nextTraining.day.name}</span> : null}
                      {doneToday.length && !active ? <span className="status taken"><Icon name="check" size={14} stroke={2.4} />erledigt</span> : null}
                      {!active && (doneToday.length || !nextTraining) ? <Icon name="chevR" size={18} className="ov-chev" /> : null}
                    </Link>
                    {active ? <Link className="btn tinted sm ov-act" to={`/training/workout/${active.id}`}><Icon name="play" size={16} /> Fortsetzen</Link>
                      : nextTraining && !doneToday.length ? <button className="btn tinted sm ov-act" onClick={async () => { const id = await startWorkout(today, nextTraining.plan, nextTraining.day); nav(`/training/workout/${id}`); }}><Icon name="play" size={16} /> Start</button>
                      : null}
                  </li>
                ) : null}

                {s.modules.health ? (
                  <li>
                    <button className="ov-row" onClick={() => setSheet('checkin')}>
                      <span className="ov-ic" aria-hidden="true"><Icon name="mood" size={18} /></span>
                      <span className="ov-main"><span className="ov-title">Check-in</span></span>
                      {extra?.checkin ? <span className="status taken"><Icon name="check" size={14} stroke={2.4} />erfasst</span> : null}
                      <Icon name="chevR" size={18} className="ov-chev" />
                    </button>
                  </li>
                ) : null}

                {s.modules.health && lastSteps ? (
                  <li>
                    <Link to="/gesundheit/koerper?typ=steps" className="ov-row">
                      <span className="ov-ic" aria-hidden="true"><Icon name="run" size={18} /></span>
                      <span className="ov-main"><span className="ov-title">{lastSteps.date === today ? 'Schritte' : 'Schritte gestern'}</span></span>
                      <span className="ov-val num">{fmtNum(lastSteps.value, 0)}</span>
                      <Icon name="chevR" size={18} className="ov-chev" />
                    </Link>
                  </li>
                ) : null}

                {s.modules.health && s.modules.lab && nextLab ? (
                  <li>
                    <Link to={`/gesundheit/labor/panel/${nextLab.id}`} className="ov-row">
                      <span className="ov-ic" aria-hidden="true"><Icon name="flask" size={18} /></span>
                      <span className="ov-main"><span className="ov-title">Nächster Bluttest</span></span>

                      <span className="ov-val text">{fmtWdShort(nextLab.date)}</span>
                      <Icon name="chevR" size={18} className="ov-chev" />
                    </Link>
                  </li>
                ) : null}
              </ul>
            </section>
          ) : null}

          {s.modules.timeline ? (
            <section className="section span2" aria-labelledby="mini-tl">
              <div className="section-head"><h2 id="mini-tl">Letzte 14 Tage</h2><Link to="/zeitachse" className="btn ghost sm">Zeitachse <Icon name="chevR" size={16} /></Link></div>
              <div className="card strip">
                <div className="strip-days">
                  {mini.map((d) => {
                    const st = d.a.total === 0 ? 'none' : d.a.unconfirmed ? 'unconfirmed' : d.a.taken === d.a.total ? 'taken' : d.a.taken + d.a.skipped === d.a.total ? 'skipped' : 'open';
                    return (
                      <div key={d.date} className={'strip-day' + (d.date === today ? ' is-today' : '')} title={fmtShort(d.date)}>
                        <span className="xs subtle">{ISO_WD_SHORT[isoWeekday(d.date) - 1]!.slice(0, 1)}</span>
                        <span className="strip-dot" data-s={st} aria-label={`${fmtShort(d.date)}: ${st === 'none' ? 'nichts geplant' : `${d.a.taken} von ${d.a.total} genommen${d.a.unconfirmed ? `, ${d.a.unconfirmed} unbestätigt` : ''}`}`}>
                          {st === 'taken' ? <Icon name="check" size={10} stroke={3.2} /> : st === 'unconfirmed' ? '?' : null}
                        </span>
                        <span className={'strip-train' + (d.t ? ' on' : '')} aria-label={d.t ? 'Training' : undefined} />
                      </div>
                    );
                  })}
                </div>
                <div className="chart-legend mt1"><span><Icon name="check" size={12} className="ok" /> alle genommen</span><span><span className="warn">?</span> unbestätigt</span><span><i className="leg-train" />Training</span></div>
              </div>
            </section>
          ) : null}
        </div>
      </div>

      {doseItem ? <DoseSheet item={doseItem} onClose={() => setDoseItem(null)} /> : null}
      {sheet === 'weight' ? <BodyValueForm type="weight" onClose={() => setSheet(null)} /> : null}
      {sheet === 'bp' ? <BodyValueForm type="bp" onClose={() => setSheet(null)} /> : null}
      {sheet === 'checkin' ? <CheckInForm existing={extra?.checkin} onClose={() => setSheet(null)} /> : null}
      {sheet === 'extra' ? <ExtraDoseForm onClose={() => setSheet(null)} /> : null}
      {sheet === 'tomorrow' ? (
        <Sheet title={`Morgen · ${fmtWdShort(addDays(today, 1))}`} onClose={() => setSheet(null)}>
          <ul className="list">
            {tomorrow.map((it) => (
              <li key={it.key} className="li li-static">
                <i className="hue-bar" style={{ background: entryHue(it.entryId) }} aria-hidden="true" />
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

/** Veränderung mit Pfeil und Wort-freiem Vorzeichen; keine Wertung (keine Farbe für „gut“ oder „schlecht“) */
export function Delta({ v, dec = 1, unit }: { v: number; dec?: number; unit?: string }) {
  const r = Math.round(v * 10 ** dec) / 10 ** dec;
  return (
    <span className="delta num">
      {r !== 0 ? <Icon name={r > 0 ? 'arrowUp' : 'arrowDown'} size={12} stroke={2.4} /> : null}
      {fmtSigned(v, dec)}{unit ? ` ${unit}` : ''}
    </span>
  );
}
