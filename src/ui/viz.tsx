import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import { C, svgId } from './tokens';
import { ICON_PATHS, type IconName } from './Icon';
import { fmtNum } from '../lib/num';

/** Wert nach dem ersten Bild setzen, damit CSS-Übergänge (Füllen, Ring) beim Erscheinen laufen */
function useEntered<T>(target: T, initial: T): T {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    const r = requestAnimationFrame(() => setV(target));
    return () => cancelAnimationFrame(r);
  }, [target]);
  return v;
}

/* ---------- Fortschrittsring ---------- */
export function Ring({ value, size = 64, stroke = 6, label, children, color }: { value: number; size?: number; stroke?: number; label?: string; children?: ReactNode; color?: string }) {
  const id = svgId(useId());
  const v = useEntered(Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)), 0);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size, '--rc': color ?? C.accent } as CSSProperties} role={label ? 'img' : undefined} aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: color ?? C.accent }} /><stop offset="1" style={{ stopColor: color ?? C.accent2 }} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        {/* immer gezeichnet, damit der Übergang vom leeren zum gefüllten Ring läuft; bei 0 unsichtbar (runde Kappe wäre sonst ein Punkt) */}
        <circle className="ring-val" cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id}-g)`} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ strokeDashoffset: c * (1 - v), opacity: v > 0 ? 1 : 0 }} />
      </svg>
      {children ? <div className="ring-center">{children}</div> : null}
    </div>
  );
}

/* ---------- Anteile (z. B. fettfrei / Fett) ---------- */
export function Donut({ parts, size = 112, stroke = 10, label, children }: { parts: { value: number; color: string }[]; size?: number; stroke?: number; label: string; children?: ReactNode }) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = parts.length > 1 ? 3 : 0;
  const shown = useEntered(1, 0);
  let acc = 0;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
        {parts.map((p, i) => {
          const len = (Math.max(0, p.value) / total) * c;
          const seg = Math.max(0, len - gap) * shown;
          const el = (
            <circle key={i} className="ring-val" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke}
              strokeDashoffset={-acc} transform={`rotate(-90 ${size / 2} ${size / 2})`}
              style={{ stroke: p.color, strokeDasharray: `${seg} ${c}`, filter: `drop-shadow(0 0 4px color-mix(in srgb, ${p.color} 40%, transparent))` }} />
          );
          acc += len;
          return el;
        })}
      </svg>
      {children ? <div className="ring-center">{children}</div> : null}
    </div>
  );
}

/* ---------- Verlauf mit Fläche und leuchtendem letzten Punkt ---------- */
/** Monotone kubische Kurve (Fritsch–Carlson): glatt, ohne Überschwinger über die Messwerte hinaus */
export function monotonePath(pts: { x: number; y: number }[]): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0]!.x},${pts[0]!.y}`;
  const x = pts.map((p) => p.x); const y = pts.map((p) => p.y);
  const m: number[] = []; const dx: number[] = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = x[i + 1]! - x[i]!; m[i] = dx[i]! === 0 ? 0 : (y[i + 1]! - y[i]!) / dx[i]!; }
  const t: number[] = [m[0]!];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1]! * m[i]! <= 0 ? 0 : (m[i - 1]! + m[i]!) / 2;
  t[n - 1] = m[n - 2]!;
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i]! / m[i]!; const b = t[i + 1]! / m[i]!; const s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]!; t[i + 1] = k * b * m[i]!; }
  }
  const f = (v: number) => Math.round(v * 100) / 100;
  let d = `M${f(x[0]!)},${f(y[0]!)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i]! / 3;
    d += `C${f(x[i]! + h)},${f(y[i]! + t[i]! * h)} ${f(x[i + 1]! - h)},${f(y[i + 1]! - t[i + 1]! * h)} ${f(x[i + 1]!)},${f(y[i + 1]!)}`;
  }
  return d;
}

/** Mini-Verlauf über die volle Breite. Nur erfasste Werte; Lücken werden nicht als 0 gezeichnet. */
export function Spark({ points, height = 44, color = C.accent, label, className }: { points: { x: number; y: number }[]; height?: number; color?: string; label: string; className?: string }) {
  const id = svgId(useId());
  if (points.length < 2) return null;
  const W = 100; const H = height; const pad = 5;
  const xs = points.map((p) => p.x); const ys = points.map((p) => p.y);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
  const sx = (v: number) => (x1 === x0 ? W / 2 : ((v - x0) / (x1 - x0)) * W);
  const sy = (v: number) => (y1 === y0 ? H / 2 : pad + (1 - (v - y0) / (y1 - y0)) * (H - 2 * pad));
  // gleiche x-Werte minimal auseinanderziehen (zwei Messungen am selben Tag)
  const pts: { x: number; y: number }[] = [];
  for (const p of points) { const px = sx(p.x); const prev = pts[pts.length - 1]; pts.push({ x: prev && px <= prev.x ? prev.x + 0.01 : px, y: sy(p.y) }); }
  const line = monotonePath(pts);
  const last = pts[pts.length - 1]!;
  const area = `${line}L${last.x},${H}L${pts[0]!.x},${H}Z`;
  return (
    <div className={'spark' + (className ? ' ' + className : '')} style={{ height: H, '--c': color } as CSSProperties} role="img" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height={H} aria-hidden="true">
        <defs>
          <linearGradient id={`${id}-a`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: color }} stopOpacity="0.28" /><stop offset="1" style={{ stopColor: color }} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${id}-a)`} />
        <path className="spark-line" d={line} fill="none" style={{ stroke: color }} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
      </svg>
      <span className="spark-dot" style={{ left: `${last.x}%`, top: `${(last.y / H) * 100}%` }} />
    </div>
  );
}

