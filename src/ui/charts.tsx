import { useMemo, useRef, useState, type ReactNode } from 'react';
import { C } from './tokens';

export interface Pt { x: number; y: number; label?: string }
export interface Series { id: string; points: Pt[]; color: string; dashed?: boolean; label: string; dots?: boolean; width?: number; line?: boolean }
export interface Band { low: number; high: number; label?: string }
export interface Marker { x: number; label: string; color?: string }
export interface Span { x0: number; x1: number; label: string; color?: string }

function niceTicks(min: number, max: number, count = 4): number[] {
  if (!(max > min)) return [min];
  const span = max - min;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const norm = step0 / mag;
  const step = (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

/** Linienchart: Serien, optionales Referenzband, Markierungen (z. B. Phasenwechsel), Antippen zeigt Wert. */
export function LineChart({ series, band, markers = [], spans = [], height = 200, fmtX, fmtY, xMin, xMax, yMin, yMax, ariaLabel, caption }: {
  series: Series[]; band?: Band | null; markers?: Marker[]; spans?: Span[]; height?: number;
  fmtX: (x: number) => string; fmtY: (y: number) => string; xMin?: number; xMax?: number; yMin?: number; yMax?: number;
  ariaLabel: string; caption?: ReactNode;
}) {
  const W = 360; const H = height; const L = 40; const R = 10; const T = 12; const B = 24;
  const ref = useRef<SVGSVGElement>(null);
  const [sel, setSel] = useState<number | null>(null);
  const all = series.flatMap((s) => s.points);
  const { x0, x1, y0, y1 } = useMemo(() => {
    const xs = all.map((p) => p.x);
    const ys = all.map((p) => p.y);
    if (band) { ys.push(band.low, band.high); }
    let a = xMin ?? Math.min(...xs); let b = xMax ?? Math.max(...xs);
    if (!Number.isFinite(a) || !Number.isFinite(b)) { a = 0; b = 1; }
    if (a === b) { a -= 1; b += 1; }
    let c = yMin ?? Math.min(...ys); let d = yMax ?? Math.max(...ys);
    if (!Number.isFinite(c) || !Number.isFinite(d)) { c = 0; d = 1; }
    if (c === d) { c -= 1; d += 1; }
    const padY = (d - c) * 0.12;
    return { x0: a, x1: b, y0: yMin ?? c - padY, y1: yMax ?? d + padY };
  }, [all, band, xMin, xMax, yMin, yMax]);
  const sx = (x: number) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const sy = (y: number) => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const yt = niceTicks(y0, y1, 4);
  const xt = [x0, x0 + (x1 - x0) / 2, x1];

  const nearest = (clientX: number) => {
    const svg = ref.current; if (!svg) return;
    const r = svg.getBoundingClientRect();
    const x = x0 + ((((clientX - r.left) / r.width) * W - L) / (W - L - R)) * (x1 - x0);
    let best: number | null = null; let bd = Infinity;
    for (const p of all) { const d = Math.abs(p.x - x); if (d < bd) { bd = d; best = p.x; } }
    setSel(best);
  };
  const selPts = sel === null ? [] : series.map((s) => ({ s, p: s.points.find((p) => p.x === sel) })).filter((e) => e.p);

  return (
    <figure style={{ margin: 0 }}>
      <svg ref={ref} className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}
        onPointerDown={(e) => nearest(e.clientX)} onPointerMove={(e) => { if (e.buttons) nearest(e.clientX); }}>
        <g className="grid">
          {yt.map((v) => <line key={v} x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} />)}
        </g>
        {yt.map((v) => <text key={'t' + v} x={L - 6} y={sy(v) + 4} textAnchor="end">{fmtY(v)}</text>)}
        {xt.map((v, i) => <text key={'x' + i} x={sx(v)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{fmtX(v)}</text>)}
        {spans.map((s, i) => (
          <g key={'s' + i}>
            <rect x={sx(Math.max(s.x0, x0))} y={T} width={Math.max(0, sx(Math.min(s.x1, x1)) - sx(Math.max(s.x0, x0)))} height={H - T - B} style={{ fill: s.color ?? 'rgb(var(--accent-rgb) / 0.05)' }} />
          </g>
        ))}
        {band ? (
          <g>
            <rect x={L} width={W - L - R} y={sy(band.high)} height={Math.max(0, sy(band.low) - sy(band.high))} fill="rgba(52,211,153,0.08)" stroke="rgba(52,211,153,0.42)" strokeDasharray="3 3" />
          </g>
        ) : null}
        {markers.map((m, i) => (
          <g key={'m' + i}>
            <line x1={sx(m.x)} x2={sx(m.x)} y1={T} y2={H - B} style={{ stroke: m.color ?? '#A1A1AA' }} strokeOpacity={0.55} strokeDasharray="2 3" />
            <text x={sx(m.x) + 3} y={T + 9} style={{ fill: m.color ?? '#A1A1AA', fontSize: 10 }}>{m.label}</text>
          </g>
        ))}
        {series.map((s) => {
          const pts = [...s.points].sort((a, b) => a.x - b.x);
          const d = pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
          return (
            <g key={s.id} className="series" style={{ color: s.color }}>
              {pts.length > 1 && s.line !== false ? <path d={d} fill="none" style={{ stroke: s.color }} strokeWidth={s.width ?? 2} strokeDasharray={s.dashed ? '5 4' : undefined} strokeLinejoin="round" strokeLinecap="round" /> : null}
              {(s.dots || pts.length === 1) ? pts.map((p) => <circle key={p.x} cx={sx(p.x)} cy={sy(p.y)} r={3} style={{ fill: s.color }} />) : null}
            </g>
          );
        })}
        {sel !== null ? <line x1={sx(sel)} x2={sx(sel)} y1={T} y2={H - B} stroke="#D4D4D8" strokeOpacity={0.45} /> : null}
        {selPts.map(({ s, p }) => <circle key={'sel' + s.id} cx={sx(p!.x)} cy={sy(p!.y)} r={4.5} fill="#050505" style={{ stroke: s.color }} strokeWidth={2} />)}
      </svg>
      <figcaption className="row between wrap small" style={{ minHeight: 22 }}>
        {sel !== null && selPts.length ? (
          <span className="silver num">{fmtX(sel)}: {selPts.map(({ s, p }) => `${s.label} ${fmtY(p!.y)}`).join(' · ')}</span>
        ) : (
          <span className="chart-legend">{series.map((s) => <span key={s.id}><i className={s.dashed ? 'dash' : ''} style={{ background: s.color }} />{s.label}</span>)}{band ? <span><i style={{ background: 'rgba(52,211,153,.55)' }} />{band.label ?? 'Referenz'}</span> : null}</span>
        )}
        {caption}
      </figcaption>
    </figure>
  );
}

/** Balken (z. B. Volumen, Kalorien) */
export function BarChart({ bars, height = 140, fmtY, fmtX, ariaLabel, color = C.accent, goal }: { bars: { x: string; y: number; label: string }[]; height?: number; fmtY: (n: number) => string; fmtX?: (x: string) => string; ariaLabel: string; color?: string; goal?: number | null }) {
  const W = 360; const H = height; const L = 40; const R = 6; const T = 10; const B = 22;
  const max = Math.max(1, ...bars.map((b) => b.y), goal ?? 0) * 1.1;
  const bw = (W - L - R) / Math.max(1, bars.length);
  const yt = niceTicks(0, max, 3);
  const sy = (y: number) => T + (1 - y / max) * (H - T - B);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel}>
      <g className="grid">{yt.map((v) => <line key={v} x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} />)}</g>
      {yt.map((v) => <text key={'t' + v} x={L - 6} y={sy(v) + 4} textAnchor="end">{fmtY(v)}</text>)}
      {goal ? <line x1={L} x2={W - R} y1={sy(goal)} y2={sy(goal)} stroke="#FBBF24" strokeDasharray="4 3" /> : null}
      {bars.map((b, i) => (
        <g key={b.x}>
          <rect x={L + i * bw + bw * 0.18} width={bw * 0.64} y={sy(b.y)} height={Math.max(0, H - B - sy(b.y))} rx={3} style={{ fill: color }}><title>{b.label}</title></rect>
          {(bars.length - 1 - i) % Math.max(1, Math.ceil((bars.length * 46) / (W - L))) === 0 ? <text x={L + i * bw + bw / 2} y={H - 6} textAnchor="middle">{fmtX ? fmtX(b.x) : b.x}</text> : null}
        </g>
      ))}
    </svg>
  );
}

/** Mini-Verlauf */
export function Sparkline({ values, width = 120, height = 32, color = C.accent, label }: { values: number[]; width?: number; height?: number; color?: string; label: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values); const max = Math.max(...values);
  const span = max - min || 1;
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i / (values.length - 1)) * (width - 4) + 2).toFixed(1)},${(height - 3 - ((v - min) / span) * (height - 6)).toFixed(1)}`).join('');
  return <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}><path d={d} fill="none" style={{ stroke: color }} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
