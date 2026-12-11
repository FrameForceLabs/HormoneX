import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { useProtocol } from '../protocol/data';
import { useSettings, useToday } from '../../lib/hooks';
import { addDays, diffDays, fmtShort, MONTHS, parseDate, daysInRange } from '../../lib/date';
import { adherence, buildRange } from '../../lib/schedule';
import { kgToDisplay } from '../../lib/display';
import { fmtNum } from '../../lib/num';
import { sumMacros, groupByDate } from '../../lib/nutrition';
import { volume } from '../../lib/training';
import { Chips } from '../../ui/fields';
import { DaySheet } from './DaySheet';
import { PageTitle } from '../../ui/common';
import { C } from '../../ui/tokens';

type Zoom = '4w' | '3m' | '6m' | '1y' | 'all';
type Lane = 'phasen' | 'dosis' | 'labor' | 'gewicht' | 'volumen' | 'kalorien' | 'befinden';
const LANES: { id: Lane; label: string; h: number }[] = [
  { id: 'phasen', label: 'Phasen', h: 30 }, { id: 'dosis', label: 'Einnahmen & Änderungen', h: 34 }, { id: 'labor', label: 'Bluttests', h: 26 },
  { id: 'gewicht', label: 'Gewicht', h: 72 }, { id: 'volumen', label: 'Trainings\u00ADvolumen', h: 48 }, { id: 'kalorien', label: 'Kalorien', h: 48 }, { id: 'befinden', label: 'Befinden (Stimmung)', h: 44 }
];
const PHASE_COLOR: Record<string, string> = { TRT: C.accent2, Blast: C.accent, Cruise: C.accentDeep, Pause: '#52525B', Supplements: C.accentAlt };

