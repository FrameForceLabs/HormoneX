import { createContext, useContext, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../db/db';
import { BODY_LABEL, type BodyValue } from '../../db/types';
import { Sheet } from '../../ui/Sheet';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/toast';
import { useSettings } from '../../lib/hooks';
import { fmtBody } from '../../lib/body';
import { fmtWdShort } from '../../lib/date';
import { SHORTCUT_NAMES, healthState, isWriteType, sendUrl, type HealthState } from '../../lib/health/shortcuts';
import { isAppleMobile } from '../../lib/health/apps';
import { ExtLink } from './ExtLink';

/**
 * Senden an Apple Health über einen Kurzbefehl. Ob der Kurzbefehl wirklich durchlief, kann eine Website
 * nicht erfahren – deshalb fragt HormoneX danach. Erst nach „Ja“ gilt der Wert als in Apple Health.
 */
const Ctx = createContext<{ ask: (v: BodyValue) => void }>({ ask: () => {} });
export const useHealthSend = () => useContext(Ctx);

export function HealthSendProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<BodyValue | null>(null);
  const [busy, setBusy] = useState(false);
  const s = useSettings();
  const toast = useToast();
  const confirm = async () => {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await db.body.update(pending.id, { hkAt: Date.now() });
      toast.show(`${BODY_LABEL[pending.type]} als in Apple Health eingetragen markiert`);
      setPending(null);
    } finally { setBusy(false); }
  };
  return (
    <Ctx.Provider value={{ ask: setPending }}>
      {children}
      {pending && isWriteType(pending.type) ? (
        <Sheet title="In Apple Health angekommen?" onClose={() => setPending(null)} footer={<>
          <button className="btn" onClick={() => setPending(null)}>Noch nicht</button>
          <button className="btn primary" disabled={busy} onClick={() => void confirm()}><Icon name="check" size={18} /> Ja, ist eingetragen</button>
        </>}>
          <div className="stack">
            <p className="silver">{BODY_LABEL[pending.type]} {fmtBody(pending.type, pending.value, pending.value2, s)} vom {fmtWdShort(pending.date)}{pending.time ? ` · ${pending.time}` : ''} wurde an den Kurzbefehl „{SHORTCUT_NAMES[pending.type]}“ übergeben.</p>
            <p className="small muted">Lief der Kurzbefehl ohne Fehlermeldung durch, steht der Wert jetzt in Apple Health. Bestätige erst dann – so bleibt sichtbar, was wirklich angekommen ist.</p>
          </div>
        </Sheet>
      ) : null}
    </Ctx.Provider>
  );
}

/** Kann dieser Wert von diesem Gerät gesendet werden? (Typ passt, Kurzbefehl eingerichtet, iPhone/iPad, nicht aus Health) */
export function useCanSend(v: Pick<BodyValue, 'type' | 'source'> | null): boolean {
  const s = useSettings();
  return !!v && isWriteType(v.type) && v.source !== 'health' && s.health.setup[v.type] && isAppleMobile();
}

export function SendToHealth({ value, className, label }: { value: BodyValue; className?: string; label?: string }) {
  const { ask } = useHealthSend();
  const url = sendUrl(value);
  if (!url) return null;
  return (
    <ExtLink href={url} className={className ?? 'btn'} onOpen={() => ask(value)}>
      <Icon name="upload" size={18} /> {label ?? 'An Apple Health senden'}
    </ExtLink>
  );
}

const STATE_UI: Record<Exclude<HealthState, null>, { cls: string; icon: 'check' | 'clock' | 'download'; text: string }> = {
  imported: { cls: 'status', icon: 'download', text: 'aus Apple Health' },
  sent: { cls: 'status taken', icon: 'check', text: 'in Apple Health' },
  open: { cls: 'status open', icon: 'clock', text: 'nicht in Apple Health' }
};
/** Status immer als Symbol plus Wort */
export function HealthTag({ v }: { v: Pick<BodyValue, 'type' | 'source' | 'hkAt'> }) {
  const st = healthState(v);
  if (!st) return null;
  const ui = STATE_UI[st];
  return <span className={ui.cls}><Icon name={ui.icon} size={15} stroke={2.2} />{ui.text}</span>;
}

/** Block im Formular eines vorhandenen Körperwerts */
export function HealthBlock({ v }: { v: BodyValue }) {
  const s = useSettings();
  const canSend = useCanSend(v);
  const st = healthState(v);
  if (!st) return null;
  if (st === 'imported') {
    return <p className="xs muted">Aus Apple Health übernommen{v.sourceApp ? ` (dort eingetragen von ${v.sourceApp})` : ''}. Änderungen hier wirken nicht auf Apple Health.</p>;
  }
  const type = v.type as 'weight' | 'bp' | 'glucose';
  return (
    <div className="card stack tight">
      <div className="row between"><span className="caps">Apple Health</span><HealthTag v={v} /></div>
      {st === 'sent' ? <p className="xs muted">Änderungen hier ändern den Eintrag in Apple Health nicht. Nach einer Änderung kannst du den Wert erneut senden; den alten Eintrag bitte in Apple Health löschen.</p> : null}
      {st === 'open' && canSend ? <SendToHealth value={v} /> : null}
      {st === 'open' && !canSend ? (
        <p className="xs muted">{!isAppleMobile() ? 'Senden an Apple Health geht nur auf iPhone und iPad.' : !s.health.setup[type] ? <>Zum Senden den Kurzbefehl „{SHORTCUT_NAMES[type]}“ einrichten: <Link to="/verbindungen">Apple Health & Apps</Link>.</> : null}</p>
      ) : null}
    </div>
  );
}
