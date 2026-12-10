import { useMemo, useState } from 'react';
import { Sheet } from '../../ui/Sheet';
import { DateField, Field, NumField, NumberInput, Segmented, SelectField, TextArea, TextField, TimeField } from '../../ui/fields';
import { useToast } from '../../ui/toast';
import { useDraft, useGuard, useSettings, useToday } from '../../lib/hooks';
import { uid } from '../../lib/id';
import { db } from '../../db/db';
import { createEntry, saveExtraDose } from '../../db/actions';
import {
  CONC_UNITS, DOSE_UNITS, PHASE_TYPES, ROUTES, ROUTE_LABEL, SLOTS, SLOT_LABEL, isInjection,
  type ConcUnit, type DoseUnit, type Entry, type EntryKind, type EntryVersion, type Frequency, type Phase, type PhaseType, type Route, type Slot, type Stack
} from '../../db/types';
import { CATALOG } from '../../data/substances';
import { concSchema, entrySchema, firstError, phaseSchema, versionSchema } from './schemas';
import { ISO_WD_SHORT, localTime } from '../../lib/date';
import { perWeekDays, versionAt } from '../../lib/schedule';
import { BodyMap, lastUseBySite } from './BodyMap';
import { useProtocol } from './data';
import { Icon } from '../../ui/Icon';

/* ---------- Frequenz ---------- */
export function FrequencyEditor({ value, onChange, anchorDefault, error }: { value: Frequency; onChange: (f: Frequency) => void; anchorDefault: string; error?: string }) {
  return (
    <div className="stack tight">
      <SelectField label="Frequenz" value={value.type} onChange={(t) => {
        if (t === 'daily') onChange({ type: 'daily' });
        if (t === 'everyN') onChange({ type: 'everyN', n: 3, anchor: anchorDefault });
        if (t === 'weekdays') onChange({ type: 'weekdays', days: [1, 4] });
        if (t === 'perWeek') onChange({ type: 'perWeek', n: 2 });
      }} options={[
        { value: 'daily', label: 'täglich' }, { value: 'everyN', label: 'alle X Tage' },
        { value: 'weekdays', label: 'an bestimmten Wochentagen' }, { value: 'perWeek', label: 'X-mal pro Woche' }
      ]} />
      {value.type === 'everyN' ? (
        <div className="form-row">
          <Field label="Alle … Tage"><NumberInput value={value.n} integer decimals={0} unit="Tage" ariaLabel="Abstand in Tagen" onChange={(n) => onChange({ ...value, n: n ?? 0 })} /></Field>
          <DateField label="Erster Tag des Rhythmus" value={value.anchor} onChange={(anchor) => onChange({ ...value, anchor })} />
        </div>
      ) : null}
      {value.type === 'weekdays' ? (
        <div className="chips" role="group" aria-label="Wochentage">
          {ISO_WD_SHORT.map((w, i) => {
            const d = i + 1; const on = value.days.includes(d);
            return <button key={w} type="button" className="chip" aria-pressed={on} onClick={() => onChange({ ...value, days: on ? value.days.filter((x) => x !== d) : [...value.days, d].sort() })}>{w}</button>;
          })}
        </div>
      ) : null}
      {value.type === 'perWeek' ? (
        <Field label="Wie oft pro Woche?" hint={`Gleichmäßig verteilt: ${perWeekDays(value.n || 1).map((d) => ISO_WD_SHORT[d - 1]).join(', ')}. Für feste Tage „bestimmte Wochentage“ wählen.`}>
          <NumberInput value={value.n} integer decimals={0} unit="× / Woche" ariaLabel="Anzahl pro Woche" onChange={(n) => onChange({ ...value, n: n ?? 0 })} />
        </Field>
      ) : null}
      {error ? <span className="err small danger" role="alert">{error}</span> : null}
    </div>
  );
}

