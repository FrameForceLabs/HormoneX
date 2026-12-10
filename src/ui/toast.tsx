import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';
import { ExtLink } from '../features/connect/ExtLink';

/** Ein Link in einem Hinweis, z. B. „An Apple Health senden“ (öffnet einen Kurzbefehl) */
export interface ToastLink { label: string; href: string; onOpen?: () => void }
interface ToastItem { id: number; text: string; undo?: () => Promise<void> | void; error?: boolean; link?: ToastLink }
interface ToastApi { show: (text: string, opts?: { undo?: () => Promise<void> | void; error?: boolean; ms?: number; link?: ToastLink }) => void }
const Ctx = createContext<ToastApi>({ show: () => {} });
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const remove = useCallback((id: number) => setItems((x) => x.filter((t) => t.id !== id)), []);
  const show = useCallback<ToastApi['show']>((text, opts) => {
    const id = ++seq.current;
    setItems((x) => [...x.slice(-2), { id, text, undo: opts?.undo, error: opts?.error, link: opts?.link }]);
    window.setTimeout(() => remove(id), opts?.ms ?? (opts?.undo || opts?.link ? 8000 : 3200));
  }, [remove]);
  return (
    <Ctx.Provider value={{ show }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={'toast' + (t.error ? ' error' : '')}>
            {t.error ? <Icon name="alert" className="danger" /> : <span className="toast-dot" aria-hidden="true" />}
            <span className="grow">{t.text}</span>
            {t.link ? (
              <ExtLink href={t.link.href} className="btn ghost sm" onOpen={() => { remove(t.id); t.link?.onOpen?.(); }}>
                <Icon name="upload" size={18} /> {t.link.label}
              </ExtLink>
            ) : null}
            {t.undo ? (
              <button className="btn ghost sm" onClick={async () => { remove(t.id); await t.undo?.(); }}>
                <Icon name="undo" size={18} /> Rückgängig
              </button>
            ) : t.link ? null : (
              <button className="icon-btn" aria-label="Hinweis schließen" onClick={() => remove(t.id)}><Icon name="close" size={18} /></button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
