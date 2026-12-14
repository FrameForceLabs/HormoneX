import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, type ReactNode } from 'react';

interface Props {
  /** Anteil 0 … 1 (darf über 1 gehen = überschritten) */
  ratio: number;
  size?: number;
  stroke?: number;
  children?: ReactNode;
  delay?: number;
  label: string;
}

// Mint → Bernstein → Korallenrot, je näher am Limit
const STOPS = [0, 0.6, 0.85, 1];
const COLORS = ['#3DDC97', '#3DDC97', '#F5B544', '#FF6B6B'];

/**
 * Budget-Ring: füllt sich beim Laden flüssig, die Farbe wandert dabei
 * von Grün über Bernstein zu Rot.
 */
export function ProgressRing({ ratio, size = 120, stroke = 10, children, delay = 0, label }: Props) {
  const reduce = useReducedMotion();
  const progress = useMotionValue(reduce ? ratio : 0);
  const length = useTransform(progress, (v) => Math.max(0.001, Math.min(v, 1)));
  const color = useTransform(progress, STOPS, COLORS);

  useEffect(() => {
    if (reduce) {
      progress.set(ratio);
      return;
    }
    const c = animate(progress, ratio, { type: 'spring', stiffness: 60, damping: 18, delay });
    return () => c.stop();
  }, [ratio, delay, reduce, progress]);

  const r = (size - stroke) / 2;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--kf-surface-3)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          style={{ pathLength: length, stroke: color }}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

/** Dünner Balken mit derselben Farblogik (z. B. auf der Karte) */
export function ProgressBar({ ratio, className = '', delay = 0 }: { ratio: number; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  const progress = useMotionValue(reduce ? ratio : 0);
  const width = useTransform(progress, (v) => `${Math.min(v, 1) * 100}%`);
  const color = useTransform(progress, STOPS, COLORS);
  useEffect(() => {
    if (reduce) return progress.set(ratio);
    const c = animate(progress, ratio, { type: 'spring', stiffness: 60, damping: 18, delay });
    return () => c.stop();
  }, [ratio, delay, reduce, progress]);
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-white/12 ${className}`}>
      <motion.div className="h-full rounded-full" style={{ width, background: color }} />
    </div>
  );
}
