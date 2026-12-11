import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react';
import { Icon, type IconName } from './Icon';

/*
 * Gesten wie in nativen Apps – immer zusätzlich zu den Knöpfen, nie statt ihnen:
 *  - seitlich wischen: vorheriger / nächster Tag, Woche, Monat oder Bereich
 *  - Zeile wischen: Aktion auslösen (mit „Rückgängig“ im Hinweis)
 *  - Blatt nach unten ziehen: schließen
 *  - nach unten ziehen am Seitenanfang: aktualisieren
 * Alles mit Pointer Events (Finger, Stift, Maus). Ohne Bewegungswunsch des Systems (prefers-reduced-motion) ohne Mitlaufen.
 */

const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** Elemente, auf denen Wischen etwas anderes bedeutet (Eingaben, Figur, Diagramme mit eigener Bedienung) */
const IGNORE = 'input, textarea, select, [contenteditable="true"], [role="slider"], .bp-stage, .mfig, .chart, .compare, .no-swipe';

function inHScroller(el: Element | null, stop: Element): boolean {
  for (let n: Element | null = el; n && n !== stop; n = n.parentElement) {
    const ox = getComputedStyle(n).overflowX;
    if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 1) return true;
  }
  return false;
}

type Axis = 'h' | 'v' | null;
interface Track { id: number; x: number; y: number; t: number; axis: Axis; dx: number; dy: number }

/** Richtung entscheiden: erst nach 10 px, waagerecht nur bei klar waagerechter Bewegung */
function decide(dx: number, dy: number): Axis {
  if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return null;
  return Math.abs(dx) > Math.abs(dy) * 1.4 ? 'h' : 'v';
}

/**
 * Seitlich wischen zum Blättern. Der Inhalt läuft leicht mit und gleitet nach dem Wechsel aus der Wischrichtung herein.
 * dir = 1: nächstes (nach links gewischt), dir = -1: vorheriges.
 */
export function useHSwipe<T extends HTMLElement>(onSwipe: (dir: 1 | -1) => void, opts: { canPrev?: boolean; canNext?: boolean; disabled?: boolean } = {}) {
  const ref = useRef<T>(null);
  const tr = useRef<Track | null>(null);
  const swallow = useRef(false);
  const cb = useRef(onSwipe);
  const o = useRef(opts);
  useEffect(() => { cb.current = onSwipe; o.current = opts; });

  const settle = (el: HTMLElement | null) => {
    if (!el) return;
    el.style.transition = 'transform 300ms var(--spring-soft), opacity 300ms var(--ease-out)';
    el.style.transform = '';
    el.style.opacity = '';
  };

  const onPointerDown = (e: RPointerEvent<T>) => {
    swallow.current = false;
    if (o.current.disabled || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const target = e.target as Element;
    if (target.closest(IGNORE) || inHScroller(target, e.currentTarget)) return;
    tr.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), axis: null, dx: 0, dy: 0 };
  };
  const onPointerMove = (e: RPointerEvent<T>) => {
    const s = tr.current;
    if (!s || e.pointerId !== s.id) return;
    s.dx = e.clientX - s.x; s.dy = e.clientY - s.y;
    if (!s.axis) {
      s.axis = decide(s.dx, s.dy);
      if (s.axis === 'h') {
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ohne Capture weiter */ }
        if (e.pointerType === 'mouse') window.getSelection()?.removeAllRanges(); // mit der Maus keinen Text markieren
      }
    }
    if (s.axis !== 'h') return;
    const blocked = (s.dx > 0 && o.current.canPrev === false) || (s.dx < 0 && o.current.canNext === false);
    const el = ref.current;
    if (el && !reduced()) {
      el.style.transition = 'none';
      el.style.transform = `translate3d(${(blocked ? 0.1 : 0.3) * s.dx}px, 0, 0)`;
      el.style.opacity = String(1 - Math.min(0.3, Math.abs(s.dx) / 700));
    }
  };
  const end = (e: RPointerEvent<T>, cancelled: boolean) => {
    const s = tr.current;
    tr.current = null;
    if (!s || e.pointerId !== s.id || s.axis !== 'h') return;
    swallow.current = Math.abs(s.dx) > 10;
    const el = ref.current;
    const dir: 1 | -1 = s.dx < 0 ? 1 : -1;
    const allowed = dir === 1 ? o.current.canNext !== false : o.current.canPrev !== false;
    const v = Math.abs(s.dx) / Math.max(1, performance.now() - s.t);
    if (!cancelled && allowed && (Math.abs(s.dx) > 70 || (Math.abs(s.dx) > 36 && v > 0.45))) {
      cb.current(dir);
      if (el && !reduced()) {
        // neuer Inhalt kommt von der Seite, zu der gewischt wurde
        el.style.transition = 'none';
        el.style.transform = `translate3d(${dir * 40}px, 0, 0)`;
        el.style.opacity = '0.35';
        requestAnimationFrame(() => requestAnimationFrame(() => settle(el)));
        return;
      }
    }
    settle(el);
  };
  const onClickCapture = (e: RMouseEvent<T>) => {
    if (swallow.current) { e.preventDefault(); e.stopPropagation(); swallow.current = false; }
  };
  return {
    ref,
    swipe: {
      onPointerDown, onPointerMove,
      onPointerUp: (e: RPointerEvent<T>) => end(e, false),
      onPointerCancel: (e: RPointerEvent<T>) => end(e, true),
      onClickCapture
    }
  };
}

