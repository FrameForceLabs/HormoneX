import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { Segmented } from '../../ui/fields';
import { db } from '../../db/db';
import { BODY_LABEL, MEASURE_TYPES, type BodyType, type BodyValue, type CheckIn } from '../../db/types';
import { useSettings, useToday } from '../../lib/hooks';
import { Empty, SectionHead } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { BodyValueForm, CheckInForm, unitFor } from './forms';
import { LabTab } from './LabTab';
import { PhotosTab } from './Photos';
import { addDays, diffDays, fmtShort, fmtWdShort, localDate, relDays, toDateTime } from '../../lib/date';
import { fmtNum, fmtSigned } from '../../lib/num';
import { cmToDisplay, kgToDisplay } from '../../lib/display';
import { ffmi, rollingMean } from '../../lib/calc';
import { LineChart } from '../../ui/charts';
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
const ORDER: BodyType[] = ['weight', 'bodyfat', ...MEASURE_TYPES, 'bp', 'rhr', 'sleep', 'steps'];

function BodyTab() {
  const s = useSettings();
  const today = useToday();
  const [sp, setSp] = useSearchParams();
  const sel = sp.get('typ') as BodyType | null;
  const [add, setAdd] = useState<BodyType | null>(null);
  const [edit, setEdit] = useState<BodyValue | null>(null);
  const [pick, setPick] = useState(false);
  const all = useLiveQuery(() => db.body.toArray(), []) ?? [];
  const byType = useMemo(() => {
    const m = new Map<BodyType, BodyValue[]>();
    for (const v of all) { const a = m.get(v.type); if (a) a.push(v); else m.set(v.type, [v]); }
    for (const a of m.values()) a.sort((x, y) => x.date.localeCompare(y.date) || (x.time ?? '').localeCompare(y.time ?? ''));
    return m;
  }, [all]);

  const fmtVal = (t: BodyType, v: BodyValue) => {
    if (t === 'weight') return fmtNum(kgToDisplay(v.value, s), 1);
    if (MEASURE_TYPES.includes(t)) return fmtNum(cmToDisplay(v.value, s), 1);
    if (t === 'bp') return `${fmtNum(v.value, 0)}/${fmtNum(v.value2 ?? 0, 0)}`;
    if (t === 'steps') return fmtNum(v.value, 0);
    return fmtNum(v.value, 1);
  };
  const disp = (t: BodyType, x: number) => (t === 'weight' ? kgToDisplay(x, s) : MEASURE_TYPES.includes(t) ? cmToDisplay(x, s) : x);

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
    const series = sel === 'bp'
      ? [{ id: 'sys', points: recent.map((v) => ({ x: toDateTime(v.date, v.time ?? '12:00').getTime(), y: v.value })), color: '#5CA8FF', label: 'oben', dots: true },
         { id: 'dia', points: recent.map((v) => ({ x: toDateTime(v.date, v.time ?? '12:00').getTime(), y: v.value2 ?? 0 })), color: '#C9D1DC', label: 'unten', dots: true }]
      : [{ id: 'v', points: recent.map((v) => ({ x: toDateTime(v.date, v.time ?? '12:00').getTime(), y: disp(sel, v.value) })), color: '#5CA8FF', label: BODY_LABEL[sel], dots: true, line: sel !== 'weight' }];
    if (sel === 'weight' && recent.length > 1) {
      const days = [...new Set(recent.map((v) => v.date))];
      series.push({ id: 'avg', points: days.map((d) => ({ x: toDateTime(d).getTime(), y: disp('weight', rollingMean(wPoints, d, 7, diffDays) ?? 0) })), color: '#2FD08A', label: '7-Tage-Mittel', dots: false, line: true });
    }
    return (
      <div className="stack loose">
        <div className="row between">
          <button className="btn ghost" onClick={() => setSp({}, { replace: true })}><Icon name="chevL" size={18} /> Körper</button>
          <button className="btn primary" onClick={() => setAdd(sel)}><Icon name="plus" /> Eintragen</button>
        </div>
        <h2>{BODY_LABEL[sel]} <span className="muted small">({unit})</span></h2>
        {recent.length ? (
          <div className="card">
            <LineChart ariaLabel={`Verlauf ${BODY_LABEL[sel]}`} series={series} fmtX={(x) => fmtShort(localDate(new Date(x)))} fmtY={(y) => fmtNum(y, sel === 'steps' ? 0 : 1)} />
            <p className="xs muted mt1">Letzte 90 Tage. Antippen zeigt den Wert.</p>
          </div>
        ) : null}
        {list.length ? (
          <ul className="list">
            {[...list].reverse().map((v, i, arr) => {
              const prev = arr[i + 1];
              return (
                <li key={v.id}>
                  <button className="li" onClick={() => setEdit(v)}>
                    <div className="li-main"><div className="li-title">{fmtWdShort(v.date)}{v.time ? ` · ${v.time}` : ''}</div><div className="li-sub">{[v.method, v.note].filter(Boolean).join(' · ') || ' '}</div></div>
                    <div className="li-end"><div className="num" style={{ fontWeight: 600 }}>{fmtVal(sel, v)} <span className="small muted">{unit}</span></div>
                      {prev && sel !== 'bp' ? <div className="xs muted num">{fmtSigned(disp(sel, v.value) - disp(sel, prev.value), sel === 'steps' ? 0 : 1)}</div> : null}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : <Empty text={`Noch keine Einträge für ${BODY_LABEL[sel]}.`} action={<button className="btn primary" onClick={() => setAdd(sel)}>Jetzt eintragen</button>} />}
        {add ? <BodyValueForm type={add} onClose={() => setAdd(null)} /> : null}
        {edit ? <BodyValueForm type={edit.type} existing={edit} onClose={() => setEdit(null)} /> : null}
      </div>
    );
  }

  return (
    <div className="stack loose">
      <div className="grid2">
        <button className="card li" style={{ padding: 16, alignItems: 'flex-start' }} onClick={() => setSp({ typ: 'weight' })}>
          <div className="li-main">
            <div className="caps">Gewicht</div>
            {lastW ? <>
              <div className="big">{fmtNum(kgToDisplay(lastW.value, s), 1)} <span className="mid muted">{s.units.weight}</span></div>
              <div className="small muted">{relDays(lastW.date, today)}{avg7 !== null ? ` · 7-Tage-Mittel ${fmtNum(kgToDisplay(avg7, s), 1)} ${s.units.weight}` : ''}</div>
            </> : <div className="silver mt1">Noch kein Gewicht eingetragen</div>}
          </div>
          <Icon name="chevR" size={18} className="muted" />
        </button>
        <div className="card">
          <div className="caps">FFMI</div>
          {ff ? <>
            <div className="big">{fmtNum(ff.ffmi, 1)}</div>
            <div className="small muted">normalisiert auf 1,80 m: {fmtNum(ff.normalized, 1)} · fettfreie Masse {fmtNum(kgToDisplay(ff.leanKg, s), 1)} {s.units.weight}</div>
            <div className="xs muted mt1">Aus Körperfett {fmtNum(lastBf!.value, 1)} % ({lastBf!.method ?? 'Methode unbekannt'}, {fmtShort(lastBf!.date)}). FFMI = fettfreie Masse ÷ Größe².</div>
          </> : <p className="small muted mt1">{!s.profile.heightCm ? <>Größe in den <Link to="/einstellungen">Einstellungen</Link> eintragen, dann Gewicht und Körperfett erfassen.</> : 'Braucht Gewicht und Körperfett.'}</p>}
        </div>
      </div>

      <section className="section">
        <SectionHead title="Werte" action={<button className="btn ghost sm" onClick={() => setPick(true)}><Icon name="plus" size={18} /> Eintragen</button>} />
        <ul className="list">
          {ORDER.filter((t) => t !== 'weight').map((t) => {
            const l = (byType.get(t) ?? []).slice(-1)[0];
            return (
              <li key={t}>
                <button className="li" onClick={() => setSp({ typ: t })}>
                  <div className="li-main"><div className="li-title">{BODY_LABEL[t]}</div><div className="li-sub">{l ? relDays(l.date, today) + (l.method ? ` · ${l.method}` : '') : 'noch nicht erfasst'}</div></div>
                  {l ? <div className="li-end num">{fmtVal(t, l)} <span className="small muted">{unitFor(t, s.units)}</span></div> : null}
                  <Icon name="chevR" size={18} className="muted" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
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
            <LineChart ariaLabel={`Verlauf ${opt.label}`} height={170} series={[{ id: 'c', points: pts, color: '#5CA8FF', label: opt.label, dots: true, line: false }]}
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
