import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { Segmented } from '../../ui/fields';
import { db } from '../../db/db';
import { BODY_LABEL, MEASURE_TYPES, type BodyType, type BodyValue, type CheckIn } from '../../db/types';
import { useSettings, useToday } from '../../lib/hooks';
import { Empty, LinkRow, SectionHead, Skeleton } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { BodyValueForm, CheckInForm, unitFor } from './forms';
import { LabTab } from './LabTab';
import { PhotosTab } from './Photos';
import { addDays, diffDays, fmtShort, fmtWdShort, localDate, relDays, toDateTime } from '../../lib/date';
import { fmtNum, fmtSigned } from '../../lib/num';
import { kgToDisplay } from '../../lib/display';
import { bodyDecimals, bodyToDisplay, fmtBody } from '../../lib/body';
import { HealthTag } from '../connect/HealthSend';
import { ExtLink } from '../connect/ExtLink';
import { APPS, HEALTH_APP_URL, appStoreUrl, isAppleMobile } from '../../lib/health/apps';
import { isWriteType } from '../../lib/health/shortcuts';
import { ffmi, rollingMean } from '../../lib/calc';
import { LineChart } from '../../ui/charts';
import { C } from '../../ui/tokens';
import { Donut, Spark } from '../../ui/viz';
import { BodyFigure } from './BodyFigure';
import { Delta } from '../today/Today';
import type { Sex } from '../../ui/anatomy/paths';
import { ERECTION, ER_WORDS, SCALES, SIDE_EFFECTS, SIDE_WORDS } from '../../data/scales';
import { Sheet } from '../../ui/Sheet';

type Tab = 'koerper' | 'befinden' | 'labor' | 'fotos';

export default function Health() {
  const { tab = 'koerper' } = useParams();
  const nav = useNavigate();
  const s = useSettings();
  const tabs: { value: Tab; label: string }[] = [
    { value: 'koerper', label: 'Körper' }, { value: 'befinden', label: 'Befinden' },
    ...(s.modules.lab ? [{ value: 'labor' as Tab, label: 'Labor' }] : []),
    ...(s.modules.photos ? [{ value: 'fotos' as Tab, label: 'Fotos' }] : [])
  ];
  const t = (tabs.some((x) => x.value === tab) ? tab : 'koerper') as Tab;
  return (
    <Page title="Gesundheit">
      <div className="stack loose">
        <h1>Gesundheit</h1>
        <Segmented label="Bereich" value={t} onChange={(v) => nav(`/gesundheit/${v}`, { replace: true })} options={tabs} />
        {t === 'koerper' ? <BodyTab /> : t === 'befinden' ? <MoodTab /> : t === 'labor' ? <LabTab /> : <PhotosTab />}
      </div>
    </Page>
  );
}

/* ---------------- Körper ---------------- */
const ORDER: BodyType[] = ['weight', 'bodyfat', ...MEASURE_TYPES, 'bp', 'glucose', 'rhr', 'sleep', 'steps'];

