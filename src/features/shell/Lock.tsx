import { useCallback, useEffect, useRef, useState } from 'react';
import type { Settings } from '../../db/types';
import { hashPin } from '../../lib/crypto';
import { Icon } from '../../ui/Icon';
import { Confirm } from '../../ui/Sheet';
import { db } from '../../db/db';

/** App-Sperre als Sichtschutz. Die Daten selbst werden dadurch NICHT verschlüsselt. */
export function useLock(settings: Settings | null) {
  const hasPin = !!settings?.pin;
  const [locked, setLocked] = useState(hasPin);
  const hiddenAt = useRef<number | null>(null);
  const after = (settings?.lockAfterMin ?? 1) * 60_000;
  useEffect(() => { if (!hasPin) setLocked(false); }, [hasPin]);
  useEffect(() => {
    if (!hasPin) return;
    const onVis = () => {
      if (document.visibilityState === 'hidden') hiddenAt.current = Date.now();
      else if (hiddenAt.current !== null && Date.now() - hiddenAt.current >= after) setLocked(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [hasPin, after]);
  const unlock = useCallback(() => setLocked(false), []);
  return { locked, unlock };
}

export function LockScreen({ pin, onUnlock }: { pin: { hash: string; salt: string; len?: number }; onUnlock: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [reset, setReset] = useState(false);
  const check = async (c: string) => {
    const h = await hashPin(c, pin.salt);
    if (h.hash === pin.hash) onUnlock();
    else { setError('PIN stimmt nicht. Bitte erneut eingeben.'); setCode(''); }
  };
  const press = (d: string) => {
    setError(null);
    const next = (code + d).slice(0, 8);
    setCode(next);
    if (next.length >= 4 && next.length === pinLength(pin)) void check(next);
  };
  return (
    <div className="fullscreen">
      <div className="inner" style={{ alignItems: 'stretch' }}>
        <div className="stack tight" style={{ alignItems: 'center', textAlign: 'center' }}>
          <Icon name="lock" size={32} className="silver" />
          <h1>HormoneX ist gesperrt</h1>
          <p className="muted small">PIN eingeben. Die Sperre ist ein Sichtschutz; die Daten selbst sind dadurch nicht verschlüsselt.</p>
        </div>
        <div className="pin-dots" aria-label={`${code.length} Ziffern eingegeben`}>
          {Array.from({ length: pinLength(pin) }, (_, i) => <i key={i} className={i < code.length ? 'on' : ''} />)}
        </div>
        {error ? <p className="danger small" role="alert" style={{ textAlign: 'center' }}>{error}</p> : null}
        <div className="pin-pad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button key={d} onClick={() => press(d)}>{d}</button>)}
          <button aria-label="Löschen" onClick={() => setCode(code.slice(0, -1))}><Icon name="chevL" /></button>
          <button onClick={() => press('0')}>0</button>
          <span />
        </div>
        <button className="btn ghost" onClick={() => setReset(true)}>PIN vergessen?</button>
      </div>
      {reset ? (
        <Confirm title="PIN vergessen" danger confirmLabel="Alle Daten löschen"
          text={<>Ohne PIN lässt sich die Sperre nur aufheben, indem alle HormoneX-Daten in diesem Browser gelöscht werden. Wenn du ein Backup hast, kannst du es danach wieder einspielen.</>}
          onConfirm={async () => { await db.delete(); localStorage.clear(); location.reload(); }} onClose={() => setReset(false)} />
      ) : null}
    </div>
  );
}

function pinLength(pin: { len?: number }): number {
  return pin.len ?? 4;
}
