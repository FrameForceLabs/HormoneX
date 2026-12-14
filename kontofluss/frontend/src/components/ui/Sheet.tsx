import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  /** kleiner Text unter dem Titel */
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Bottom-Sheet wie bei iOS: gleitet von unten herein, lässt sich nach unten
 * wegziehen, schließt mit Escape oder Tipp auf den abgedunkelten Hintergrund.
 */
export function Sheet({ open, onClose, title, subtitle, children, footer }: Props) {
  const controls = useDragControls();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);

  // Escape schließt, Fokus wandert ins Sheet, Seite dahinter scrollt nicht mit
  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    html.style.overflow = 'hidden';
    const t = setTimeout(() => panel.current?.focus({ preventScroll: true }), 50);
    return () => {
      clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      html.style.overflow = prevOverflow;
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 600) onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-end">
          <motion.div
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="glass relative flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-[28px] border-b-0 shadow-2xl outline-none sm:mb-4 sm:rounded-[28px] sm:border-b"
            style={{ background: 'color-mix(in oklab, var(--kf-surface) 92%, transparent)' }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 34, stiffness: 380, mass: 0.9 }}
            drag="y"
            dragControls={controls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.7 }}
            onDragEnd={onDragEnd}
          >
            {/* Griff + Kopf: hier lässt sich das Sheet nach unten ziehen */}
            <div
              className="cursor-grab touch-none select-none px-5 pt-2.5 pb-3 active:cursor-grabbing"
              onPointerDown={(e) => controls.start(e)}
            >
              <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line-strong" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id={titleId} className="text-lg font-semibold tracking-tight">
                    {title}
                  </h2>
                  {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  onPointerDown={(e) => e.stopPropagation()}
                  className="-mr-1 grid size-9 place-items-center rounded-full bg-surface-2 text-muted transition-colors hover:text-fg"
                  aria-label="Schließen"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
            {footer && <div className="safe-bottom border-t border-line px-5 pt-3 pb-4">{footer}</div>}
            {!footer && <div className="safe-bottom" />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
