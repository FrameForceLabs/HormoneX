import { motion, useReducedMotion } from 'motion/react';
import { useState, type PointerEvent } from 'react';
import { formatEuro, formatEuroAxis } from '../../lib/format';
import { niceTicks } from '../../lib/ticks';
import { useWidth } from '../../hooks/useSize';

export interface Series {
  name: string;
  /** Cent je Tag, Index 0 = Tag 1 */
  values: number[];
  color: string;
  /** Fläche unter der Linie leicht einfärben */
  area?: boolean;
}

interface Props {
  series: Series[];
  /** Anzahl Tage auf der X-Achse */
  days: number;
  /** z. B. Monatsbudget als gestrichelte Referenzlinie */
  reference?: { label: string; value: number };
  dayLabel: (day: number) => string;
  height?: number;
  ariaLabel: string;
}

/**
 * Linienverlauf (kumulierte Ausgaben). Fadenkreuz folgt dem Finger und
 * zeigt die Werte aller Linien an diesem Tag.
 */
export function LineChart({ series, days, reference, dayLabel, height = 190, ariaLabel }: Props) {
  const reduce = useReducedMotion();
  const [wrap, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 52, r: 12, t: 12, b: 24 };
  const w = Math.max(width, 200);
  const innerW = w - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const maxVal = Math.max(...series.flatMap((s) => s.values), reference?.value ?? 0, 1);
  const ticks = niceTicks(maxVal, 3);
  const top = ticks[ticks.length - 1]!;
  const x = (i: number) => pad.l + (days <= 1 ? 0 : (i / (days - 1)) * innerW);
  const y = (v: number) => pad.t + innerH - (v / top) * innerH;

  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = (vals: number[]) => `${path(vals)} L${x(vals.length - 1).toFixed(1)},${y(0)} L${x(0)},${y(0)} Z`;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - r.left - pad.l) / innerW;
    setHover(Math.max(0, Math.min(days - 1, Math.round(rel * (days - 1)))));
  };

  const xTicks = [0, 7, 14, 21, 28].filter((d) => d < days);

  return (
    <div ref={wrap} className="relative w-full" role="img" aria-label={ariaLabel}>
      <svg
        width={w}
        height={height}
        className="block touch-pan-y"
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          {series.map((s, i) => (
            <linearGradient key={i} id={`kf-area-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity="0.16" />
              <stop offset="1" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {/* Gitter + Y-Achse */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--kf-axis)' : 'var(--kf-grid)'} strokeWidth="1" />
            <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" className="num" fontSize="10" fill="var(--kf-subtle)">
              {formatEuroAxis(t)}
            </text>
          </g>
        ))}
        {xTicks.map((d) => (
          <text key={d} x={x(d)} y={height - 6} textAnchor="middle" fontSize="10" fill="var(--kf-subtle)">
            {d + 1}.
          </text>
        ))}

        {/* Referenzlinie (Budget) */}
        {reference && reference.value <= top && (
          <g>
            <line x1={pad.l} x2={w - pad.r} y1={y(reference.value)} y2={y(reference.value)} stroke="var(--kf-muted)" strokeWidth="1.5" strokeDasharray="6 4" />
            <text x={w - pad.r} y={y(reference.value) - 6} textAnchor="end" fontSize="10" fontWeight="600" fill="var(--kf-muted)" className="num">
              {reference.label} {formatEuro(reference.value, { round: true })}
            </text>
          </g>
        )}

        {series.map((s, i) =>
          s.area ? (
            <motion.path
              key={`a${i}`}
              d={area(s.values)}
              fill={`url(#kf-area-${i})`}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.6 }}
            />
          ) : null
        )}
        {series.map((s, i) => (
          <motion.path
            key={`l${i}`}
            d={path(s.values)}
            fill="none"
            stroke={s.color}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1, ease: [0.22, 1, 0.36, 1], delay: 0.1 + i * 0.15 }}
          />
        ))}
        {/* Endpunkte */}
        {series.map((s, i) =>
          s.values.length ? (
            <circle
              key={`e${i}`}
              cx={x(s.values.length - 1)}
              cy={y(s.values[s.values.length - 1]!)}
              r="4"
              fill={s.color}
              stroke="var(--kf-surface)"
              strokeWidth="2"
            />
          ) : null
        )}

        {/* Fadenkreuz */}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + innerH} stroke="var(--kf-line-strong)" strokeWidth="1" />
            {series.map((s, i) =>
              s.values[hover] !== undefined ? (
                <circle key={i} cx={x(hover)} cy={y(s.values[hover]!)} r="4.5" fill={s.color} stroke="var(--kf-surface)" strokeWidth="2" />
              ) : null
            )}
          </g>
        )}
      </svg>

      {hover !== null && (
        <div
          className="glass pointer-events-none absolute top-0 z-10 min-w-36 rounded-xl px-3 py-2 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(x(hover) - 72, 0), w - 150) }}
        >
          <p className="mb-1 font-medium text-muted">{dayLabel(hover + 1)}</p>
          {series.map((s, i) => (
            <p key={i} className="flex items-center gap-2">
              <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
              <span className="num font-semibold">{s.values[hover] !== undefined ? formatEuro(s.values[hover]!) : '–'}</span>
              <span className="text-muted">{s.name}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
