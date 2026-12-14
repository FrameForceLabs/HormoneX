import { animate, useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { formatEuro, type SignMode } from '../../lib/format';

interface Props {
  /** Betrag in Cent */
  cents: number;
  sign?: SignMode;
  round?: boolean;
  className?: string;
  /** Dauer des Hochzählens in Sekunden */
  duration?: number;
  /** Startwert beim ersten Anzeigen (Standard 0 → zählt hoch) */
  from?: number;
}

/**
 * Betrag, der beim Erscheinen und bei jeder Änderung weich hochzählt.
 * Die Ziffern sind gleich breit (tabular-nums), dadurch „springt“ nichts.
 * Screenreader lesen nur den Endwert vor.
 */
export function Amount({ cents, sign = 'auto', round = false, className = '', duration = 0.9, from = 0 }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const current = useRef(from);
  const reduce = useReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const render = (v: number) => {
      el.textContent = formatEuro(Math.round(v), { sign, round });
    };
    if (reduce || current.current === cents) {
      current.current = cents;
      render(cents);
      return;
    }
    const controls = animate(current.current, cents, {
      duration,
      ease: [0.16, 1, 0.3, 1], // schnell starten, sanft auslaufen
      onUpdate: (v) => {
        current.current = v;
        render(v);
      }
    });
    return () => controls.stop();
  }, [cents, sign, round, duration, reduce]);

  const final = formatEuro(cents, { sign, round });
  return (
    <span className={`num ${className}`}>
      <span aria-hidden="true" ref={ref}>
        {formatEuro(reduce ? cents : from, { sign, round })}
      </span>
      <span className="sr-only">{final}</span>
    </span>
  );
}
