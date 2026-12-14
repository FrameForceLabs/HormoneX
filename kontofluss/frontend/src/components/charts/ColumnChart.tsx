import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { formatEuro, formatEuroAxis } from '../../lib/format';
import { niceTicks } from '../../lib/ticks';

export interface Column {
  key: string;
  label: string;
  /** Cent */
  value: number;
  /** ausführlicher Name für Tooltip und Screenreader, z. B. „Dezember 2026“ */
  title: string;
  /** z. B. „bis heute“ */
  hint?: string;
}

interface Props {
  data: Column[];
  /** Welche Säule hervorgehoben ist (Standard: letzte) */
  highlightKey?: string;
  height?: number;
  ariaLabel: string;
}

/**
 * Säulendiagramm: schmale Säulen (max. 24 px), oben 4 px abgerundet,
 * Wert nur an der hervorgehobenen Säule, Tooltip beim Tippen/Zeigen.
 */
export function ColumnChart({ data, highlightKey, height = 170, ariaLabel }: Props) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  const ticks = niceTicks(max, 3);
  const top = ticks[ticks.length - 1]!;
  const hl = highlightKey ?? data[data.length - 1]?.key;
  const shown = active ?? hl;

  return (
    <div className="relative" role="img" aria-label={ariaLabel}>
      <div className="flex" style={{ height }}>
        {/* Y-Achse */}
        <div className="relative w-14 shrink-0 text-[10px] text-subtle">
          {ticks.map((t) => (
            <span key={t} className="num absolute right-2" style={{ bottom: `${(t / top) * 100}%`, transform: 'translateY(50%)' }}>
              {formatEuroAxis(t)}
            </span>
          ))}
        </div>
        <div className="relative flex-1" onPointerLeave={() => setActive(null)}>
          {/* Gitterlinien (Haarlinien) */}
          {ticks.map((t) => (
            <div
              key={t}
              className="absolute inset-x-0 border-t"
              style={{ bottom: `${(t / top) * 100}%`, borderColor: t === 0 ? 'var(--kf-axis)' : 'var(--kf-grid)' }}
            />
          ))}
          <div className="absolute inset-0 flex items-end justify-around">
            {data.map((d, i) => {
              const isHl = d.key === shown;
              const h = (d.value / top) * 100;
              return (
                <button
                  key={d.key}
                  type="button"
                  className="group relative flex h-full flex-1 items-end justify-center outline-none"
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(d.key)}
                  onFocus={() => setActive(d.key)}
                  onBlur={() => setActive(null)}
                  onClick={() => setActive(active === d.key ? null : d.key)}
                  aria-label={`${d.title}: ${formatEuro(d.value)}`}
                >
                  <motion.div
                    className="relative w-full max-w-6 rounded-t-[4px]"
                    style={{
                      height: `${h}%`,
                      originY: 1,
                      background: isHl ? 'var(--kf-accent)' : 'var(--kf-bar)'
                    }}
                    initial={reduce ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ type: 'spring', stiffness: 120, damping: 18, delay: 0.1 + i * 0.06 }}
                  />
                  {isHl && (
                    <motion.span
                      key={d.key + 'v'}
                      initial={reduce ? false : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="num pointer-events-none absolute z-10 -translate-y-1.5 rounded-md bg-surface-3 px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap shadow"
                      style={{ bottom: `${h}%` }}
                    >
                      {formatEuro(d.value, { round: true })}
                    </motion.span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {/* X-Achse */}
      <div className="mt-2 flex pl-14">
        {data.map((d) => (
          <span key={d.key} className={`flex-1 text-center text-[11px] ${d.key === shown ? 'font-semibold text-fg' : 'text-muted'}`}>
            {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}