export interface SwipeAction { label: string; icon: IconName; tone: 'ok' | 'warn' | 'neutral'; run: () => void }

/**
 * Zeile mit Wischaktionen (wie in Mail oder Erinnerungen): nach rechts = `right`, nach links = `left`.
 * Ab der Schwelle leuchtet die Aktion auf; Loslassen löst sie aus, sonst federt die Zeile zurück.
 */
export function SwipeRow({ children, right, left, className, peek, style }: { children: ReactNode; right?: SwipeAction; left?: SwipeAction; className?: string; peek?: boolean; style?: CSSProperties }) {
  const fg = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const tr = useRef<Track | null>(null);
  const swallow = useRef(false);
  const [dir, setDir] = useState<'r' | 'l' | null>(null);
  const [armed, setArmed] = useState(false);
  const armedRef = useRef(false);
  // ausgelöste Aktion bleibt sichtbar, bis die Zeile zurückgefedert ist (sonst stünde dort schon die Gegenaktion)
  const [done, setDone] = useState<SwipeAction | null>(null);

  const threshold = () => Math.min(120, (wrap.current?.clientWidth ?? 360) * 0.32);
  const move = (x: number, animate: string | null) => {
    const el = fg.current;
    if (!el) return;
    el.style.transition = animate ?? 'none';
    el.style.transform = x ? `translate3d(${x}px, 0, 0)` : '';
  };

  // Einmaliger Hinweis: die Zeile schiebt sich kurz zur Seite und zeigt die Aktion
  useEffect(() => {
    if (!peek || reduced() || !right) return;
    const t1 = window.setTimeout(() => { setDir('r'); move(56, 'transform 420ms var(--ease-out)'); }, 700);
    const t2 = window.setTimeout(() => { move(0, 'transform 520ms var(--spring)'); }, 1300);
    const t3 = window.setTimeout(() => setDir(null), 1850);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); window.clearTimeout(t3); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [peek]);

  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    swallow.current = false;
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    tr.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), axis: null, dx: 0, dy: 0 };
  };
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const s = tr.current;
    if (!s || e.pointerId !== s.id) return;
    s.dx = e.clientX - s.x; s.dy = e.clientY - s.y;
    if (!s.axis) {
      s.axis = decide(s.dx, s.dy);
      if (s.axis === 'h') {
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ohne Capture weiter */ }
        if (e.pointerType === 'mouse') window.getSelection()?.removeAllRanges();
      }
    }
    if (s.axis !== 'h') return;
    const act = s.dx > 0 ? right : left;
    const w = wrap.current?.clientWidth ?? 360;
    // ohne Aktion in dieser Richtung: starker Widerstand; sonst frei bis 60 % der Breite, danach gedämpft
    let x = s.dx;
    if (!act) x = s.dx * 0.12;
    else if (Math.abs(x) > w * 0.6) x = Math.sign(x) * (w * 0.6 + (Math.abs(x) - w * 0.6) * 0.25);
    move(x, null);
    setDir(s.dx > 0 ? 'r' : 'l');
    const a = !!act && Math.abs(s.dx) >= threshold();
    if (a !== armedRef.current) {
      armedRef.current = a;
      setArmed(a);
      if (a) navigator.vibrate?.(8);
    }
  };
  const end = (e: RPointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const s = tr.current;
    tr.current = null;
    if (!s || e.pointerId !== s.id || s.axis !== 'h') return;
    swallow.current = Math.abs(s.dx) > 10;
    const act = s.dx > 0 ? right : left;
    const fire = !cancelled && !!act && armedRef.current;
    armedRef.current = false;
    if (fire && act) {
      const w = wrap.current?.clientWidth ?? 360;
      if (reduced()) { act.run(); move(0, null); setDir(null); setArmed(false); return; }
      // Zeile gleitet hinaus, Aktion läuft, Zeile federt zurück
      setDone(act);
      move(Math.sign(s.dx) * w, 'transform 180ms var(--ease-out)');
      window.setTimeout(() => {
        act.run();
        move(0, 'transform 460ms var(--spring)');
        window.setTimeout(() => { setDir(null); setArmed(false); setDone(null); }, 470);
      }, 190);
      return;
    }
    setArmed(false);
    move(0, 'transform 380ms var(--spring)');
    window.setTimeout(() => { if (!tr.current) setDir(null); }, 390);
  };

  const bg = (a: SwipeAction | undefined, side: 'r' | 'l') => a ? (
    <div className={`swipe-bg swipe-${side} tone-${a.tone}`} aria-hidden="true" hidden={dir !== side}>
      <span className="swipe-act"><Icon name={a.icon} size={20} stroke={2.4} /><span>{a.label}</span></span>
    </div>
  ) : null;

  return (
    <div ref={wrap} className={'swipe-row' + (dir ? ' swiping' : '') + (armed ? ' armed' : '') + (className ? ' ' + className : '')} style={style}>
      {bg(done && dir === 'r' ? done : right, 'r')}
      {bg(done && dir === 'l' ? done : left, 'l')}
      <div ref={fg} className="swipe-fg"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={(e) => end(e, false)} onPointerCancel={(e) => end(e, true)}
        onClickCapture={(e) => { if (swallow.current) { e.preventDefault(); e.stopPropagation(); swallow.current = false; } }}>
        {children}
      </div>
    </div>
  );
}

