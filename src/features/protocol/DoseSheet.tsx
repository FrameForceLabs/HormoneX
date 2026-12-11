import { useState } from 'react';
import { Sheet } from '../../ui/Sheet';
import { Icon } from '../../ui/Icon';
import { NumField, TimeField } from '../../ui/fields';
import { StatusTag } from '../../ui/common';
import { useToast } from '../../ui/toast';
import type { DayItem } from '../../lib/schedule';
import { SLOTS, SLOT_LABEL, ROUTE_SHORT, isInjection, type Slot } from '../../db/types';
import { moveSlot, setAmount, setSite, setStatus, setTime, snapshotDose } from '../../db/actions';
import { fmtNum } from '../../lib/num';
import { fmtWdShort } from '../../lib/date';
import { BodyMap, lastUseBySite } from './BodyMap';
import { SITE_BY_ID } from '../../data/sites';
import { useProtocol } from './data';
import { useGuard, useToday } from '../../lib/hooks';
import { db } from '../../db/db';

/** Aktionen für genau EINE Einnahme. Ändern betrifft nur diese Dosis, nicht den ganzen Tag. */
export function DoseSheet({ item, onClose }: { item: DayItem; onClose: () => void }) {
  const toast = useToast();
  const today = useToday();
  const { doses } = useProtocol();
  const [mode, setMode] = useState<'main' | 'site'>('main');
  const [time, setTimeVal] = useState(item.time ?? '');
  const [amount, setAmountVal] = useState<number | null>(item.amount);
  // Gewählte, noch nicht gespeicherte Stelle: Antippen zoomt und markiert, „Speichern“ übernimmt sie
  const [pending, setPending] = useState<string | null>(item.site ?? null);

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    const undo = await snapshotDose(item);
    await fn();
    toast.show(msg, { undo });
    onClose();
  };
  const [run, busy] = useGuard(async (fn: () => Promise<unknown>, msg: string) => act(fn, msg));
  const lastUse = lastUseBySite(doses);

  if (mode === 'site') {
    const chosen = pending ? SITE_BY_ID.get(pending) : undefined;
    return (
      <Sheet title="Injektionsstelle" onClose={onClose} footer={<>
        <button className="btn" onClick={() => { setPending(item.site ?? null); setMode('main'); }}>Zurück</button>
        {item.site ? <button className="btn" disabled={busy} onClick={() => void run(() => setSite(item, null), 'Stelle entfernt')}>Entfernen</button> : null}
        <button className="btn primary" disabled={busy || !chosen || chosen.id === item.site}
          onClick={() => { if (chosen) void run(() => setSite(item, chosen.id), `Stelle: ${chosen.label}`); }}>Speichern</button>
      </>}>
        <p className="small muted" style={{ marginBottom: 12 }}>Nur Dokumentation. HormoneX schlägt keine Stelle vor.</p>
        <BodyMap lastUse={lastUse} today={today} selected={pending} onSelect={(s) => setPending(pending === s.id ? null : s.id)} />
      </Sheet>
    );
  }

  return (
    <Sheet title={item.name} onClose={onClose}>
      <div className="stack">
        <div className="row between">
          <div>
            <div className="mid num">{fmtNum(item.amount, 3)} {item.unit}</div>
            <div className="small muted">{fmtWdShort(item.date)} · {SLOT_LABEL[item.slot]}{item.time ? ` · ${item.time} Uhr` : ''} · {ROUTE_SHORT[item.route]}{item.extra ? ' · Einzeldosis' : ''}</div>
          </div>
          <StatusTag s={item.display} />
        </div>
        {item.display === 'unconfirmed' ? (
          <div className="notice warn"><Icon name="question" className="warn" /><span>Diese Einnahme wurde nicht bestätigt und zählt nicht als genommen.</span></div>
        ) : null}
        <div className="btn-row">
          <button className="btn primary" disabled={busy || item.status === 'taken'} onClick={() => void run(() => setStatus(item, 'taken', time ? { time } : {}), `${item.name}: genommen`)}>
            <Icon name="check" /> Genommen
          </button>
          <button className="btn" disabled={busy || item.status === 'skipped'} onClick={() => void run(() => setStatus(item, 'skipped'), `${item.name}: ausgelassen`)}>
            <Icon name="skip" /> Auslassen
          </button>
        </div>
        {item.status !== 'open' ? (
          <button className="btn ghost" disabled={busy} onClick={() => void run(() => setStatus(item, 'open'), 'Wieder offen')}>Auf „offen“ zurücksetzen</button>
        ) : null}

        <hr className="divider" />
        <div className="field">
          <span className="label">Auf andere Tageszeit schieben</span>
          <div className="chips">
            {SLOTS.map((s: Slot) => (
              <button key={s} className="chip" aria-pressed={item.slot === s} disabled={busy} onClick={() => { if (s !== item.slot) void run(() => moveSlot(item, s), `Verschoben: ${SLOT_LABEL[s]}`); }}>{SLOT_LABEL[s]}</button>
            ))}
          </div>
        </div>
        <div className="form-row" style={{ alignItems: 'end' }}>
          <TimeField label="Uhrzeit" value={time} optional onChange={setTimeVal} />
          <button className="btn" disabled={busy || time === (item.time ?? '')} onClick={() => void run(() => setTime(item, time || null), time ? `Uhrzeit: ${time}` : 'Uhrzeit entfernt')}>Uhrzeit speichern</button>
        </div>
        <div className="form-row" style={{ alignItems: 'end' }}>
          <NumField label={`Menge nur für diese Einnahme`} unit={item.unit} value={amount} onChange={setAmountVal} decimals={3} />
          <button className="btn" disabled={busy || amount === null || !(amount > 0) || amount === item.amount} onClick={() => void run(() => setAmount(item, amount!), 'Menge geändert (nur diese Einnahme)')}>Menge speichern</button>
        </div>
        {isInjection(item.route) ? (
          <button className="li card" style={{ padding: '10px 14px' }} onClick={() => setMode('site')}>
            <Icon name="health" className="silver" />
            <div className="li-main"><div className="li-title">Injektionsstelle</div><div className="li-sub">{item.site ? SITE_BY_ID.get(item.site)?.label ?? item.site : 'nicht dokumentiert'}</div></div>
            <Icon name="chevR" size={18} className="muted" />
          </button>
        ) : null}
        {item.extra && item.stored ? (
          <button className="btn danger" onClick={async () => {
            const s = item.stored!;
            await db.doses.delete(s.id);
            toast.show('Einzeldosis gelöscht', { undo: async () => { await db.doses.put(s); } });
            onClose();
          }}><Icon name="trash" /> Einzeldosis löschen</button>
        ) : null}
      </div>
    </Sheet>
  );
}
