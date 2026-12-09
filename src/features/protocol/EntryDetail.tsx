import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Page } from '../shell/Page';
import { useProtocol } from './data';
import { useGuard, useToday } from '../../lib/hooks';
import { buildRange, frequencyLabel, versionAt, type DayItem } from '../../lib/schedule';
import { addDays, fmtDate, fmtShort, fmtWdShort, localDate, toDateTime } from '../../lib/date';
import { fmtNum, round } from '../../lib/num';
import { ROUTE_LABEL, SLOT_LABEL, type Entry } from '../../db/types';
import { Empty, SectionHead, StatusTag } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { ExtraDoseForm, VersionForm } from './forms';
import { DoseSheet } from './DoseSheet';
import { Confirm, Sheet } from '../../ui/Sheet';
import { db } from '../../db/db';
import { deleteEntryCascade } from '../../db/actions';
import { useToast } from '../../ui/toast';
import { DateField, NumField, TextField } from '../../ui/fields';
import { LineChart } from '../../ui/charts';
import { modelAmount } from '../../lib/calc';
import { SITE_BY_ID } from '../../data/sites';

export default function EntryDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const today = useToday();
  const toast = useToast();
  const data = useProtocol();
  const entry = data.entries.find((e) => e.id === id);
  const versions = useMemo(() => data.versions.filter((v) => v.entryId === id).sort((a, b) => a.validFrom.localeCompare(b.validFrom) || a.createdAt - b.createdAt), [data.versions, id]);
  const [sheet, setSheet] = useState<null | 'version' | 'extra' | 'end' | 'delete' | 'model'>(null);
  const [dose, setDose] = useState<DayItem | null>(null);

  const recent = useMemo(() => {
    if (!entry) return [] as DayItem[];
    const from = addDays(today, -27);
    const to = entry.endDate && entry.endDate < today ? entry.endDate : today;
    const start = entry.startDate > from ? entry.startDate : from;
    if (start > to) return [];
    const range = buildRange(start, to, today, { entries: [entry], versions, doses: data.doses.filter((d) => d.entryId === id) });
    return [...range.values()].flat().reverse();
  }, [entry, versions, data.doses, id, today]);

  if (!data.loaded) return <Page title="Eintrag" back="/protokoll"><span /></Page>;
  if (!entry) return <Page title="Eintrag" back="/protokoll"><Empty text="Dieser Eintrag existiert nicht mehr." /></Page>;

  const cur = versionAt(versions, entry.startDate > today ? entry.startDate : today);
  const ended = !!entry.endDate && entry.endDate < today;
  const confirmed = data.doses.filter((d) => d.entryId === id && d.status === 'taken');

  return (
    <Page title={entry.name} back="/protokoll">
      <div className="stack loose">
        <div>
          <div className="caps">{entry.kind === 'substanz' ? 'Substanz / Medikament' : 'Supplement'}{entry.category ? ` · ${entry.category}` : ''}</div>
          <h1>{entry.name}{entry.abbr ? <span className="muted"> · {entry.abbr}</span> : null}</h1>
          <p className="small muted mt1">seit {fmtDate(entry.startDate)}{entry.endDate ? ` · ${ended ? 'beendet' : 'endet'} am ${fmtDate(entry.endDate)}` : ''}</p>
        </div>

        {cur ? (
          <div className="card stack tight">
            <div className="row between">
              <span className="big">{fmtNum(cur.dose, 3)} <span className="mid muted">{cur.unit}</span></span>
              <span className="badge">gültig ab {fmtShort(cur.validFrom)}</span>
            </div>
            <div className="silver">{frequencyLabel(cur.frequency)} · {cur.slots.map((s) => SLOT_LABEL[s]).join(', ')}</div>
            <div className="small muted">{ROUTE_LABEL[cur.route]}</div>
          </div>
        ) : null}

        <div className="btn-row">
          <button className="btn primary" onClick={() => setSheet('version')}><Icon name="edit" /> Ändern ab Datum</button>
          <button className="btn" onClick={() => setSheet('extra')}><Icon name="plus" /> Einzeldosis</button>
        </div>

        <section className="section">
          <SectionHead title="Änderungshistorie" />
          <ul className="list">
            {[...versions].reverse().map((v, i) => (
              <li key={v.id} className="li li-static">
                <div className="li-main">
                  <div className="li-title">ab {fmtWdShort(v.validFrom)}{i === 0 ? <span className="badge" style={{ marginLeft: 8 }}>aktuell</span> : null}</div>
                  <div className="li-sub">{frequencyLabel(v.frequency)} · {v.slots.map((s) => SLOT_LABEL[s]).join(', ')}{v.note ? ` · ${v.note}` : ''}</div>
                </div>
                <div className="li-end num">{fmtNum(v.dose, 3)} {v.unit}</div>
              </li>
            ))}
          </ul>
          <p className="xs muted">Änderungen werden mit Datum aufbewahrt, nie überschrieben.</p>
        </section>

        <ModelSection entry={entry} confirmed={confirmed.map((d) => ({ t: toDateTime(d.date, d.time ?? '08:00').getTime(), amount: d.amount, unit: d.unit }))} unit={cur?.unit ?? 'mg'} onEdit={() => setSheet('model')} today={today} />

        <section className="section">
          <SectionHead title="Letzte 4 Wochen" />
          {recent.length ? (
            <ul className="list">
              {recent.slice(0, 40).map((it) => (
                <li key={it.key}>
                  <button className="li" onClick={() => setDose(it)}>
                    <div className="li-main">
                      <div className="li-title">{fmtWdShort(it.date)} · {SLOT_LABEL[it.slot]}{it.time ? ` · ${it.time}` : ''}</div>
                      <div className="li-sub">{fmtNum(it.amount, 3)} {it.unit}{it.site ? ` · ${SITE_BY_ID.get(it.site)?.label ?? ''}` : ''}{it.extra ? ' · Einzeldosis' : ''}</div>
                    </div>
                    <StatusTag s={it.display} />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">Noch keine Einnahmen in diesem Zeitraum.</p>}
        </section>

        <div className="btn-row">
          {ended || entry.endDate ? (
            <button className="btn" onClick={async () => { const e = entry; await db.entries.update(e.id, { endDate: null }); toast.show('Eintrag läuft weiter', { undo: async () => { await db.entries.put(e); } }); }}>Fortsetzen</button>
          ) : (
            <button className="btn" onClick={() => setSheet('end')}>Beenden ab Datum</button>
          )}
          <button className="btn danger" onClick={() => setSheet('delete')}><Icon name="trash" /> Löschen</button>
        </div>
      </div>

      {sheet === 'version' ? <VersionForm entry={entry} versions={versions} onClose={() => setSheet(null)} /> : null}
      {sheet === 'extra' ? <ExtraDoseForm entryId={entry.id} onClose={() => setSheet(null)} /> : null}
      {sheet === 'end' ? <EndForm entry={entry} onClose={() => setSheet(null)} /> : null}
      {sheet === 'model' ? <ModelForm entry={entry} onClose={() => setSheet(null)} /> : null}
      {sheet === 'delete' ? (
        <Confirm title="Eintrag löschen?" danger confirmLabel="Löschen" onClose={() => setSheet(null)}
          text={<>„{entry.name}“ mit Historie und allen {data.doses.filter((d) => d.entryId === id).length} gespeicherten Einnahmen wird gelöscht. Du kannst es direkt danach rückgängig machen. Zum Beenden ohne Löschen „Beenden ab Datum“ nutzen.</>}
          onConfirm={async () => { const undo = await deleteEntryCascade(entry.id); toast.show('Eintrag gelöscht', { undo }); nav('/protokoll'); }} />
      ) : null}
      {dose ? <DoseSheet item={dose} onClose={() => setDose(null)} /> : null}
    </Page>
  );
}

function EndForm({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const today = useToday();
  const toast = useToast();
  const [date, setDate] = useState(today);
  const [save, busy] = useGuard(async () => {
    const before = entry;
    await db.entries.update(entry.id, { endDate: date < entry.startDate ? entry.startDate : date });
    toast.show(`Endet am ${fmtDate(date)}`, { undo: async () => { await db.entries.put(before); } });
    onClose();
  });
  return (
    <Sheet title="Beenden ab Datum" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button></>}>
      <div className="stack">
        <DateField label="Letzter Tag" value={date} min={entry.startDate} onChange={setDate} />
        <p className="small muted">Bis einschließlich zu diesem Tag wird geplant. Historie und Einnahmen bleiben erhalten.</p>
      </div>
    </Sheet>
  );
}

function ModelForm({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const toast = useToast();
  const [hl, setHl] = useState<number | null>(entry.halfLifeDays ?? null);
  const [src, setSrc] = useState(entry.halfLifeSource ?? '');
  const [save, busy] = useGuard(async () => {
    await db.entries.update(entry.id, { halfLifeDays: hl && hl > 0 ? hl : null, halfLifeSource: src.trim() || undefined });
    toast.show(hl ? 'Rechenmodell gespeichert' : 'Rechenmodell ausgeschaltet');
    onClose();
  });
  return (
    <Sheet title="Rechenmodell" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy || (hl !== null && !(hl > 0))} onClick={() => void save()}>Speichern</button></>}>
      <div className="stack">
        <div className="notice info"><Icon name="info" className="accent" /><span>Das Modell zeigt eine rechnerische Restmenge aus deinen bestätigten Einnahmen. Es ist kein Blutspiegel und bildet die Aufnahmephase nicht ab. HormoneX liefert dafür keine Werte.</span></div>
        <NumField label="Halbwertszeit (selbst eingeben)" unit="Tage" value={hl} onChange={setHl} decimals={2} hint="Leer lassen schaltet das Modell aus." />
        <TextField label="Quelle der Halbwertszeit" value={src} onChange={setSrc} placeholder="z. B. Fachinformation, Studie, Ärztin/Arzt" maxLength={200} />
      </div>
    </Sheet>
  );
}

function ModelSection({ entry, confirmed, unit, onEdit, today }: { entry: Entry; confirmed: { t: number; amount: number; unit: string }[]; unit: string; onEdit: () => void; today: string }) {
  const hl = entry.halfLifeDays ?? null;
  const pts = useMemo(() => {
    if (!hl) return [];
    const doses = confirmed.filter((d) => d.unit === unit);
    const end = toDateTime(addDays(today, 7), '12:00').getTime();
    const start = toDateTime(addDays(today, -56), '12:00').getTime();
    const out: { x: number; y: number }[] = [];
    const step = 6 * 3_600_000;
    for (let t = start; t <= end; t += step) out.push({ x: t, y: round(modelAmount(doses, hl, t), 3) });
    return out;
  }, [hl, confirmed, unit, today]);
  return (
    <section className="section">
      <SectionHead title="Rechenmodell (optional)" action={<button className="btn ghost sm" onClick={onEdit}>{hl ? 'Bearbeiten' : 'Einrichten'}</button>} />
      {hl ? (
        <div className="card stack tight">
          <div className="row between wrap"><span className="badge model">Modellierte Restmenge, kein Blutspiegel</span><span className="xs muted">HWZ {fmtNum(hl, 2)} Tage{entry.halfLifeSource ? ` · Quelle: ${entry.halfLifeSource}` : ' · ohne Quelle'}</span></div>
          {pts.some((p) => p.y > 0) ? (
            <LineChart ariaLabel="Modellierte Restmenge" height={180}
              series={[{ id: 'm', points: pts, color: '#5CA8FF', dashed: true, label: `Modell (${unit})` }]}
              markers={[{ x: toDateTime(today, '12:00').getTime(), label: 'heute', color: '#C9D1DC' }]}
              fmtX={(x) => fmtShort(localDate(new Date(x)))} fmtY={(y) => fmtNum(y, 1)} yMin={0} />
          ) : <p className="small muted">Noch keine bestätigten Einnahmen in den letzten 8 Wochen.</p>}
          <p className="xs muted">C(t) = Σ Dᵢ · 0,5^((t − tᵢ) / HWZ), nur aus bestätigten Einnahmen in {unit}. Die Aufnahmephase wird nicht abgebildet.</p>
        </div>
      ) : <p className="small muted">Mit einer selbst eingegebenen Halbwertszeit zeigt HormoneX eine modellierte Restmenge – deutlich als Modell gekennzeichnet.</p>}
    </section>
  );
}
