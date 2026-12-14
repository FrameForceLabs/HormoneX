import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Coin } from './ui/Coin';

interface Props {
  onRefresh: () => Promise<unknown>;
  children: ReactNode;
}

const TRIGGER = 72; // so weit ziehen, dann wird synchronisiert
const MAX = 120;

/**
 * Eigenes Pull-to-Refresh: Am oberen Rand nach unten ziehen →
 * eine Münze dreht sich mit und startet beim Loslassen den Bank-Abruf.
 */
export function PullToRefresh({ onRefresh, children }: Props) {
  const reduce = useReducedMotion();
  const pull = useMotionValue(0);
  const [refreshing, setRefreshing] = useState(false);
  const state = useRef({ startY: 0, active: false, refreshing: false });

  const rotate = useTransform(pull, [0, MAX], [0, 320]);
  const opacity = useTransform(pull, [0, 24, TRIGGER], [0, 0.6, 1]);
  const scale = useTransform(pull, [0, TRIGGER], [0.5, 1]);
  const indicatorY = useTransform(pull, (v) => v - 44);

  useEffect(() => {
    const st = state.current;
    const atTop = () => window.scrollY <= 0;

    const onStart = (e: TouchEvent) => {
      if (st.refreshing || !atTop() || e.touches.length !== 1) return;
      // Nicht auslösen, wenn ein Sheet/Detail offen ist
      if ((e.target as HTMLElement).closest('[role="dialog"]')) return;
      st.startY = e.touches[0]!.clientY;
      st.active = true;
    };
    const onMove = (e: TouchEvent) => {
      if (!st.active) return;
      const dy = e.touches[0]!.clientY - st.startY;
      if (dy <= 0 || !atTop()) {
        pull.set(0);
        return;
      }
      // „Gummiband“: je weiter, desto schwerer
      const damped = Math.min(MAX, dy * 0.5 - (dy * dy) / 4000);
      pull.set(Math.max(0, damped));
      if (e.cancelable) e.preventDefault();
    };
    const onEnd = async () => {
      if (!st.active) return;
      st.active = false;
      if (pull.get() >= TRIGGER) {
        st.refreshing = true;
        setRefreshing(true);
        animate(pull, 56, { type: 'spring', stiffness: 300, damping: 30 });
        try {
          await onRefresh();
        } finally {
          st.refreshing = false;
          setRefreshing(false);
          animate(pull, 0, { type: 'spring', stiffness: 300, damping: 32 });
        }
      } else {
        animate(pull, 0, { type: 'spring', stiffness: 400, damping: 34 });
      }
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [onRefresh, pull]);

  return (
    <div className="relative">
      <motion.div
        className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center"
        style={{ y: indicatorY, opacity }}
        aria-hidden={!refreshing}
      >
        <motion.div
          style={{ scale, rotate: refreshing ? undefined : rotate }}
          animate={refreshing && !reduce ? { rotateY: [0, 360] } : { rotateY: 0 }}
          transition={refreshing ? { duration: 0.9, repeat: Infinity, ease: 'linear' } : { duration: 0.2 }}
          className="rounded-full shadow-[0_6px_20px_-6px_rgb(61_220_151/0.7)]"
        >
          <Coin size={34} />
        </motion.div>
        {refreshing && <span className="sr-only" role="status">Synchronisiere …</span>}
      </motion.div>
      <motion.div style={{ y: pull }}>{children}</motion.div>
    </div>
  );
}
