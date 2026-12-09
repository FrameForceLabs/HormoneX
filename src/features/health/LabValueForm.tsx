import { useMemo, useState } from 'react';
import { Sheet } from '../../ui/Sheet';
import { Field, NumField, SelectField, TextField } from '../../ui/fields';
import { useGuard } from '../../lib/hooks';
import { useToast } from '../../ui/toast';
import { db } from '../../db/db';
import { uid } from '../../lib/id';
import { parseLabValue } from '../../lib/num';
import { MARKERS, MARKER_BY_ID, findUnit } from '../../lib/units';
import type { LabValue, RefType } from '../../db/types';
import { Icon } from '../../ui/Icon';

/** Wert exakt wie gedruckt; Referenz wie gedruckt (Spanne, "<" oder ">"). Es werden nie Bereiche vorgeschlagen. */
export function LabValueForm({ panelId, existing, presetKey, onClose }: { panelId: string; existing?: LabValue; presetKey?: string; onClose: () => void }) {
  const toast = useToast();
  const preset = presetKey && !presetKey.startsWith('custom:') ? MARKER_BY_ID.get(presetKey) : undefined;
  const [markerId, setMarkerId] = useState<string>(existing?.markerId ?? preset?.id ?? (presetKey?.startsWith('custom:') ? '' : ''));
  const [customName, setCustomName] = useState(existing && !existing.markerId ? existing.name : presetKey?.startsWith('custom:') ? presetKey.slice(7) : '');
  const marker = markerId ? MARKER_BY_ID.get(markerId) : undefined;
  const [raw, setRaw] = useState(existing?.raw ?? '');
  const [unit, setUnit] = useState(existing?.unit ?? marker?.units[0]?.unit ?? '');
  const [otherUnit, setOtherUnit] = useState(existing && marker && !findUnit(marker, existing.unit) ? existing.unit : '');
  const [refType, setRefType] = useState<RefType>(existing?.refType ?? 'range');
  const [refLow, setRefLow] = useState<number | null>(existing?.refLow ?? null);
  const [refHigh, setRefHigh] = useState<number | null>(existing?.refHigh ?? null);
  const [refRaw, setRefRaw] = useState(existing?.refRaw ?? '');
  const [q, setQ] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? MARKERS.filter((m) => m.name.toLowerCase().includes(s) || m.short?.toLowerCase().includes(s)) : MARKERS;
  }, [q]);
  const id = useState(() => existing?.id ?? uid())[0];

  const [save, busy] = useGuard(async () => {
    const e: Record<string, string> = {};
    const name = marker ? marker.name : customName.trim();
    if (!name) e.marker = 'Bitte einen Marker wählen oder einen Namen eingeben.';
    const parsed = parseLabValue(raw);
    if (!parsed) e.raw = 'Bitte den Wert wie auf dem Befund eingeben, z. B. 18,4 oder <0,5.';
    const u = marker ? (unit === '__other' ? otherUnit.trim() : unit) : otherUnit.trim();
    if (!u) e.unit = 'Bitte die Einheit wie gedruckt angeben.';
    if (refType === 'range' && (refLow === null || refHigh === null)) e.ref = 'Bitte untere und obere Grenze eintragen oder „keine Referenz“ wählen.';
    if (refType === 'range' && refLow !== null && refHigh !== null && refLow > refHigh) e.ref = 'Die untere Grenze ist größer als die obere.';
    if (refType === 'lt' && refHigh === null) e.ref = 'Bitte den Grenzwert eintragen.';
    if (refType === 'gt' && refLow === null) e.ref = 'Bitte den Grenzwert eintragen.';
    setErr(e);
    if (Object.keys(e).length || !parsed) return;
    const row: LabValue = {
      id, panelId, markerId: marker?.id ?? null, name, raw: raw.trim(), qualifier: parsed.qualifier, value: parsed.value, unit: u,
      refType, refLow: refType === 'range' || refType === 'gt' ? refLow : null, refHigh: refType === 'range' || refType === 'lt' ? refHigh : null,
      refRaw: refRaw.trim() || undefined, createdAt: existing?.createdAt ?? Date.now()
    };
    await db.labValues.put(row);
    toast.show(`${name} gespeichert`);
    onClose();
  });

  return (
    <Sheet title={existing ? 'Wert bearbeiten' : 'Wert eintragen'} onClose={onClose} footer={<>
      {existing ? <button className="btn danger" onClick={async () => { const r = existing; await db.labValues.delete(r.id); toast.show('Wert gelöscht', { undo: async () => { await db.labValues.put(r); } }); onClose(); }}><Icon name="trash" /> Löschen</button>
        : <button className="btn" onClick={onClose}>Abbrechen</button>}
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack">
        <Field label="Marker" error={err.marker}>
          {marker ? (
            <div className="row between card" style={{ padding: '8px 12px' }}>
              <span>{marker.name}</span>
              {!existing ? <button className="btn ghost sm" onClick={() => { setMarkerId(''); setUnit(''); }}>Ändern</button> : null}
            </div>
          ) : (
            <>
              <input className="input" placeholder="Suchen, z. B. Testosteron, HDL, TSH" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Marker suchen" />
              <div className="list" style={{ maxHeight: 220, overflowY: 'auto' }}>
                {filtered.map((m) => (
                  <button key={m.id} className="li" style={{ minHeight: 44 }} onClick={() => { setMarkerId(m.id); setUnit(m.units[0]!.unit); setQ(''); }}>
                    <span className="li-main li-title">{m.name}{m.short ? <span className="muted"> · {m.short}</span> : null}</span><span className="xs muted">{m.category}</span>
                  </button>
                ))}
              </div>
              <TextField label="… oder eigener Marker" value={customName} onChange={setCustomName} placeholder="Name wie auf dem Befund" maxLength={80} />
            </>
          )}
        </Field>
        <div className="form-row">
          <TextField label="Wert wie gedruckt" value={raw} onChange={setRaw} placeholder="z. B. 18,4 oder <0,5" error={err.raw} maxLength={24} />
          {marker ? (
            <SelectField label="Einheit" value={unit} onChange={setUnit} options={[...marker.units.map((u) => ({ value: u.unit, label: u.unit })), { value: '__other', label: 'andere …' }]} />
          ) : (
            <TextField label="Einheit" value={otherUnit} onChange={setOtherUnit} placeholder="wie gedruckt" error={err.unit} maxLength={24} />
          )}
        </div>
        {marker && unit === '__other' ? <TextField label="Einheit wie gedruckt" value={otherUnit} onChange={setOtherUnit} error={err.unit} maxLength={24} hint="Werte in fremden Einheiten werden nicht umgerechnet oder verglichen." /> : null}
        {marker?.note ? <p className="xs muted">{marker.note}</p> : null}
        <SelectField label="Referenz laut Befund" value={refType} onChange={setRefType} options={[
          { value: 'range', label: 'Spanne (von – bis)' }, { value: 'lt', label: 'kleiner als (<)' }, { value: 'gt', label: 'größer als (>)' }, { value: 'none', label: 'keine Referenz angegeben' }
        ]} />
        {refType !== 'none' ? (
          <div className="form-row">
            {refType === 'range' || refType === 'gt' ? <NumField label={refType === 'gt' ? 'größer als' : 'von'} value={refLow} onChange={setRefLow} decimals={4} /> : <span />}
            {refType === 'range' || refType === 'lt' ? <NumField label={refType === 'lt' ? 'kleiner als' : 'bis'} value={refHigh} onChange={setRefHigh} decimals={4} /> : <span />}
          </div>
        ) : null}
        {err.ref ? <span className="err small danger" role="alert">{err.ref}</span> : null}
        <TextField label="Referenz-Text wie gedruckt (optional)" value={refRaw} onChange={setRefRaw} placeholder="z. B. 8,64 – 29,0" maxLength={60} hint="Die Referenz gehört zu diesem Labor, Marker und dieser Einheit. HormoneX erfindet keine Bereiche." />
      </div>
    </Sheet>
  );
}