function BodyTab() {
  const s = useSettings();
  const today = useToday();
  const [sp, setSp] = useSearchParams();
  const sel = sp.get('typ') as BodyType | null;
  const [add, setAdd] = useState<BodyType | null>(null);
  const [edit, setEdit] = useState<BodyValue | null>(null);
  const [limit, setLimit] = useState(100);
  const [pick, setPick] = useState(false);
  const allQ = useLiveQuery(() => db.body.toArray(), []);
  const all = useMemo(() => allQ ?? [], [allQ]);
  const [range, setRange] = useState<'30' | '90' | '365'>('90');
  const [fig, setFig] = useState<Sex>(s.profile.sex === 'w' ? 'w' : 'm');
  const byType = useMemo(() => {
    const m = new Map<BodyType, BodyValue[]>();
    for (const v of all) { const a = m.get(v.type); if (a) a.push(v); else m.set(v.type, [v]); }
    for (const a of m.values()) a.sort((x, y) => x.date.localeCompare(y.date) || (x.time ?? '').localeCompare(y.time ?? ''));
    return m;
  }, [all]);

  const fmtVal = (t: BodyType, v: BodyValue) => fmtBody(t, v.value, v.value2, s, false);
  const disp = (t: BodyType, x: number) => bodyToDisplay(t, x, s);
  const origin = (v: BodyValue) => (v.source === 'health' ? `Apple Health${v.sourceApp ? ` · ${v.sourceApp}` : ''}` : null);

  const weights = byType.get('weight') ?? [];
  const lastW = weights[weights.length - 1];
  const wPoints = weights.map((w) => ({ date: w.date, value: w.value }));
  const avg7 = lastW ? rollingMean(wPoints, today, 7, diffDays) : null;
  const lastBf = (byType.get('bodyfat') ?? []).slice(-1)[0];
  const bfWeight = lastBf ? [...weights].reverse().find((w) => Math.abs(diffDays(w.date, lastBf.date)) <= 7) ?? lastW : null;
  const ff = lastBf && bfWeight && s.profile.heightCm ? ffmi(bfWeight.value, s.profile.heightCm, lastBf.value) : null;

  if (sel && ORDER.includes(sel)) {
    const list = byType.get(sel) ?? [];
    const from = addDays(today, -89);
    const recent = list.filter((v) => v.date >= from);
    const unit = unitFor(sel, s.units);
    const showTag = isWriteType(sel) && s.health.setup[sel];
    const series = sel === 'bp'
      ? [{ id: 'sys', points: recent.map((v) => ({ x: toDateTime(v.date, v.time ?? '12:00').getTime(), y: v.value })), color: C.accent, label: 'oben', dots: true },
         { id: 'dia', points: recent.map((v) => ({ x: toDateTime(v.date, v.time ?? '12:00').getTime(), y: v.value2 ?? 0 })), color: C.violet, label: 'unten', dots: true }]
      : [{ id: 'v', points: recent.map((v) => ({ x: toDateTime(v.date, v.time ?? '12:00').getTime(), y: disp(sel, v.value) })), color: C.accent, label: BODY_LABEL[sel], dots: true, line: sel !== 'weight' }];
    if (sel === 'weight' && recent.length > 1) {
      const days = [...new Set(recent.map((v) => v.date))];
      series.push({ id: 'avg', points: days.map((d) => ({ x: toDateTime(d).getTime(), y: disp('weight', rollingMean(wPoints, d, 7, diffDays) ?? 0) })), color: C.violet, label: '7-Tage-Mittel', dots: false, line: true });
    }
    return (
      <div className="stack loose">
        <div className="row between">
          <button className="btn ghost" onClick={() => setSp({}, { replace: true })}><Icon name="chevL" size={18} /> Körper</button>
          <button className="btn primary" onClick={() => setAdd(sel)}><Icon name="plus" /> Eintragen</button>
        </div>
        <h2>{BODY_LABEL[sel]} <span className="muted small">({unit})</span></h2>
        {list.length ? (() => {
          const l = list[list.length - 1]!; const p = list[list.length - 2];
          return (
            <div className="card detail-hero">
              <div><span className="caps">Zuletzt</span><div><span className="big num">{fmtVal(sel, l)}</span><span className="mid muted"> {unit}</span></div></div>
              <div className="detail-meta">{p && sel !== 'bp' ? <Delta v={disp(sel, l.value) - disp(sel, p.value)} dec={bodyDecimals(sel, s)} /> : null}<span className="xs muted">{relDays(l.date, today)}{l.time ? ` · ${l.time}` : ''}</span></div>
            </div>
          );
        })() : null}
        {sel === 'steps' ? (
          <div className="btn-row">
            <ExtLink href={appStoreUrl(APPS.stepsapp)} newTab className="btn sm"><Icon name="run" size={18} /> StepsApp öffnen</ExtLink>
            <Link to="/verbindungen" className="btn sm ghost">Schritte aus Apple Health holen</Link>
          </div>
        ) : null}
        {recent.length ? (
          <div className="card">
            <LineChart ariaLabel={`Verlauf ${BODY_LABEL[sel]}`} series={series} fmtX={(x) => fmtShort(localDate(new Date(x)))} fmtY={(y) => fmtNum(y, bodyDecimals(sel, s))} />
            <p className="xs muted mt1">Letzte 90 Tage. Antippen zeigt den Wert.</p>
          </div>
        ) : null}
        {list.length ? (
          <ul className="list">
            {[...list].reverse().slice(0, limit + 1).map((v, i, arr) => {
              const prev = arr[i + 1];
              if (i >= limit) return null;
              return (
                <li key={v.id}>
                  <button className="li" onClick={() => setEdit(v)}>
                    <div className="li-main"><div className="li-title">{fmtWdShort(v.date)}{v.time ? ` · ${v.time}` : ''}</div><div className="li-sub">{[origin(v), v.method, v.note].filter(Boolean).join(' · ') || ' '}</div>
                      {showTag && v.source !== 'health' ? <div className="mt1"><HealthTag v={v} /></div> : null}</div>
                    <div className="li-end"><div className="num" style={{ fontWeight: 600 }}>{fmtVal(sel, v)} <span className="small muted">{unit}</span></div>
                      {prev && sel !== 'bp' ? <div className="xs muted num">{fmtSigned(disp(sel, v.value) - disp(sel, prev.value), bodyDecimals(sel, s))}</div> : null}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Empty text={`Noch keine Einträge für ${BODY_LABEL[sel]}.`} action={<button className="btn primary" onClick={() => setAdd(sel)}>Jetzt eintragen</button>} />}
        {list.length > limit ? <button className="btn" onClick={() => setLimit((n) => n + 100)}>Weitere anzeigen ({fmtNum(list.length - limit, 0)} ältere)</button> : null}
        {add ? <BodyValueForm type={add} onClose={() => setAdd(null)} /> : null}
        {edit ? <BodyValueForm type={edit.type} existing={edit} onClose={() => setEdit(null)} /> : null}
      </div>
    );
  }

  if (allQ === undefined) return <Skeleton card={3} />;
  const from = addDays(today, -(Number(range) - 1));
  const wRange = weights.filter((w) => w.date >= from);
  const wPts = wRange.map((w) => ({ x: toDateTime(w.date, w.time ?? '12:00').getTime(), y: kgToDisplay(w.value, s) }));
  const lastBy = new Map<BodyType, BodyValue>();
  for (const [t, arr] of byType) { const l = arr[arr.length - 1]; if (l) lastBy.set(t, l); }
  const bf = lastBf?.value ?? null;

  return (
    <div className="stack loose body-tab">
      <section className="card weight-hero" aria-labelledby="wh">
        <div className="tile-head">
          <h2 id="wh" className="caps">Gewicht</h2>
          <Segmented label="Zeitraum" value={range} onChange={setRange} options={[{ value: '30', label: '30 T' }, { value: '90', label: '90 T' }, { value: '365', label: '1 J' }]} />
        </div>
        {lastW ? (
          <>
            <div className="wh-row">
              <div className="wh-val"><span className="big num">{fmtNum(kgToDisplay(lastW.value, s), 1)}</span><span className="mid muted"> {s.units.weight}</span></div>
              <div className="wh-meta">
                {wRange.length > 1 ? <span className="row" style={{ gap: 6 }}><Delta v={kgToDisplay(wRange[wRange.length - 1]!.value - wRange[0]!.value, s)} unit={s.units.weight} /><span className="xs muted">in {range === '365' ? '1 Jahr' : `${range} Tagen`}</span></span> : null}
                <span className="xs muted">{relDays(lastW.date, today)}{avg7 !== null ? ` · Ø 7 Tage ${fmtNum(kgToDisplay(avg7, s), 1)} ${s.units.weight}` : ''}</span>
              </div>
            </div>
            {wPts.length > 1 ? <Spark points={wPts} height={86} label={`Gewicht, ${range === '365' ? 'letztes Jahr' : `letzte ${range} Tage`}`} className="wh-spark" /> : <p className="small muted">Für einen Verlauf braucht es mindestens zwei Werte in diesem Zeitraum.</p>}
            <div className="row between">
              <span className="xs subtle num">{fmtShort(from)} – heute</span>
              <button className="btn ghost sm" onClick={() => setSp({ typ: 'weight' })}>Verlauf und Liste <Icon name="chevR" size={16} /></button>
            </div>
          </>
        ) : (
          <div className="inline-empty">
            <p className="silver">Noch kein Gewicht eingetragen.</p>
            <button className="btn primary sm" onClick={() => setAdd('weight')}><Icon name="plus" size={16} /> Gewicht</button>
          </div>
        )}
      </section>

      <div className="duo">
        <div className="card comp-card">
          <span className="caps">Körperfett</span>
          {bf !== null && lastBf ? (
            <>
              <Donut size={104} stroke={9} label={`Körperfett ${fmtNum(bf, 1)} Prozent, fettfrei ${fmtNum(100 - bf, 1)} Prozent`}
                parts={[{ value: 100 - bf, color: C.accent }, { value: bf, color: C.violet }]}>
                <span className="ring-num num">{fmtNum(bf, 1)}<small>%</small></span>
              </Donut>
              <div className="legend-mini">
                <span><i style={{ background: C.accent }} />fettfrei{ff ? ` ${fmtNum(kgToDisplay(ff.leanKg, s), 1)} ${s.units.weight}` : ''}</span>
                <span><i style={{ background: C.violet }} />Fett{ff && bfWeight ? ` ${fmtNum(kgToDisplay(bfWeight.value - ff.leanKg, s), 1)} ${s.units.weight}` : ''}</span>
              </div>
              <span className="xs subtle">{lastBf.method ?? 'Methode unbekannt'} · {fmtShort(lastBf.date)}</span>
            </>
          ) : (
            <div className="inline-empty col">
              <p className="small muted">Noch kein Körperfett erfasst.</p>
              <button className="btn sm" onClick={() => setAdd('bodyfat')}>Eintragen</button>
            </div>
          )}
        </div>
        <div className="card ffmi-card">
          <span className="caps">FFMI</span>
          {ff ? (
            <>
              <span className="big num">{fmtNum(ff.ffmi, 1)}</span>
              <span className="small muted">normalisiert auf 1,80{'\u00A0'}m: <b className="silver num">{fmtNum(ff.normalized, 1)}</b></span>
              <span className="xs subtle">FFMI = fettfreie Masse ÷ Größe². Aus Körperfett {fmtNum(lastBf!.value, 1)}{'\u00A0'}% vom {fmtShort(lastBf!.date)}</span>
            </>
          ) : <p className="small muted">{!s.profile.heightCm ? <>Größe in den <Link to="/einstellungen">Einstellungen</Link> eintragen, dann Gewicht und Körperfett erfassen.</> : 'Braucht Gewicht und Körperfett.'}</p>}
        </div>
      </div>

      <section className="card figure-card" aria-labelledby="mf">
        <div className="tile-head">
          <h2 id="mf" className="caps">Umfänge</h2>
          <Segmented label="Figur" value={fig} onChange={setFig} options={[{ value: 'm', label: 'Mann' }, { value: 'w', label: 'Frau' }]} />
        </div>
        <BodyFigure sex={fig} last={lastBy} today={today} s={s} onOpen={(t) => setSp({ typ: t })} />
        <p className="xs subtle">Leuchtendes Band = erfasst. Antippen öffnet Verlauf und Eintragen. Die Figur dient nur der Orientierung.</p>
      </section>

      <section className="section">
        <SectionHead title="Werte" action={<button className="btn ghost sm" onClick={() => setPick(true)}><Icon name="plus" size={18} /> Eintragen</button>} />
        <ul className="value-grid">
          {ORDER.filter((t) => t !== 'weight').map((t, i) => {
            const arr = byType.get(t) ?? [];
            const l = arr[arr.length - 1];
            const pts = t === 'bp' ? [] : arr.filter((v) => v.date >= addDays(today, -89)).map((v) => ({ x: toDateTime(v.date, v.time ?? '12:00').getTime(), y: disp(t, v.value) }));
            return (
              <li key={t} style={{ '--k': i } as CSSProperties}>
                <button className={'value-tile' + (l ? '' : ' empty-tile')} onClick={() => setSp({ typ: t })}>
                  <span className="li-title">{BODY_LABEL[t]}</span>
                  {l ? <span className="vt-val num">{fmtVal(t, l)} <span className="unit">{unitFor(t, s.units)}</span></span> : <span className="vt-none">noch nicht erfasst</span>}
                  <span className="vt-sub">{l ? relDays(l.date, today) + (l.method ? ` · ${l.method}` : '') : 'antippen zum Eintragen'}</span>
                  {pts.length > 1 ? <Spark points={pts} height={26} label={`Verlauf ${BODY_LABEL[t]}`} className="vt-spark" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <ul className="list">
        <li><LinkRow to="/verbindungen" icon="link" title="Apple Health & Apps" sub="Gewicht, Blutdruck und Blutzucker an Apple Health senden, Werte aus Apple Health holen" /></li>
      </ul>
      {isAppleMobile() ? <ExtLink href={HEALTH_APP_URL} className="btn"><Icon name="health" size={18} /> Apple Health öffnen</ExtLink> : null}

      {pick ? (
        <Sheet title="Was eintragen?" onClose={() => setPick(false)}>
          <div className="chips">{ORDER.map((t) => <button key={t} className="chip" onClick={() => { setPick(false); setAdd(t); }}>{BODY_LABEL[t]}</button>)}</div>
        </Sheet>
      ) : null}
      {add ? <BodyValueForm type={add} onClose={() => setAdd(null)} /> : null}
    </div>
  );
}

/* ---------------- Befinden ---------------- */
type ScaleKey = (typeof SCALES)[number]['key'] | (typeof SIDE_EFFECTS)[number]['key'] | (typeof ERECTION)[number]['key'];

function MoodTab() {
  const s = useSettings();
  const today = useToday();
  const list = useLiveQuery(() => db.checkins.orderBy('date').reverse().toArray(), []) ?? [];
  const [form, setForm] = useState<CheckIn | 'new' | null>(null);
  const [key, setKey] = useState<ScaleKey>('mood');
  const options: { value: ScaleKey; label: string; words: string[]; start: number }[] = [
    ...SCALES.map((x) => ({ value: x.key as ScaleKey, label: x.label, words: x.words as string[], start: 1 })),
    ...(s.checkinExtras.sideEffects ? SIDE_EFFECTS.map((x) => ({ value: x.key as ScaleKey, label: x.label, words: SIDE_WORDS, start: 0 })) : []),
    ...(s.checkinExtras.erection ? ERECTION.map((x) => ({ value: x.key as ScaleKey, label: 'Erektion ' + x.label.toLowerCase(), words: ER_WORDS, start: 0 })) : [])
  ];
  const opt = options.find((o) => o.value === key) ?? options[0]!;
  const from = addDays(today, -59);
  const pts = list.filter((c) => c.date >= from && c[opt.value] !== null && c[opt.value] !== undefined).map((c) => ({ x: toDateTime(c.date, c.time ?? '12:00').getTime(), y: c[opt.value] as number }));
  const summary = (c: CheckIn) => SCALES.filter((x) => c[x.key] != null).map((x) => `${x.label} ${c[x.key]}`).join(' · ') || (c.note ? 'Notiz' : 'nur Zusatzwerte');

  return (
    <div className="stack loose">
      <button className="btn primary" onClick={() => setForm('new')}><Icon name="plus" /> Check-in</button>
      <section className="section">
        <SectionHead title="Verlauf (60 Tage)" />
        <div className="chips scroll">{options.map((o) => <button key={o.value} className="chip" aria-pressed={o.value === opt.value} onClick={() => setKey(o.value)}>{o.label}</button>)}</div>
        {pts.length ? (
          <div className="card">
            <LineChart ariaLabel={`Verlauf ${opt.label}`} height={170} series={[{ id: 'c', points: pts, color: C.accent, label: opt.label, dots: true, line: false }]}
              yMin={opt.start - 0.3} yMax={opt.start + opt.words.length - 1 + 0.3} xMin={toDateTime(from).getTime()} xMax={toDateTime(today).getTime()}
              fmtX={(x) => fmtShort(localDate(new Date(x)))} fmtY={(y) => (Number.isInteger(y) ? String(y) : '')} />
            <p className="xs muted mt1">Nur erfasste Tage erscheinen als Punkt; fehlende Tage sind Lücken, nicht 0. {opt.start}= {opt.words[0]}, {opt.start + opt.words.length - 1} = {opt.words[opt.words.length - 1]}.</p>
          </div>
        ) : <p className="small muted">Für „{opt.label}“ gibt es in den letzten 60 Tagen keine Werte.</p>}
      </section>
      <section className="section">
        <SectionHead title="Einträge" />
        {list.length ? (
          <ul className="list">
            {list.slice(0, 60).map((c) => (
              <li key={c.id}><button className="li" onClick={() => setForm(c)}><div className="li-main"><div className="li-title">{fmtWdShort(c.date)}{c.time ? ` · ${c.time}` : ''}</div><div className="li-sub">{summary(c)}</div></div><Icon name="chevR" size={18} className="muted" /></button></li>
            ))}
          </ul>
        ) : <Empty text="Noch keine Check-ins. Jede Stufe hat eine feste Beschreibung, damit Einträge über Wochen vergleichbar bleiben." />}
        <p className="xs muted">Nebenwirkungen und Erektions-Check-ins lassen sich in den Einstellungen zuschalten.</p>
      </section>
      {form ? <CheckInForm existing={form === 'new' ? undefined : form} onClose={() => setForm(null)} /> : null}
    </div>
  );
}
