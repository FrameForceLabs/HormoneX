import { useState } from 'react';
import { z } from 'zod';
import { Sheet } from '../../ui/Sheet';
import { DateField, NumField, ScaleInput, SelectField, TextArea, TimeField } from '../../ui/fields';
import { useToast } from '../../ui/toast';
import { useDraft, useGuard, useSettings, useToday } from '../../lib/hooks';
import { uid } from '../../lib/id';
import { db } from '../../db/db';
import { BF_METHODS, BODY_LABEL, type BodyType, type BodyValue, type CheckIn, type Scale5 } from '../../db/types';
import { cmToDisplay, displayToCm, displayToKg, kgToDisplay } from '../../lib/display';
import { localTime } from '../../lib/date';
import { round } from '../../lib/num';
import { ERECTION, ER_WORDS, SCALES, SIDE_EFFECTS, SIDE_WORDS } from '../../data/scales';
import { Icon } from '../../ui/Icon';

const LIMITS: Record<BodyType, [number, number]> = {
  weight: [20, 400], bodyfat: [2, 70], waist: [20, 250], chest: [30, 250], arm: [10, 100], thigh: [20, 150], calf: [15, 90], hips: [30, 250], neck: [15, 80], shoulders: [50, 250],
  bp: [60, 260], rhr: [25, 220], sleep: [0, 24], steps: [0, 150000]
};

export function unitFor(type: BodyType, units: { weight: string; length: string }): string {
  if (type === 'weight') return units.weight;
  if (type === 'bodyfat') return '%';
  if (type === 'bp') return 'mmHg';
  if (type === 'rhr') return 'bpm';
  if (type === 'sleep') return 'h';
  if (type === 'steps') return 'Schritte';
  return units.length;
}

