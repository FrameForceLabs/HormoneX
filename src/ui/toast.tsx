import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

interface ToastItem { id: number; text: string; undo?: () => Promise<void> | void; error?: boolean }
interface ToastApi { show: (text: string, opts?: { undo?: () => Promise<void> | void; error?: boolean; ms?: number }) => void }
const Ctx = createContext<ToastApi>({ show: () => {} });
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const remove = useCallback((id: number) => setItems((x) => x.filter((t) => t.id !== id)), []);
  const show = useCallback<ToastApi['show']>((text, opts) => {
    const id = ++seq.current;
    setItems((x) => [...x.slice(-2), { id, text, undo: opts?.undo, error: opts?.error }]);
    window.setTimeout(() => remove(id), opts?.ms ?? (opts?.undo ? 6000 : 3200));
  }, [remove]);
  return (
    <Ctx.Provider value={{ show }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="toast">
            {t.error ? <Icon name="alert" className="danger" /> : null}
            <span className="grow">{t.text}</span>
            {t.undo ? (
              <button className="btn ghost sm" onClick={async () => { remove(t.id); await t.undo?.(); }}>
                <Icon name="undo" size={18} /> Rückgängig
              </button>
            ) : (
              <button className="icon-btn" aria-label="Hinweis schließen" onClick={() => remove(t.id)}><Icon name="close" size={18} /></button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
