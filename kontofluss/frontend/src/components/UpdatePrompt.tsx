import { AnimatePresence, motion } from 'motion/react';
import { useStore } from '../data/store';

/** „Neue Version verfügbar“ – erscheint, wenn der Service Worker ein Update hat */
export function UpdatePrompt() {
  const update = useStore((s) => s.update);
  return (
    <AnimatePresence>
      {update && (
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 30, opacity: 0 }}
          className="glass fixed inset-x-4 bottom-28 z-40 mx-auto flex max-w-sm items-center gap-3 rounded-2xl px-4 py-3 text-sm shadow-xl lg:bottom-6"
          role="status"
        >
          <span className="flex-1">Neue Version verfügbar</span>
          <button type="button" onClick={update} className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-on-accent">
            Aktualisieren
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