/** Ein Formular für alle Körperwerte. Gespeichert wird kanonisch (kg, cm). */
export function BodyValueForm({ type, existing, onClose }: { type: BodyType; existing?: BodyValue; onClose: () => void }) {
  const s = useSettings();
  const today = useToday();
  const toast = useToast();
  const toDisp = (v: number) => (type === 'weight' ? kgToDisplay(v, s) : ['waist', 'chest', 'arm', 'thigh', 'calf', 'hips', 'neck', 'shoulders'].includes(type) ? cmToDisplay(v, s) : v);
  const fromDisp = (v: number) => (type === 'weight' ? displayToKg(v, s) : ['waist', 'chest', 'arm', 'thigh', 'calf', 'hips', 'neck', 'shoulders'].includes(type) ? displayToCm(v, s) : v);
  const [d, setD, clearDraft] = useDraft(existing ? null : 'body-' + type, () => ({
    id: existing?.id ?? uid(), date: existing?.date ?? today, time: existing?.time ?? localTime(),
    value: existing ? round(toDisp(existing.value), 2) : (null as number | null), value2: existing?.value2 ?? (null as number | null),
    method: existing?.method ?? (type === 'bodyfat' ? 'BIA-Waage' : ''), note: existing?.note ?? ''
  }));
  const [err, setErr] = useState<Record<string, string>>({});
  const unit = unitFor(type, s.units);
  const [lo, hi] = LIMITS[type];

  const [save, busy] = useGuard(async () => {
    const e: Record<string, string> = {};
    const canon = d.value === null ? null : fromDisp(d.value);
    const schema = z.number().min(lo).max(hi);
    if (canon === null) e.value = 'Bitte einen Wert eingeben.';
    else if (!schema.safeParse(canon).success) e.value = `Bitte einen Wert zwischen ${round(toDisp(lo), 0)} und ${round(toDisp(hi), 0)} ${unit} eingeben.`;
    if (type === 'bp') {
      if (d.value2 === null) e.value2 = 'Bitte den unteren Wert eingeben.';
      else if (d.value2 < 30 || d.value2 > 160) e.value2 = 'Bitte einen Wert zwischen 30 und 160 mmHg eingeben.';
      else if (d.value !== null && d.value2 >= d.value) e.value2 = 'Der untere Wert muss kleiner als der obere sein.';
    }
    setErr(e);
    if (Object.keys(e).length) return;
    const row: BodyValue = { id: d.id, type, date: d.date, time: d.time || null, value: type === 'steps' ? Math.round(canon!) : canon!, value2: type === 'bp' ? d.value2 : null, method: d.method || undefined, note: d.note || undefined, createdAt: existing?.createdAt ?? Date.now() };
    await db.body.put(row);
    clearDraft();
    toast.show(`${BODY_LABEL[type]} gespeichert`);
    onClose();
  });

  const remove = async () => {
    if (!existing) return;
    const row = existing;
    await db.body.delete(row.id);
    toast.show(`${BODY_LABEL[type]} gelöscht`, { undo: async () => { await db.body.put(row); } });
    onClose();
  };

  return (
    <Sheet title={`${BODY_LABEL[type]}${existing ? ' bearbeiten' : ''}`} onClose={onClose} footer={<>
      {existing ? <button className="btn danger" onClick={() => void remove()}><Icon name="trash" /> Löschen</button> : <button className="btn" onClick={() => { clearDraft(); onClose(); }}>Abbrechen</button>}
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack">
        {type === 'bp' ? (
          <div className="form-row">
            <NumField label="Oberer Wert (systolisch)" unit="mmHg" value={d.value} onChange={(value) => setD({ ...d, value })} integer decimals={0} error={err.value} />
            <NumField label="Unterer Wert (diastolisch)" unit="mmHg" value={d.value2} onChange={(value2) => setD({ ...d, value2 })} integer decimals={0} error={err.value2} />
          </div>
        ) : (
          <NumField label={BODY_LABEL[type]} unit={unit} value={d.value} onChange={(value) => setD({ ...d, value })} decimals={type === 'steps' ? 0 : 2} integer={type === 'steps'} error={err.value} />
        )}
        {type === 'bodyfat' ? (
          <SelectField label="Messmethode" value={d.method} onChange={(method) => setD({ ...d, method })} options={BF_METHODS.map((m) => ({ value: m, label: m }))} hint="Verschiedene Methoden sind nicht direkt vergleichbar." />
        ) : null}
        <div className="form-row">
          <DateField label="Datum" value={d.date} onChange={(date) => setD({ ...d, date })} max={today} />
          <TimeField label="Uhrzeit" value={d.time} optional onChange={(time) => setD({ ...d, time })} />
        </div>
        <TextArea label="Notiz (optional)" value={d.note} onChange={(note) => setD({ ...d, note })} />
      </div>
    </Sheet>
  );
}

/** Check-in. "Nicht erfasst" bleibt null und zählt nie als 0. */
export function CheckInForm({ existing, onClose }: { existing?: CheckIn; onClose: () => void }) {
  const s = useSettings();
  const today = useToday();
  const toast = useToast();
  const [d, setD, clearDraft] = useDraft<CheckIn>(existing ? null : 'checkin', () => existing ?? { id: uid(), date: today, time: localTime(), createdAt: Date.now() });
  const [save, busy] = useGuard(async () => {
    const hasAny = [...SCALES.map((x) => d[x.key]), ...SIDE_EFFECTS.map((x) => d[x.key]), ...ERECTION.map((x) => d[x.key])].some((v) => v !== null && v !== undefined) || !!d.note;
    if (!hasAny) { toast.show('Bitte mindestens einen Wert wählen oder eine Notiz eintragen.', { error: true }); return; }
    await db.checkins.put({ ...d });
    clearDraft();
    toast.show('Check-in gespeichert');
    onClose();
  });
  return (
    <Sheet title={existing ? 'Check-in bearbeiten' : 'Check-in'} onClose={onClose} footer={<>
      {existing ? <button className="btn danger" onClick={async () => { const row = existing; await db.checkins.delete(row.id); toast.show('Check-in gelöscht', { undo: async () => { await db.checkins.put(row); } }); onClose(); }}><Icon name="trash" /> Löschen</button>
        : <button className="btn" onClick={() => { clearDraft(); onClose(); }}>Abbrechen</button>}
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack loose">
        <div className="form-row">
          <DateField label="Datum" value={d.date} onChange={(date) => setD({ ...d, date })} max={today} />
          <TimeField label="Uhrzeit" value={d.time ?? ''} optional onChange={(time) => setD({ ...d, time })} />
        </div>
        <p className="small muted">Nur ausfüllen, was du erfassen möchtest. Leere Skalen zählen als „nicht erfasst“, nicht als 0. Erneutes Tippen hebt eine Auswahl auf.</p>
        {SCALES.map((sc) => <ScaleInput key={sc.key} label={sc.label} words={sc.words} value={d[sc.key]} onChange={(v) => setD({ ...d, [sc.key]: v as Scale5 | null })} />)}
        {s.checkinExtras.sideEffects ? (
          <div className="stack">
            <h3>Nebenwirkungen</h3>
            {SIDE_EFFECTS.map((x) => <ScaleInput key={x.key} label={x.label} words={SIDE_WORDS} start={0} value={d[x.key]} onChange={(v) => setD({ ...d, [x.key]: v })} />)}
          </div>
        ) : null}
        {s.checkinExtras.erection ? (
          <div className="stack">
            <h3>Erektionen</h3>
            {ERECTION.map((x) => <ScaleInput key={x.key} label={x.label} words={ER_WORDS} start={0} value={d[x.key]} onChange={(v) => setD({ ...d, [x.key]: v })} />)}
          </div>
        ) : null}
        <TextArea label="Notiz (optional)" value={d.note ?? ''} onChange={(note) => setD({ ...d, note })} />
      </div>
    </Sheet>
  );
}
