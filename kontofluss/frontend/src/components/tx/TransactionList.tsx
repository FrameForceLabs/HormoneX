import { motion, useReducedMotion } from 'motion/react';
import { useMemo } from 'react';
import { useCategoryName, useToday } from '../../hooks/useData';
import { useStore } from '../../data/store';
import { formatDayHeading, formatEuro } from '../../lib/format';
import { groupByDay } from '../../lib/stats';
import type { Transaction } from '../../lib/types';
import { TransactionRow } from './TransactionRow';

interface Props {
  items: Transaction[];
  /** nach Tag gruppieren (Transaktionsseite) oder flach (Dashboard) */
  grouped?: boolean;
  swipe?: boolean;
  layoutPrefix?: string;
  /** wie viele Zeilen beim ersten Anzeigen versetzt hereingleiten */
  staggerCount?: number;
}

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.035, delayChildren: 0.05 } }
};
const item = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 380, damping: 32 } }
};

/** Liste der Buchungen – Einträge gleiten versetzt von unten herein */
export function TransactionList({ items, grouped = false, swipe = true, layoutPrefix = 'tx', staggerCount = 14 }: Props) {
  const reduce = useReducedMotion();
  const today = useToday();
  const nameOf = useCategoryName();
  const highlightId = useStore((s) => s.highlightId);
  const groups = useMemo(() => (grouped ? groupByDay(items) : []), [grouped, items]);

  let index = 0;
  const row = (t: Transaction) => {
    const i = index++;
    const content = (
      <TransactionRow
        tx={t}
        categoryName={nameOf(t.category)}
        highlight={t.id === highlightId}
        swipe={swipe}
        layoutPrefix={layoutPrefix}
      />
    );
    if (reduce || i >= staggerCount || t.id === highlightId) return <li key={t.id}>{content}</li>;
    return (
      <motion.li key={t.id} variants={item}>
        {content}
      </motion.li>
    );
  };

  if (!grouped) {
    return (
      <motion.ul variants={container} initial="hidden" animate="show" className="grid grid-cols-1 gap-1">
        {items.map(row)}
      </motion.ul>
    );
  }

  return (
    <motion.div variants={container} initial="hidden" animate="show">
      {groups.map((g) => (
        <section key={g.day} aria-label={formatDayHeading(g.date, today)} className="mb-2">
          <div className="sticky top-[var(--kf-sticky-top,0px)] z-[5] -mx-1 flex items-baseline justify-between bg-bg/85 px-2 pt-3 pb-1.5 backdrop-blur-md">
            <h3 className="text-[13px] font-semibold text-muted">{formatDayHeading(g.date, today)}</h3>
            {g.spent > 0 && <span className="num text-xs text-subtle">{formatEuro(-g.spent)}</span>}
          </div>
          <ul className="grid grid-cols-1 gap-1">{g.items.map(row)}</ul>
        </section>
      ))}
    </motion.div>
  );
}
