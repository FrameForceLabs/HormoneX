import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { useDragDismiss } from './gestures';

/** Unteres Blatt (Handy) bzw. Dialog (Desktop). Tastatur verdeckt weder Feld noch Speichern. */
export function Sheet({ title, onClose, children, footer, labelledBy }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; labelledBy?: string }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Griff und Kopfzeile nach unten ziehen schließt das Blatt (wie in iOS)
  const drag = useDragDismiss(ref, backdrop, () => closeRef.current());

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const first = el?.querySelector<HTMLElement>('input:not([type=hidden]):not([disabled]), select, textarea, button.sheet-focus');
    // Fokus erst setzen, wenn das Blatt steht (verhindert Springen) – aber nie einem Feld wegnehmen, das schon gewählt ist
    const t = window.setTimeout(() => {
      const cur = document.activeElement;
      if (el && cur && cur !== el && el.contains(cur)) return;
      if (first && window.matchMedia('(min-width: 720px)').matches) first.focus(); else el?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); }
      if (e.key === 'Tab' && el) {
        const f = [...el.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter((n) => n.offsetParent !== null);
        if (!f.length) return;
        const a = f[0]!; const z = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearTimeout(t);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      prev?.focus?.();
    };
  }, []);

  // fokussiertes Feld über der Tastatur halten
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onFocus = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      if (target.matches('input, textarea, select')) window.setTimeout(() => target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 260);
    };
    el.addEventListener('focusin', onFocus);
    return () => el.removeEventListener('focusin', onFocus);
  }, []);

  return createPortal(
    <>
      <div className="backdrop" ref={backdrop} onClick={() => onClose()} />
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={labelledBy ?? id} ref={ref} tabIndex={-1}>
        <div className="sheet-drag" {...drag}>
          <div className="sheet-grip" />
          <div className="sheet-head">
            <h2 id={id}>{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Schließen"><Icon name="close" /></button>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
        {footer ? <div className="sheet-foot">{footer}</div> : null}
      </div>
    </>,
    document.body
  );
}

/** Bestätigungsdialog */
export function Confirm({ title, text, confirmLabel, danger, onConfirm, onClose }: { title: string; text: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => void | Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title={title} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Abbrechen</button>
      <button className={'btn ' + (danger ? 'danger' : 'primary')} disabled={busy} onClick={async () => { if (busy) return; setBusy(true); try { await onConfirm(); } finally { setBusy(false); } onClose(); }}>{confirmLabel}</button>
    </>}>
      <div className="silver">{text}</div>
    </Sheet>
  );
}
