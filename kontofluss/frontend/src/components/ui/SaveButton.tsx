import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { AnimatedCheck } from './Check';

interface Props {
  onSave: () => void | Promise<void>;
  label?: string;
  disabled?: boolean;
  /** wird kurz nach dem Häkchen aufgerufen (z. B. Sheet schließen) */
  onDone?: () => void;
  className?: string;
}

/**
 * Speichern-Knopf mit „Häkchen-Morphing“: Der Knopf zieht sich zu einem Kreis
 * zusammen, darin zeichnet sich ein Häkchen.
 */
export function SaveButton({ onSave, label = 'Speichern', disabled, onDone, className = '' }: Props) {
  const [state, setState] = useState<'idle' | 'saved'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const click = async () => {
    if (state !== 'idle') return;
    await onSave();
    setState('saved');
    timer.current = setTimeout(() => {
      onDone?.();
      setState('idle');
    }, 900);
  };

  const saved = state === 'saved';
  const isDisabled = disabled && !saved;
  return (
    <div className={`flex justify-center ${className}`}>
      <motion.button
        type="button"
        layout
        onClick={click}
        disabled={isDisabled}
        aria-live="polite"
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className={`flex h-12 items-center justify-center overflow-hidden bg-accent font-semibold text-on-accent shadow-[0_8px_24px_-8px_rgb(61_220_151/0.6)] disabled:opacity-40 ${
          saved ? 'w-12' : 'w-full'
        }`}
        style={{ borderRadius: 999 }}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          {saved ? (
            <motion.span key="ok" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}>
              <AnimatedCheck size={26} />
              <span className="sr-only">Gespeichert</span>
            </motion.span>
          ) : (
            <motion.span key="label" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 0.9 }}>
              {label}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>
    </div>
  );
}
