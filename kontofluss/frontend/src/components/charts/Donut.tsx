import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { CATEGORIES } from '../../lib/categories';
import { formatEuro, formatPercent } from '../../lib/format';
import type { CategorySlice } from '../../lib/stats';
import type { CategoryId } from '../../lib/types';
import { Amount } from '../ui/Amount';

interface Props {
  slices: CategorySlice[];
  total: number;
  selected: CategoryId | null;
  onSelect: (id: CategoryId | null) => void;
  nameOf: (id: CategoryId) => string;
  size?: number;
}

/**
 * Donut nach Kategorien. Segmente bauen sich nacheinander auf,
 * Tippen hebt ein Segment hervor (und filtert die Liste darunter).
 * Die feste Reihenfolge der Kategorien sorgt für gut unterscheidbare Nachbarn.
 */
export function Donut({ slices, total, selected, onSelect, nameOf, size = 210 }: Props) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState<CategoryId | null>(null);
  const stroke = 22;
  const r = (size - stroke - 14) / 2;
  const c = size / 2;
  const circ = 2 * Math.PI * r;
  const gap = 2.5 / circ; // 2-px-Lücke in Hintergrundfarbe zwischen Segmenten

  const visible = slices.filter((s) => s.amount > 0);
  let acc = 0;
  const segs = visible.map((s, i) => {
    const start = acc;
    acc += s.share;
    return { ...s, start, i };
  });

  const focus = hover ?? selected;
  const focusSlice = focus ? slices.find((s) => s.id === focus) : null;

  return (
    <div className="relative mx-auto shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true" onPointerLeave={() => setHover(null)}>
        <circle cx={c} cy={c} r={r} fill="none" stroke="var(--kf-surface-2)" strokeWidth={stroke} />
        {segs.map((s) => {
          const dim = focus && focus !== s.id;
          const isFocus = focus === s.id;
          return (
            <g key={s.id} transform={`rotate(${s.start * 360 - 90} ${c} ${c})`}>
              <motion.circle
                cx={c}
                cy={c}
                r={r}
                fill="none"
                strokeLinecap="butt"
                style={{ stroke: CATEGORIES[s.id].color, cursor: 'pointer' }}
                initial={reduce ? false : { pathLength: 0 }}
                animate={{
                  pathLength: Math.max(0.0001, s.share - (visible.length > 1 ? gap : 0)),
                  strokeWidth: isFocus ? stroke + 8 : stroke,
                  opacity: dim ? 0.28 : 1
                }}
                transition={{
                  pathLength: { delay: 0.15 + s.i * 0.08, duration: 0.55, ease: [0.22, 1, 0.36, 1] },
                  strokeWidth: { type: 'spring', stiffness: 400, damping: 26 },
                  opacity: { duration: 0.2 }
                }}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(s.id)}
                onClick={() => onSelect(selected === s.id ? null : s.id)}
              />
            </g>
          );
        })}
      </svg>

      {/* Mitte: Gesamtsumme oder gewählte Kategorie */}
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <AnimatePresence mode="wait" initial={false}>
          {focusSlice ? (
            <motion.div
              key={focusSlice.id}
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.16 }}
              className="max-w-[60%]"
            >
              <p className="num text-xl font-bold tracking-tight">{formatEuro(focusSlice.amount)}</p>
              <p className="mt-0.5 truncate text-xs font-medium text-muted">{nameOf(focusSlice.id)}</p>
              <p className="num text-xs text-subtle">{formatPercent(focusSlice.share)}</p>
            </motion.div>
          ) : (
            <motion.div key="total" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
              <Amount cents={total} className="text-xl font-bold tracking-tight" />
              <p className="mt-0.5 text-xs font-medium text-muted">Ausgaben</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Legende = gleichzeitig zugängliche Tabelle. Tippen wählt die Kategorie. */
export function DonutLegend({
  slices,
  selected,
  onSelect,
  nameOf
}: {
  slices: CategorySlice[];
  selected: CategoryId | null;
  onSelect: (id: CategoryId | null) => void;
  nameOf: (id: CategoryId) => string;
}) {
  const rows = slices.filter((s) => s.amount > 0).sort((a, b) => b.amount - a.amount);
  return (
    <ul className="grid grid-cols-1 gap-0.5" aria-label="Ausgaben nach Kategorie">
      {rows.map((s) => {
        const active = selected === s.id;
        return (
          <li key={s.id}>
            <button
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(active ? null : s.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm transition-colors ${
                active ? 'bg-surface-2' : 'hover:bg-surface-2/60'
              } ${selected && !active ? 'opacity-55' : ''}`}
            >
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: CATEGORIES[s.id].color }} aria-hidden="true" />
              <span className="flex-1 truncate font-medium">{nameOf(s.id)}</span>
              <span className="num w-10 text-right text-xs text-muted">{formatPercent(s.share)}</span>
              <span className="num w-[5.5rem] text-right font-semibold">{formatEuro(s.amount)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