export function SlotPicker({ value, onChange, error }: { value: Slot[]; onChange: (s: Slot[]) => void; error?: string }) {
  return (
    <div className="field">
      <span className="label">Tageszeit</span>
      <div className="chips" role="group" aria-label="Tageszeit">
        {SLOTS.map((s) => {
          const on = value.includes(s);
          return <button key={s} type="button" className="chip" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== s) : SLOTS.filter((x) => x === s || value.includes(x)))}>{SLOT_LABEL[s]}</button>;
        })}
      </div>
      {error ? <span className="err" role="alert">{error}</span> : <span className="hint">Mehrere Tageszeiten = mehrere Einnahmen pro Tag.</span>}
    </div>
  );
}

/* ---------- Neuer Eintrag ---------- */
interface EntryDraft {
  id: string; versionId: string; name: string; abbr: string; kind: EntryKind; category: string; route: Route;
  dose: number | null; unit: DoseUnit; frequency: Frequency; slots: Slot[]; startDate: string; phaseId: string; note: string;
  concentration?: number | null; concUnit?: ConcUnit; volumeMl?: number | null;
}

/** Felder nur für Injektionen: Konzentration laut Etikett und selbst abgelesenes Volumen. Reine Dokumentation, keine Umrechnung. */
export function InjectionDocFields({ unit, conc, concUnit, volume, onConc, onConcUnit, onVolume, errors, showConc = true }: {
  unit: DoseUnit; conc?: number | null; concUnit?: ConcUnit; volume?: number | null; showConc?: boolean;
  onConc?: (v: number | null) => void; onConcUnit?: (u: ConcUnit) => void; onVolume: (v: number | null) => void; errors: Record<string, string>;
}) {
  return (
    <div className="doc-fields">
      <div className="caps">Dokumentation (optional)</div>
      {showConc && onConc && onConcUnit ? (
        <div className="form-row">
          <NumField label="Konzentration laut Etikett" value={conc ?? null} onChange={onConc} decimals={3} error={errors.concentration} />
          <SelectField label="Einheit der Konzentration" value={concUnit ?? 'mg/ml'} onChange={onConcUnit} options={CONC_UNITS.map((u) => ({ value: u, label: u }))} />
        </div>
      ) : null}
      {unit !== 'ml' ? (
        <NumField label="Volumen je Einnahme" unit="ml" value={volume ?? null} onChange={onVolume} decimals={3} error={errors.volumeMl}
          hint="So, wie du es selbst abliest. HormoneX rechnet nichts um und prüft keine Dosis." />
      ) : <p className="hint small subtle">Die Menge ist in ml angegeben und erscheint so auch auf der Spritze.</p>}
    </div>
  );
}