/** Zeitachse: Phasen, Dosisänderungen, Bluttests, Gewicht, Volumen, Kalorien und Befinden untereinander */
export default function Timeline() {
  const today = useToday();
  const s = useSettings();
  const proto = useProtocol();
  const [zoom, setZoom] = useState<Zoom>('4w');
  const [hidden, setHidden] = useState<Set<Lane>>(new Set());
  const [day, setDay] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const d = useLiveQuery(async () => ({
    weights: await db.body.where('type').equals('weight').toArray(), panels: await db.labPanels.toArray(),
    workouts: await db.workouts.where('status').equals('fertig').toArray(), sets: await db.sets.toArray(),
    meals: await db.mealItems.toArray(), checkins: await db.checkins.toArray()
  }), []);

  const earliest = useMemo(() => {
    const ds = [today, ...proto.phases.map((p) => p.start), ...proto.entries.map((e) => e.startDate), ...(d?.weights ?? []).map((w) => w.date), ...(d?.panels ?? []).map((p) => p.date), ...(d?.workouts ?? []).map((w) => w.date)];
    return ds.sort()[0]!;
  }, [today, proto, d]);
  const from = zoom === '4w' ? addDays(today, -27) : zoom === '3m' ? addDays(today, -90) : zoom === '6m' ? addDays(today, -181) : zoom === '1y' ? addDays(today, -364) : (diffDays(earliest, today) < 27 ? addDays(today, -27) : earliest);
  const to = addDays(today, 7);
  const days = daysInRange(from, to);
  const minPx = zoom === '4w' ? 0 : zoom === '3m' ? 9 : zoom === '6m' ? 6 : zoom === '1y' ? 4 : 3;
  const px = Math.max(width / days.length, minPx);
  const W = Math.round(px * days.length);
  const x = (date: string) => diffDays(from, date) * px;

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { const el = scroller.current; if (el) el.scrollLeft = el.scrollWidth; }, [zoom, W]);

  const dayItems = useMemo(() => buildRange(from, today, today, proto), [from, today, proto]);
  const lanes = LANES.filter((l) => !hidden.has(l.id));
  const totalH = 22 + lanes.reduce((a, l) => a + l.h + 6, 0);

  const content = () => {
    let y = 22;
    const out: ReactNode[] = [];
    for (const l of lanes) {
      const top = y;
      const h = l.h;
      out.push(<rect key={l.id + 'bg'} x={0} y={top} width={W} height={h} fill="#0B0B0D" />);
      if (l.id === 'phasen') {
        for (const p of proto.phases) {
          const a = Math.max(0, x(p.start)); const b = Math.min(W, x(p.end ?? to) + px);
          if (b <= 0 || a >= W) continue;
          out.push(<g key={p.id}><rect x={a} y={top + 4} width={Math.max(2, b - a)} height={h - 8} rx={4} style={{ fill: PHASE_COLOR[p.type] ?? '#52525B' }} fillOpacity={0.55} /><text x={a + 4} y={top + h / 2 + 4} style={{ fill: '#F5F5F7', fontSize: 11 }}>{b - a > 50 && p.name.trim().toLowerCase() !== p.type.toLowerCase() ? `${p.type}: ${p.name}` : p.name || p.type}</text></g>);
        }
      }
      if (l.id === 'dosis') {
        for (const [date, its] of dayItems) {
          if (!its.length) continue;
          const ad = adherence(its);
          const full = ad.taken === ad.total;
          const unc = ad.unconfirmed > 0;
          out.push(<rect key={'a' + date} x={x(date) + px * 0.15} y={top + h - 12} width={Math.max(1.5, px * 0.7)} height={8} rx={1.5}
            fill={full ? '#34D399' : 'none'} stroke={full ? 'none' : unc ? '#FBBF24' : '#52525B'} strokeDasharray={unc ? '2 1.5' : undefined} />);
        }
        for (const v of proto.versions) {
          if (v.validFrom < from || v.validFrom > to) continue;
          const e = proto.entries.find((en) => en.id === v.entryId);
          out.push(<g key={v.id}><path d={`M${x(v.validFrom) + px / 2},${top + 3} l5,8 l-10,0 z`} style={{ fill: C.accent }} /><title>{`${e?.name ?? ''}: ${fmtNum(v.dose, 3)} ${v.unit} ab ${fmtShort(v.validFrom)}`}</title></g>);
        }
      }
      if (l.id === 'labor') {
        for (const p of d?.panels ?? []) {
          if (p.date < from || p.date > to) continue;
          const cx = x(p.date) + px / 2;
          out.push(<g key={p.id}><circle cx={cx} cy={top + h / 2} r={6} fill={p.status === 'geplant' ? 'none' : '#D4D4D8'} stroke="#D4D4D8" strokeWidth={2} strokeDasharray={p.status === 'geplant' ? '2 2' : undefined} /><title>{p.status === 'geplant' ? 'Geplanter Bluttest' : 'Bluttest'} {fmtShort(p.date)}</title></g>);
        }
      }
      if (l.id === 'gewicht') {
        const ws = (d?.weights ?? []).filter((w) => w.date >= from && w.date <= to).sort((a, b) => a.date.localeCompare(b.date));
        if (ws.length) {
          const vals = ws.map((w) => kgToDisplay(w.value, s));
          const lo = Math.min(...vals) - 0.5; const hi = Math.max(...vals) + 0.5;
          const yy = (v: number) => top + h - 6 - ((v - lo) / (hi - lo)) * (h - 18);
          const path = ws.map((w, i) => `${i ? 'L' : 'M'}${(x(w.date) + px / 2).toFixed(1)},${yy(vals[i]!).toFixed(1)}`).join('');
          out.push(<path key="wl" d={path} fill="none" style={{ stroke: C.accent }} strokeWidth={1.8} />);
          ws.forEach((w, i) => out.push(<circle key={'w' + w.id} cx={x(w.date) + px / 2} cy={yy(vals[i]!)} r={2.2} style={{ fill: C.accent }} />));
          out.push(<text key="wmax" x={4} y={top + 11} style={{ fontSize: 10, fill: '#8E8E96' }}>{fmtNum(hi - 0.5, 1)} {s.units.weight}</text>);
          out.push(<text key="wmin" x={4} y={top + h - 3} style={{ fontSize: 10, fill: '#8E8E96' }}>{fmtNum(lo + 0.5, 1)}</text>);
        }
      }
      if (l.id === 'volumen' || l.id === 'kalorien') {
        const byDate = new Map<string, number>();
        if (l.id === 'volumen') {
          for (const w of d?.workouts ?? []) { if (w.date < from || w.date > to) continue; byDate.set(w.date, (byDate.get(w.date) ?? 0) + volume((d?.sets ?? []).filter((x2) => x2.workoutId === w.id))); }
        } else {
          for (const [date, its] of groupByDate((d?.meals ?? []).filter((m) => m.date >= from && m.date <= to))) byDate.set(date, sumMacros(its).kcal);
        }
        const max = Math.max(1, ...byDate.values());
        for (const [date, v] of byDate) {
          const bh = Math.max(2, (v / max) * (h - 8));
          out.push(<rect key={l.id + date} x={x(date) + px * 0.15} y={top + h - 4 - bh} width={Math.max(1.5, px * 0.7)} height={bh} rx={1.5} style={{ fill: l.id === 'volumen' ? C.accent : '#D4D4D8' }} fillOpacity={0.8}><title>{fmtShort(date)}: {fmtNum(v, 0)} {l.id === 'volumen' ? 'kg Volumen' : 'kcal'}</title></rect>);
        }
      }
      if (l.id === 'befinden') {
        for (const c of d?.checkins ?? []) {
          if (c.date < from || c.date > to || c.mood == null) continue;
          out.push(<circle key={c.id} cx={x(c.date) + px / 2} cy={top + h - 6 - ((c.mood - 1) / 4) * (h - 12)} r={3} style={{ fill: C.accentAlt }}><title>Stimmung {c.mood}</title></circle>);
        }
      }
      y += h + 6;
    }
    return out;
  };

  // Achsenbeschriftung: Monatsanfänge (bei 4 Wochen zusätzlich Montage); zu dicht liegende Marken entfallen
  const monthTicks = days.filter((dd) => dd.endsWith('-01') || (zoom === '4w' && parseDate(dd).getDay() === 1))
    .reduce<string[]>((acc, dd) => { const last = acc[acc.length - 1]; if (!last || x(dd) - x(last) >= 44) acc.push(dd); return acc; }, []);
  const onTap = (e: MouseEvent<SVGSVGElement>) => {
    const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const idx = Math.floor((e.clientX - r.left) / px);
    const date = days[Math.max(0, Math.min(days.length - 1, idx))]!;
    setDay(date);
  };

  return (
    <Page title="Zeitachse" wide>
      <div className="stack loose">
        <PageTitle sub="Einen Tag antippen zeigt alles von diesem Tag.">Zeitachse</PageTitle>
        <Chips label="Zeitraum" value={zoom} onChange={setZoom} options={[{ value: '4w', label: '4 Wochen' }, { value: '3m', label: '3 Monate' }, { value: '6m', label: '6 Monate' }, { value: '1y', label: '1 Jahr' }, { value: 'all', label: 'Alles' }]} />
        <div className="row top" style={{ gap: 8 }}>
          <div style={{ width: 86, flex: 'none', paddingTop: 22 }} aria-hidden="true">
            {lanes.map((l) => <div key={l.id} className="xs muted" style={{ height: l.h + 6, lineHeight: 1.15, display: 'flex', alignItems: 'center' }}>{l.label}</div>)}
          </div>
          <div className="tl-wrap grow" ref={scroller}>
            <svg width={W} height={totalH} role="img" aria-label={`Zeitachse vom ${fmtShort(from)} bis ${fmtShort(to)}`} onClick={onTap} style={{ display: 'block', cursor: 'pointer' }}>
              {monthTicks.map((dd) => <g key={dd}><line x1={x(dd)} x2={x(dd)} y1={14} y2={totalH} stroke="rgba(255,255,255,0.08)" /><text x={x(dd) + 3} y={12} style={{ fontSize: 10, fill: '#8E8E96' }}>{zoom === '4w' ? fmtShort(dd) : MONTHS[parseDate(dd).getMonth()]!.slice(0, 3)}</text></g>)}
              {content()}
              <line x1={x(today) + px / 2} x2={x(today) + px / 2} y1={14} y2={totalH} style={{ stroke: C.accent }} strokeOpacity={0.7} strokeDasharray="3 3" />
              <text x={x(today) + px / 2 + 3} y={totalH - 4} style={{ fontSize: 10, fill: C.accent }}>heute</text>
            </svg>
          </div>
        </div>
        <div className="chart-legend">
          <span><i style={{ background: '#34D399', height: 8 }} />alle Einnahmen bestätigt</span>
          <span><i style={{ background: 'none', border: '1.5px dashed #FBBF24', height: 8 }} />unbestätigt</span>
          <span><span className="accent">▲</span> Dosisänderung</span>
          <span>○ geplanter / ● erfasster Bluttest</span>
        </div>
        <div className="field">
          <span className="label">Spuren</span>
          <div className="chips">
            {LANES.map((l) => <button key={l.id} className="chip" aria-pressed={!hidden.has(l.id)} onClick={() => { const n = new Set(hidden); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); setHidden(n); }}>{l.label}</button>)}
          </div>
        </div>
      </div>
      {day ? <DaySheet date={day} onClose={() => setDay(null)} /> : null}
    </Page>
  );
}
