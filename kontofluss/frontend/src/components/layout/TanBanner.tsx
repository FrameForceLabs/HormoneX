import { AnimatePresence, motion } from 'motion/react';
import { TriangleExclamationPoint, X } from 'lucide-react';
import { useState } from 'react';
import { actions, useStore } from '../../data/store';
import { useToday } from '../../hooks/useData';
import { daysBetween, parseLocal } from '../../lib/format';

/** Erinnert 7 Tage vorher an die TAN-Erneuerung (alle 180 Tage nötig) */
export function useTanDaysLeft(): number | null {
  const today = useToday();
  const until = useStore((s) => s.data?.accounts.find((a) => a.id === 'liga')?.tanValidUntil);
  if (!until) return null;
  return daysBetween(today, parseLocal(until));
}

export function TanBanner() {
  const days = useTanDaysLeft();
  const [hidden, setHidden] = useState(false);
  const show = days !== null && days <= 7 && !hidden;
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 34 }}
          className="overflow-hidden"
          role="region"
          aria-label="Hinweis Bankzugang"
        >
          <div className="mx-auto mt-3 flex max-w-6xl items-center gap-3 rounded-2xl border border-warn/30 bg-warn/10 px-4 py-2.5 text-sm">
            <TriangleExclamationPoint size={18} className="shrink-0 text-warn-ink" aria-hidden="true" />
            <p className="flex-1">
              <span className="font-semibold text-warn-ink">Bankzugang läuft {days! <= 0 ? 'heute' : `in ${days} ${days === 1 ? 'Tag' : 'Tagen'}`} ab.</span>{' '}
              <span className="hidden text-muted sm:inline">Einmal in SecureGo plus freigeben.</span>
            </p>
            <button
              type="button"
              onClick={() => actions.openSheet({ type: 'tan' })}
              className="shrink-0 rounded-full bg-warn px-3 py-1.5 text-xs font-semibold text-[#2a1a00]"
            >
              Erneuern
            </button>
            <button type="button" onClick={() => setHidden(true)} aria-label="Hinweis ausblenden" className="shrink-0 text-muted hover:text-fg">
              <X size={16} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