/**
 * Blatt nach unten ziehen zum Schließen (nur in der Handy-Darstellung). Griff und Kopfzeile sind die Zugfläche.
 * Der abgedunkelte Hintergrund wird beim Ziehen heller; Loslassen über der Schwelle schließt, sonst federt das Blatt zurück.
 */
export function useDragDismiss(sheet: RefObject<HTMLElement | null>, backdrop: RefObject<HTMLElement | null>, onClose: () => void) {
  const tr = useRef<Track | null>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  const desktop = () => window.matchMedia('(min-width: 720px)').matches;

  const onPointerDown = (e: RPointerEvent<HTMLElement>) => {
    if (desktop() || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if ((e.target as Element).closest('button, a, input, select, textarea')) return;
    tr.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), axis: null, dx: 0, dy: 0 };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ohne Capture weiter */ }
  };
  const onPointerMove = (e: RPointerEvent<HTMLElement>) => {
    const s = tr.current;
    const el = sheet.current;
    if (!s || !el || e.pointerId !== s.id) return;
    s.dy = e.clientY - s.y;
    // nach oben nur ein kleines Stück (Gummiband), nach unten frei
    const y = s.dy > 0 ? s.dy : -Math.min(20, Math.sqrt(-s.dy) * 2.5);
    el.style.animation = 'none';
    el.style.transition = 'none';
    el.style.transform = `translate3d(0, ${y}px, 0)`;
    const bd = backdrop.current;
    if (bd) { bd.style.animation = 'none'; bd.style.transition = 'none'; bd.style.opacity = String(Math.max(0.15, 1 - Math.max(0, y) / Math.max(1, el.offsetHeight))); }
  };
  const end = (e: RPointerEvent<HTMLElement>, cancelled: boolean) => {
    const s = tr.current;
    const el = sheet.current;
    tr.current = null;
    if (!s || !el || e.pointerId !== s.id) return;
    const bd = backdrop.current;
    const v = s.dy / Math.max(1, performance.now() - s.t);
    if (!cancelled && (s.dy > Math.min(140, el.offsetHeight * 0.3) || (s.dy > 40 && v > 0.6))) {
      el.style.transition = 'transform 220ms var(--ease-out)';
      el.style.transform = 'translate3d(0, 105%, 0)';
      if (bd) { bd.style.transition = 'opacity 220ms var(--ease-out)'; bd.style.opacity = '0'; }
      window.setTimeout(() => close.current(), 210);
      return;
    }
    if (s.dy === 0) return;
    el.style.transition = 'transform 380ms var(--spring)';
    el.style.transform = '';
    if (bd) { bd.style.transition = 'opacity 260ms var(--ease-out)'; bd.style.opacity = ''; }
  };
  return {
    onPointerDown, onPointerMove,
    onPointerUp: (e: RPointerEvent<HTMLElement>) => end(e, false),
    onPointerCancel: (e: RPointerEvent<HTMLElement>) => end(e, true)
  };
}