export function EntryForm({ onClose, onSaved }: { onClose: () => void; onSaved?: (id: string) => void }) {
  const today = useToday();
  const toast = useToast();
  const { phases } = useProtocol();
  const [d, setD, clearDraft] = useDraft<EntryDraft>('entry-new', () => ({
    id: uid(), versionId: uid(), name: '', abbr: '', kind: 'supplement', category: '', route: 'oral', dose: null, unit: 'mg',
    frequency: { type: 'daily' }, slots: ['morgens'], startDate: today, phaseId: '', note: ''
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return CATALOG.filter((c) => c.name.toLowerCase().includes(s) || c.abbr?.toLowerCase().includes(s) || c.category.toLowerCase().includes(s)).slice(0, 8);
  }, [q]);

  const [save, busy] = useGuard(async () => {
    const e = entrySchema.safeParse({ name: d.name, abbr: d.abbr || undefined, kind: d.kind, startDate: d.startDate });
    const freq = d.frequency.type === 'everyN' ? { ...d.frequency, anchor: d.frequency.anchor || d.startDate } : d.frequency;
    const inj = isInjection(d.route);
    const volumeMl = inj && d.unit !== 'ml' ? d.volumeMl ?? null : null;
    const concentration = inj ? d.concentration ?? null : null;
    const v = versionSchema.safeParse({ validFrom: d.startDate, dose: d.dose, unit: d.unit, frequency: freq, slots: d.slots, route: d.route, volumeMl });
    const c = concSchema.safeParse({ concentration, concUnit: concentration ? d.concUnit ?? 'mg/ml' : null });
    const errs = { ...firstError(e), ...firstError(v), ...firstError(c) };
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const now = Date.now();
    const entry: Entry = { id: d.id, name: d.name.trim(), abbr: d.abbr.trim() || undefined, kind: d.kind, category: d.category || undefined, startDate: d.startDate, endDate: null, phaseId: d.phaseId || null, note: d.note || undefined, createdAt: now,
      ...(concentration ? { concentration, concUnit: d.concUnit ?? 'mg/ml' } : {}) };
    const version: EntryVersion = { id: d.versionId, entryId: d.id, validFrom: d.startDate, dose: d.dose!, unit: d.unit, frequency: freq, slots: d.slots, route: d.route, createdAt: now,
      ...(volumeMl ? { volumeMl } : {}) };
    await createEntry(entry, version);
    clearDraft();
    toast.show(`${entry.name} angelegt`);
    onSaved?.(entry.id);
    onClose();
  });

  return (
    <Sheet title="Neuer Eintrag" onClose={onClose} footer={<>
      <button className="btn" onClick={() => { clearDraft(); onClose(); }}>Verwerfen</button>
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack">
        <Segmented label="Art" value={d.kind} onChange={(kind) => setD({ ...d, kind })} options={[{ value: 'supplement', label: 'Supplement' }, { value: 'substanz', label: 'Substanz / Medikament' }]} />
        <div className="field">
          <label htmlFor="cat-q">Aus Liste wählen (optional)</label>
          <input id="cat-q" className="input" placeholder="z. B. Vitamin D3, Test E, hCG" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
          {matches.length ? (
            <ul className="list">
              {matches.map((c) => (
                <li key={c.name}>
                  <button type="button" className="li" onClick={() => { setD({ ...d, name: c.name, abbr: c.abbr ?? '', category: c.category, kind: c.kind, route: c.route }); setQ(''); }}>
                    <div className="li-main"><div className="li-title">{c.name}{c.abbr ? <span className="muted"> · {c.abbr}</span> : null}</div><div className="li-sub">{c.category} · {ROUTE_LABEL[c.route]}</div></div>
                  </button>
                </li>
              ))}
            </ul>
          ) : <span className="hint">Die Liste kennt nur Name, Abkürzung, Kategorie und Anwendungsweg – keine Dosierungen.</span>}
        </div>
        <TextField label="Name" value={d.name} onChange={(name) => setD({ ...d, name })} error={errors.name} maxLength={80} />
        <div className="form-row">
          <TextField label="Abkürzung" value={d.abbr} onChange={(abbr) => setD({ ...d, abbr })} error={errors.abbr} maxLength={16} />
          <SelectField label="Anwendungsweg" value={d.route} onChange={(route) => setD({ ...d, route })} options={ROUTES.map((r) => ({ value: r, label: ROUTE_LABEL[r] }))} />
        </div>
        <div className="form-row">
          <NumField label="Menge je Einnahme" value={d.dose} onChange={(dose) => setD({ ...d, dose })} decimals={3} error={errors.dose} />
          <SelectField label="Einheit" value={d.unit} onChange={(unit) => setD({ ...d, unit })} options={DOSE_UNITS.map((u) => ({ value: u, label: u }))} />
        </div>
        {isInjection(d.route) ? (
          <InjectionDocFields unit={d.unit} conc={d.concentration} concUnit={d.concUnit} volume={d.volumeMl} errors={errors}
            onConc={(concentration) => setD({ ...d, concentration })} onConcUnit={(concUnit) => setD({ ...d, concUnit })} onVolume={(volumeMl) => setD({ ...d, volumeMl })} />
        ) : null}
        <FrequencyEditor value={d.frequency} onChange={(frequency) => setD({ ...d, frequency })} anchorDefault={d.startDate} error={errors.frequency} />
        <SlotPicker value={d.slots} onChange={(slots) => setD({ ...d, slots })} error={errors.slots} />
        <div className="form-row">
          <DateField label="Beginn" value={d.startDate} onChange={(startDate) => setD({ ...d, startDate })} error={errors.startDate || errors.validFrom} />
          <SelectField label="Phase (optional)" value={d.phaseId} onChange={(phaseId) => setD({ ...d, phaseId })} options={[{ value: '', label: 'keine' }, ...phases.map((p) => ({ value: p.id, label: p.name }))]} />
        </div>
        <TextArea label="Notiz (optional)" value={d.note} onChange={(note) => setD({ ...d, note })} />
      </div>
    </Sheet>
  );
}

/* ---------- Änderung ab Datum (neue Version) ---------- */
export function VersionForm({ entry, versions, onClose }: { entry: Entry; versions: EntryVersion[]; onClose: () => void }) {
  const today = useToday();
  const toast = useToast();
  const cur = versionAt(versions, today) ?? versions[versions.length - 1]!;
  const [d, setD, clearDraft] = useDraft('version-' + entry.id, () => ({
    id: uid(), validFrom: today, dose: cur.dose as number | null, unit: cur.unit, frequency: cur.frequency, slots: cur.slots, route: cur.route, note: '',
    volumeMl: (cur.volumeMl ?? null) as number | null
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [save, busy] = useGuard(async () => {
    const volumeMl = isInjection(d.route) && d.unit !== 'ml' ? d.volumeMl ?? null : null;
    const v = versionSchema.safeParse({ validFrom: d.validFrom, dose: d.dose, unit: d.unit, frequency: d.frequency, slots: d.slots, route: d.route, volumeMl });
    const errs = firstError(v);
    if (d.validFrom < entry.startDate) errs.validFrom = 'Das Datum liegt vor dem Beginn des Eintrags.';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    await db.versions.put({ id: d.id, entryId: entry.id, validFrom: d.validFrom, dose: d.dose!, unit: d.unit, frequency: d.frequency, slots: d.slots, route: d.route, note: d.note || undefined, createdAt: Date.now(), ...(volumeMl ? { volumeMl } : {}) });
    clearDraft();
    toast.show('Änderung gespeichert – gilt ab dem gewählten Datum');
    onClose();
  });
  return (
    <Sheet title={`${entry.name}: ändern ab Datum`} onClose={onClose} footer={<>
      <button className="btn" onClick={() => { clearDraft(); onClose(); }}>Abbrechen</button>
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack">
        <p className="small muted">Frühere Tage behalten ihre Werte. Die Änderung erscheint in der Historie.</p>
        <DateField label="Gilt ab" value={d.validFrom} onChange={(validFrom) => setD({ ...d, validFrom })} error={errors.validFrom} min={entry.startDate} />
        <div className="form-row">
          <NumField label="Menge je Einnahme" value={d.dose} onChange={(dose) => setD({ ...d, dose })} decimals={3} error={errors.dose} />
          <SelectField label="Einheit" value={d.unit} onChange={(unit) => setD({ ...d, unit })} options={DOSE_UNITS.map((u) => ({ value: u, label: u }))} />
        </div>
        <FrequencyEditor value={d.frequency} onChange={(frequency) => setD({ ...d, frequency })} anchorDefault={d.validFrom} error={errors.frequency} />
        <SlotPicker value={d.slots} onChange={(slots) => setD({ ...d, slots })} error={errors.slots} />
        <SelectField label="Anwendungsweg" value={d.route} onChange={(route) => setD({ ...d, route })} options={ROUTES.map((r) => ({ value: r, label: ROUTE_LABEL[r] }))} />
        {isInjection(d.route) ? <InjectionDocFields unit={d.unit} showConc={false} volume={d.volumeMl} errors={errors} onVolume={(volumeMl) => setD({ ...d, volumeMl })} /> : null}
        <TextField label="Grund / Notiz (optional)" value={d.note} onChange={(note) => setD({ ...d, note })} />
      </div>
    </Sheet>
  );
}

/* ---------- Phase ---------- */
export function PhaseForm({ phase, onClose }: { phase?: Phase; onClose: () => void }) {
  const today = useToday();
  const toast = useToast();
  const [d, setD] = useState({ id: phase?.id ?? uid(), name: phase?.name ?? '', type: (phase?.type ?? 'TRT') as PhaseType, start: phase?.start ?? today, end: phase?.end ?? '', note: phase?.note ?? '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [save, busy] = useGuard(async () => {
    const r = phaseSchema.safeParse({ name: d.name || d.type, type: d.type, start: d.start, end: d.end || null });
    const errs = firstError(r);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    await db.phases.put({ id: d.id, name: (d.name || d.type).trim(), type: d.type, start: d.start, end: d.end || null, note: d.note || undefined, createdAt: phase?.createdAt ?? Date.now() });
    toast.show(phase ? 'Phase gespeichert' : 'Phase angelegt');
    onClose();
  });
  return (
    <Sheet title={phase ? 'Phase bearbeiten' : 'Neue Phase'} onClose={onClose} footer={<>
      {phase ? <button className="btn danger" onClick={async () => { const p = phase; await db.phases.delete(p.id); toast.show('Phase gelöscht', { undo: async () => { await db.phases.put(p); } }); onClose(); }}>Löschen</button> : <button className="btn" onClick={onClose}>Abbrechen</button>}
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack">
        <div className="field"><span className="label">Typ</span>
          <div className="chips">{PHASE_TYPES.map((t) => <button key={t} type="button" className="chip" aria-pressed={d.type === t} onClick={() => setD({ ...d, type: t })}>{t}</button>)}</div>
        </div>
        <TextField label="Eigener Name" value={d.name} placeholder={d.type} onChange={(name) => setD({ ...d, name })} error={errors.name} maxLength={60} />
        <div className="form-row">
          <DateField label="Start" value={d.start} onChange={(start) => setD({ ...d, start })} error={errors.start} />
          <Field label="Ende (optional)" error={errors.end}>
            <input type="date" className="input" value={d.end} min={d.start} onChange={(e) => setD({ ...d, end: e.target.value })} aria-label="Ende" />
          </Field>
        </div>
        <TextArea label="Notiz (optional)" value={d.note} onChange={(note) => setD({ ...d, note })} />
      </div>
    </Sheet>
  );
}

/* ---------- Einzeldosis ---------- */
export function ExtraDoseForm({ onClose, entryId }: { onClose: () => void; entryId?: string }) {
  const today = useToday();
  const toast = useToast();
  const s = useSettings();
  const { entries, versions, doses } = useProtocol();
  const [d, setD, clearDraft] = useDraft('extra-dose', () => ({ id: uid(), entryId: entryId ?? '', date: today, time: localTime(), amount: null as number | null, site: '' }));
  const [err, setErr] = useState<Record<string, string>>({});
  const entry = entries.find((e) => e.id === d.entryId);
  const v = entry ? versionAt(versions.filter((x) => x.entryId === entry.id), d.date) ?? versions.find((x) => x.entryId === entry.id) : undefined;
  const slotFor = (t: string): Slot => {
    const times = s.slotTimes;
    const order = SLOTS.map((sl) => [sl, times[sl]] as const).sort((a, b) => a[1].localeCompare(b[1]));
    let pick: Slot = order[0]![0];
    for (const [sl, tm] of order) if (t >= tm) pick = sl;
    return pick;
  };
  const [save, busy] = useGuard(async () => {
    const e: Record<string, string> = {};
    if (!entry || !v) e.entryId = 'Bitte einen Eintrag wählen.';
    if (!(d.amount && d.amount > 0)) e.amount = 'Bitte eine Menge größer als 0 eingeben.';
    setErr(e);
    if (Object.keys(e).length || !entry || !v) return;
    await saveExtraDose({ id: d.id, entryId: entry.id, date: d.date, time: d.time || null, slot: slotFor(d.time || '12:00'), status: 'taken', amount: d.amount!, unit: v.unit, route: v.route, site: d.site || null, plannedDate: null, plannedSlot: null });
    clearDraft();
    toast.show(`Einzeldosis ${entry.name} gespeichert`);
    onClose();
  });
  if (!entries.length) {
    return (
      <Sheet title="Einzeldosis" onClose={onClose}>
        <div className="empty"><p>Lege zuerst im Protokoll einen Eintrag an. Danach kannst du hier Einzeldosen außerhalb des Plans erfassen.</p></div>
      </Sheet>
    );
  }
  return (
    <Sheet title="Einzeldosis erfassen" onClose={onClose} footer={<>
      <button className="btn" onClick={() => { clearDraft(); onClose(); }}>Abbrechen</button>
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Als genommen speichern</button>
    </>}>
      <div className="stack">
        <p className="small muted">Außerhalb des Plans, wird sofort als genommen gespeichert.</p>
        <Field label="Eintrag" error={err.entryId}>
          <select className="select" value={d.entryId} onChange={(e) => setD({ ...d, entryId: e.target.value })} aria-label="Eintrag">
            <option value="">Bitte wählen</option>
            {entries.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </Field>
        <div className="form-row">
          <DateField label="Datum" value={d.date} onChange={(date) => setD({ ...d, date })} max={today} />
          <TimeField label="Uhrzeit" value={d.time} onChange={(time) => setD({ ...d, time })} />
        </div>
        <NumField label="Menge" unit={v?.unit} value={d.amount} onChange={(amount) => setD({ ...d, amount })} decimals={3} error={err.amount} />
        {v && isInjection(v.route) ? (
          <div className="field">
            <span className="label">Injektionsstelle (optional)</span>
            <BodyMap lastUse={lastUseBySite(doses)} today={today} selected={d.site} onSelect={(st) => setD({ ...d, site: d.site === st.id ? '' : st.id })} />
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}

/* ---------- Stacks ---------- */
export function StackApply({ stack, onClose }: { stack: Stack; onClose: () => void }) {
  const today = useToday();
  const toast = useToast();
  const [start, setStart] = useState(today);
  const [apply, busy] = useGuard(async () => {
    const now = Date.now();
    await db.transaction('rw', db.entries, db.versions, async () => {
      for (const it of stack.items) {
        const id = uid();
        await db.entries.put({ id, name: it.name, abbr: it.abbr, kind: it.kind, category: it.category, startDate: start, endDate: null, createdAt: now,
          ...(it.concentration ? { concentration: it.concentration, concUnit: it.concUnit ?? 'mg/ml' } : {}) });
        const freq: Frequency = it.frequency.type === 'everyN' ? { ...it.frequency, anchor: start } : it.frequency;
        await db.versions.put({ id: uid(), entryId: id, validFrom: start, dose: it.dose, unit: it.unit, frequency: freq, slots: it.slots, route: it.route, createdAt: now,
          ...(it.volumeMl ? { volumeMl: it.volumeMl } : {}) });
      }
    });
    toast.show(`Stack „${stack.name}“ angewendet`);
    onClose();
  });
  return (
    <Sheet title={`Stack „${stack.name}“`} onClose={onClose} footer={<>
      <button className="btn danger" onClick={async () => { await db.stacks.delete(stack.id); toast.show('Stack gelöscht', { undo: async () => { await db.stacks.put(stack); } }); onClose(); }}><Icon name="trash" /> Löschen</button>
      <button className="btn primary" disabled={busy} onClick={() => void apply()}>Anwenden</button>
    </>}>
      <div className="stack">
        <p className="small muted">Legt alle Einträge des Stacks neu an. Bestehende Einträge bleiben unverändert.</p>
        <ul className="list">
          {stack.items.map((it, i) => <li key={i} className="li li-static"><div className="li-main"><div className="li-title">{it.name}</div><div className="li-sub">{it.dose} {it.unit} · {it.slots.map((s) => SLOT_LABEL[s]).join(', ')}</div></div></li>)}
        </ul>
        <DateField label="Beginn" value={start} onChange={setStart} />
      </div>
    </Sheet>
  );
}