/* ---------- Spritze: zeigt nur ein dokumentiertes Volumen, rechnet nichts um ---------- */
const CAPS = [1, 2, 3, 5, 10, 20];
function scaleFor(cap: number): { major: number; label: number } {
  if (cap <= 1) return { major: 0.1, label: 0.2 };
  if (cap <= 2) return { major: 0.1, label: 0.5 };
  if (cap <= 3) return { major: 0.25, label: 0.5 };
  if (cap <= 5) return { major: 0.5, label: 1 };
  if (cap <= 10) return { major: 1, label: 2 };
  return { major: 2, label: 5 };
}
/** Darstellungsgröße: kleinste übliche Skala, auf die das Volumen passt (nur Anzeige) */
export function syringeCap(ml: number): number { return CAPS.find((c) => ml <= c + 1e-9) ?? Math.ceil(ml); }

export function Syringe({ ml, scale = false, className, color = C.accent }: { ml: number; scale?: boolean; className?: string; color?: string }) {
  const id = svgId(useId());
  const cap = syringeCap(ml);
  const frac = Math.max(0, Math.min(1, ml / cap));
  const f = useEntered(frac, 0);
  const top = 50; const len = 152; const bx = 12; const bw = 32; const cx = bx + bw / 2;
  const { major, label } = scaleFor(cap);
  const ticks: { y: number; big: boolean; text: string | null }[] = [];
  const steps = Math.round(cap / major);
  for (let i = 1; i <= steps; i++) {
    const v = i * major;
    const isLabel = Math.abs(v / label - Math.round(v / label)) < 1e-6;
    ticks.push({ y: top + (v / cap) * len, big: isLabel, text: isLabel ? fmtNum(v, 2) : null });
  }
  return (
    <svg className={'syringe' + (className ? ' ' + className : '')} viewBox={`0 0 ${scale ? 76 : 56} 262`} role="img" aria-label={`Spritze, ${fmtNum(ml, 2)} ml dokumentiert (Skala ${fmtNum(cap, 0)} ml)`}>
      <defs>
        <linearGradient id={`${id}-liq`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: color }} stopOpacity="0.55" /><stop offset="0.45" style={{ stopColor: color }} stopOpacity="0.95" /><stop offset="1" style={{ stopColor: C.accent2 }} stopOpacity="0.6" />
        </linearGradient>
        <linearGradient id={`${id}-steel`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#8A93A3" /><stop offset="0.5" stopColor="#F1F5FA" /><stop offset="1" stopColor="#7C8494" />
        </linearGradient>
        <linearGradient id={`${id}-rod`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3A3F48" /><stop offset="1" stopColor="#2A2E35" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-60%" y="-10%" width="220%" height="120%"><feGaussianBlur stdDeviation="4" /></filter>
        <clipPath id={`${id}-in`}><rect x={bx + 3} y={top} width={bw - 6} height={len} rx="3" /></clipPath>
        {/* Kolbenstange blendet unten innerhalb der Grafik aus, egal wie weit der Stopfen steht */}
        <linearGradient id={`${id}-fadeg`} x1="0" y1="0" x2="0" y2="262" gradientUnits="userSpaceOnUse">
          <stop offset={(top + len + 12) / 262} stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id={`${id}-fade`} maskUnits="userSpaceOnUse" x="0" y="0" width="80" height="262"><rect x="0" y="0" width="80" height="262" fill={`url(#${id}-fadeg)`} /></mask>
      </defs>
      {/* Kolbenstange (gleitet mit dem Stopfen) */}
      <g mask={`url(#${id}-fade)`}>
      <g className="syr-move" style={{ transform: `translateY(${f * len}px)` }}>
        <rect x={cx - 4} y={top + 8} width="8" height="210" fill={`url(#${id}-rod)`} />
        <rect x={bx + 3} y={top} width={bw - 6} height="9" rx="2" fill="#1F2228" style={{ stroke: 'rgb(var(--accent-rgb) / 0.55)' }} strokeWidth="0.8" />
        <path d={`M${bx + 3},${top + 3}h${bw - 6}M${bx + 3},${top + 6}h${bw - 6}`} stroke="rgba(255,255,255,0.12)" strokeWidth="0.8" />
      </g>
      </g>
      {/* Flüssigkeit */}
      <g clipPath={`url(#${id}-in)`}>
        <rect className="syr-liq" x={bx + 3} y={top} width={bw - 6} height={len} fill={`url(#${id}-liq)`} filter={`url(#${id}-glow)`} opacity="0.55" style={{ transform: `scaleY(${f})` }} />
        <rect className="syr-liq" x={bx + 3} y={top} width={bw - 6} height={len} fill={`url(#${id}-liq)`} style={{ transform: `scaleY(${f})` }} />
      </g>
      {/* Kanüle und Ansatz */}
      <rect x={cx - 0.8} y="2" width="1.6" height="36" rx="0.8" fill={`url(#${id}-steel)`} />
      <path d={`M${cx - 6},38h12l2,${top - 38}h-16z`} style={{ fill: 'rgb(var(--accent-rgb) / 0.16)' }} stroke="rgba(255,255,255,0.32)" strokeWidth="0.8" />
      {/* Zylinder aus Glas */}
      <rect x={bx} y={top - 2} width={bw} height={len + 6} rx="6" fill="rgba(255,255,255,0.035)" stroke="rgba(255,255,255,0.3)" strokeWidth="1.1" />
      <path d={`M${bx + 4},${top + 4}V${top + len - 2}`} stroke="rgba(255,255,255,0.2)" strokeWidth="1.6" strokeLinecap="round" />
      {/* Skala */}
      <g stroke="rgba(255,255,255,0.55)" strokeWidth="0.8">
        {ticks.map((t) => <line key={t.y} x1={bx + bw - (t.big ? 11 : 6)} x2={bx + bw - 1} y1={t.y} y2={t.y} />)}
      </g>
      {scale ? (
        <g className="syr-scale" fill={C.muted} fontSize="9">
          {ticks.filter((t) => t.text).map((t) => <text key={'l' + t.y} x={bx + bw + 6} y={t.y + 3}>{t.text}</text>)}
          <text x={bx + bw + 6} y={top + len + 16} fill={C.subtle}>ml</text>
        </g>
      ) : null}
      {/* Griffplatte */}
      <rect x={bx - 7} y={top + len + 4} width={bw + 14} height="5" rx="2.5" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.28)" strokeWidth="0.8" />
    </svg>
  );
}