/**
 * Nach unten ziehen am Seitenanfang (Touch). Der Inhalt folgt dem Finger mit Widerstand;
 * ab PULL_AT löst Loslassen `onRefresh` aus. Liefert den Zugweg (für die Anzeige) und ob gerade gearbeitet wird.
 */
export const PULL_AT = 72;
export function usePullToRefresh(onRefresh: () => Promise<void>, enabled: boolean) {
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const st = useRef<{ y: number; x: number; active: boolean; decided: boolean } | null>(null);
  const cb = useRef(onRefresh);
  const pullRef = useRef(0);
  const busyRef = useRef(false);
  useEffect(() => { cb.current = onRefresh; });

  useEffect(() => {
    if (!enabled) return;
    const main = () => document.getElementById('main');
    const set = (v: number, animate: boolean) => {
      pullRef.current = v;
      setPull(v);
      const m = main();
      if (!m || reduced()) return;
      m.style.transition = animate ? 'translate 420ms var(--spring-soft)' : 'none';
      m.style.translate = v ? `0 ${v}px` : '';
    };
    const onStart = (e: TouchEvent) => {
      st.current = null;
      if (busyRef.current || e.touches.length !== 1 || window.scrollY > 0 || document.body.style.overflow === 'hidden') return;
      if ((e.target as Element).closest(IGNORE + ', .sheet, .tabbar, .fab, .header, .tl-wrap')) return;
      const p = e.touches[0]!;
      st.current = { y: p.clientY, x: p.clientX, active: false, decided: false };
    };
    const onMove = (e: TouchEvent) => {
      const s = st.current;
      if (!s) return;
      const p = e.touches[0]!;
      const dy = p.clientY - s.y; const dx = p.clientX - s.x;
      if (!s.decided) {
        if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
        s.decided = true;
        s.active = dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 && window.scrollY <= 0;
        if (!s.active) { st.current = null; return; }
      }
      if (e.cancelable) e.preventDefault();
      // Widerstand: der Weg wächst langsamer als der Finger, je weiter, desto zäher
      const raw = Math.max(0, dy - 8);
      set(Math.min(130, raw < 100 ? raw * 0.6 : 60 + (raw - 100) * 0.25), false);
    };
    const onEnd = () => {
      const s = st.current;
      st.current = null;
      if (!s?.active) return;
      if (pullRef.current >= PULL_AT) {
        busyRef.current = true; setBusy(true); set(56, true);
        navigator.vibrate?.(8);
        void Promise.all([cb.current().catch(() => undefined), new Promise((r) => setTimeout(r, 650))]).finally(() => {
          busyRef.current = false; setBusy(false); set(0, true);
        });
      } else set(0, true);
    };
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
      const m = main();
      if (m) { m.style.translate = ''; m.style.transition = ''; }
    };
  }, [enabled]);
  return { pull, busy };
}

/** Zählt, wie oft sich `value` nach dem ersten Anzeigen geändert hat – für kurze Rückmelde-Animationen (nicht beim Laden). */
export function useChangeTick(value: unknown): number {
  const first = useRef(true);
  const prev = useRef(value);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (first.current) { first.current = false; prev.current = value; return; }
    if (!Object.is(prev.current, value)) { prev.current = value; setTick((t) => t + 1); }
  }, [value]);
  return tick;
}
