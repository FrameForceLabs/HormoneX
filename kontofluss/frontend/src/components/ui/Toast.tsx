import { AnimatePresence, motion } from 'motion/react';
import { Info } from 'lucide-react';
import { useStore } from '../../data/store';
import { AnimatedCheck } from './Check';

/** Kleine Erfolgsmeldung oben in der Mitte */
export function ToastHost() {
  const toast = useStore((s) => s.toast);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[70] flex justify-center px-4 safe-top" aria-live="polite">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ y: -40, opacity: 0, scale: 0.96 }}
            animate={{ y: 12, opacity: 1, scale: 1 }}
            exit={{ y: -30, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="glass flex items-center gap-2.5 rounded-full py-2.5 pr-5 pl-3 text-sm font-medium shadow-xl"
          >
            {toast.tone === 'info' ? (
              <Info size={20} className="text-muted" />
            ) : (
              <AnimatedCheck size={20} className="text-accent" />
            )}
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