/* ---------- Illustration für leere Zustände ---------- */
export function EmptyArt({ icon }: { icon: IconName }) {
  const id = svgId(useId());
  const a0 = (200 * Math.PI) / 180; const a1 = (318 * Math.PI) / 180;
  const p = (a: number, r: number) => `${(48 + r * Math.cos(a)).toFixed(2)},${(48 + r * Math.sin(a)).toFixed(2)}`;
  return (
    <svg className="empty-art" viewBox="0 0 96 96" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-o`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" style={{ stopColor: C.accent }} stopOpacity="0" /><stop offset="1" style={{ stopColor: C.accent }} />
        </linearGradient>
        <radialGradient id={`${id}-c`}><stop offset="0" style={{ stopColor: C.accent }} stopOpacity="0.22" /><stop offset="1" style={{ stopColor: C.accent }} stopOpacity="0.02" /></radialGradient>
        <filter id={`${id}-g`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2" /></filter>
      </defs>
      <circle cx="48" cy="48" r="44" fill="none" stroke="rgba(255,255,255,0.05)" />
      <circle cx="48" cy="48" r="34" fill="none" stroke="rgba(255,255,255,0.09)" strokeDasharray="2 5" />
      <path className="orbit" d={`M${p(a0, 44)}A44,44 0 0 1 ${p(a1, 44)}`} fill="none" stroke={`url(#${id}-o)`} strokeWidth="2" strokeLinecap="round" pathLength={1} />
      <circle cx={p(a1, 44).split(',')[0]} cy={p(a1, 44).split(',')[1]} r="4" style={{ fill: C.accent }} filter={`url(#${id}-g)`} />
      <circle cx={p(a1, 44).split(',')[0]} cy={p(a1, 44).split(',')[1]} r="2" fill="#fff" />
      <circle cx="48" cy="48" r="22" fill={`url(#${id}-c)`} style={{ stroke: 'rgb(var(--accent-rgb) / 0.35)' }} />
      <g transform="translate(36 36)" fill="none" style={{ stroke: C.accent }} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={ICON_PATHS[icon]} /></g>
    </svg>
  );
}

/* ---------- Kleiner Partikel-Ausbruch, wenn alles erledigt ist ---------- */
export function Burst() {
  return (
    <span className="burst" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--a': `${(i * 360) / 14}deg`, '--d': `${44 + (i % 3) * 12}px`, '--s': `${i % 2 ? 5 : 7}px` } as CSSProperties} />)}
    </span>
  );
}
