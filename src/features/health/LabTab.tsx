import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { LabPanel, LabPlanItem } from '../../db/types';
import { Empty, SectionHead } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { DateField, Field, NumberInput, Segmented, TextField, TimeField } from '../../ui/fields';
import { useGuard, useSettings, useToday } from '../../lib/hooks';
import { useToast } from '../../ui/toast';
import { uid } from '../../lib/id';
import { fmtNum } from '../../lib/num';
import { fmtWdShort, relDays } from '../../lib/date';
import { MARKERS } from '../../lib/units';
import { markerKey, markerName, previousOf, valueState } from './lab';

export function LabTab() {
  const today = useToday();
  const s = useSettings();
  const nav = useNavigate();
  const data = useLiveQuery(async () => ({ panels: await db.labPanels.orderBy('date').reverse().toArray(), values: await db.labValues.toArray() }), []);
  const [sheet, setSheet] = useState<null | 'plan' | 'new'>(null);
  const panels = data?.panels ?? [];
  const values = data?.values ?? [];
  const planned = panels.filter((p) => p.status === 'geplant').sort((a, b) => a.date.localeCompare(b.date));
  const done = panels.filter((p) => p.status === 'erfasst');
  const panelMap = useMemo(() => new Map(panels.map((p) => [p.id, p])), [panels]);

  const latestByMarker = useMemo(() => {
    const m = new Map<string, { v: (typeof values)[number]; date: string }>();
    for (const v of values) {
      const p = panelMap.get(v.panelId);
      if (!p || p.status !== 'erfasst') continue;
      const k = markerKey(v);
      const cur = m.get(k);
      if (!cur || p.date > cur.date) m.set(k, { v, date: p.date });
    }
    return [...m.entries()].sort((a, b) => markerName(a[0], a[1].v.name).localeCompare(markerName(b[0], b[1].v.name), 'de'));
  }, [values, panelMap]);

  return (
    <div className="stack loose">
      <div className="btn-row">
        <button className="btn primary" onClick={() => setSheet('new')}><Icon name="plus" /> Befund erfassen</button>
        <button className="btn" onClick={() => setSheet('plan')}><Icon name="flask" /> Bluttest planen</button>
      </div>

      {planned.length ? (
        <section className="section">
          <SectionHead title="Geplant" />
          <ul className="list">
            {planned.map((p) => (
              <li key={p.id}>
                <Link className="li" to={`/gesundheit/labor/panel/${p.id}`}>
                  <Icon name="calendar" className="accent" />
                  <div className="li-main"><div className="li-title">{fmtWdShort(p.date)}{p.time ? `, ${p.time} Uhr` : ''}{p.lab ? ` · ${p.lab}` : ''}</div><div className="li-sub">{p.plan?.length ?? 0} Marker · {relDays(p.date, today)}</div></div>
                  <div className="li-end num">{fmtNum((p.plan ?? []).reduce((a, i) => a + (i.price ?? 0), 0), 2, 2)} €</div>
                  <Icon name="chevR" size={18} className="muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="section">
        <SectionHead title="Befunde" />
        {done.length ? (
          <ul className="list">
            {done.map((p) => {
              const vals = values.filter((v) => v.panelId === p.id);
              const out = s.labRangeHint ? vals.filter((v) => { const st = valueState(v); return st === 'oberhalb' || st === 'unterhalb'; }).length : 0;
              return (
                <li key={p.id}>
                  <Link className="li" to={`/gesundheit/labor/panel/${p.id}`}>
                    <div className="li-main"><div className="li-title">{fmtWdShort(p.date)}{p.lab ? ` · ${p.lab}` : ''}</div>
                      <div className="li-sub">{vals.length} Werte{p.fasting === true ? ' · nüchtern' : p.fasting === false ? ' · nicht nüchtern' : ''}</div></div>
                    {out ? <span className="badge warn"><Icon name="alert" size={13} /> {out} außerhalb</span> : null}
                    <Icon name="chevR" size={18} className="muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <Empty text="Noch keine Befunde. Trage Werte exakt wie gedruckt ein – mit der Referenz deines Labors." />}
      </section>

      {latestByMarker.length ? (
        <section className="section">
          <SectionHead title="Marker im Verlauf" />
          <ul className="list">
            {latestByMarker.map(([k, { v, date }]) => {
              const prev = previousOf(v, date, values, panelMap);
              return (
                <li key={k}>
                  <Link className="li" to={`/gesundheit/labor/marker/${encodeURIComponent(k)}`}>
                    <div className="li-main"><div className="li-title">{markerName(k, v.name)}</div><div className="li-sub">{fmtWdShort(date)}{prev ? (prev.delta !== null ? ` · ${prev.delta >= 0 ? '+' : '−'}${fmtNum(Math.abs(prev.delta), 2)} zum letzten Test` : prev.comparable ? '' : ' · Einheit nicht vergleichbar') : ''}</div></div>
                    <div className="li-end num">{v.raw} <span className="muted small">{v.unit}</span></div>
                    <Icon name="chevR" size={18} className="muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <Link className="btn ghost" to="/rechner?tab=einheiten" style={{ alignSelf: 'flex-start' }}><Icon name="calc" size={18} /> Einheitenrechner</Link>

      {sheet === 'plan' ? <LabPlanSheet onClose={() => setSheet(null)} /> : null}
      {sheet === 'new' ? <PanelForm onClose={() => setSheet(null)} onSaved={(id) => nav(`/gesundheit/labor/panel/${id}`)} /> : null}
    </div>
  );
}

/** Panel anlegen oder bearbeiten (Datum, Labor, nüchtern) */
export function PanelForm({ panel, onClose, onSaved }: { panel?: LabPanel; onClose: () => void; onSaved?: (id: string) => void }) {
  const today = useToday();
  const toast = useToast();
  const [d, setD] = useState({ id: panel?.id ?? uid(), date: panel?.date ?? today, time: panel?.time ?? '', lab: panel?.lab ?? '', fasting: panel?.fasting ?? null as boolean | null, note: panel?.note ?? '' });
  const [save, busy] = useGuard(async () => {
    await db.labPanels.put({ ...(panel ?? { status: 'erfasst', createdAt: Date.now() }), id: d.id, date: d.date, time: d.time || null, lab: d.lab.trim() || undefined, fasting: d.fasting, note: d.note.trim() || undefined } as LabPanel);
    toast.show('Befund gespeichert');
    onSaved?.(d.id);
    onClose();
  });
  return (
    <Sheet title={panel ? 'Befund bearbeiten' : 'Neuer Befund'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy} onClick={() => void save()}>{panel ? 'Speichern' : 'Weiter zu den Werten'}</button></>}>
      <div className="stack">
        <div className="form-row">
          <DateField label="Datum der Abnahme" value={d.date} onChange={(date) => setD({ ...d, date })} />
          <TimeField label="Uhrzeit" value={d.time} optional onChange={(time) => setD({ ...d, time })} />
        </div>
        <TextField label="Labor" value={d.lab} onChange={(lab) => setD({ ...d, lab })} placeholder="z. B. Hausarztpraxis, Laborname" maxLength={80} />
        <div className="field"><span className="label">Nüchtern?</span>
          <Segmented label="Nüchtern" value={d.fasting === null ? 'x' : d.fasting ? 'ja' : 'nein'} onChange={(v) => setD({ ...d, fasting: v === 'x' ? null : v === 'ja' })}
            options={[{ value: 'ja', label: 'ja' }, { value: 'nein', label: 'nein' }, { value: 'x', label: 'keine Angabe' }]} /></div>
        <TextField label="Notiz (optional)" value={d.note} onChange={(note) => setD({ ...d, note })} maxLength={300} />
      </div>
    </Sheet>
  );
}

/** Bluttest planen wie einen Warenkorb: Marker wählen, eigene Preise, Summe live, Termin */
export function LabPlanSheet({ panel, onClose }: { panel?: LabPanel; onClose: () => void }) {
  const today = useToday();
  const toast = useToast();
  const prices = useLiveQuery(() => db.markerPrices.toArray(), []) ?? [];
  const priceMap = new Map(prices.map((p) => [p.markerKey, p.price]));
  const [items, setItems] = useState<LabPlanItem[]>(panel?.plan ?? []);
  const [date, setDate] = useState(panel?.date ?? today);
  const [time, setTime] = useState(panel?.time ?? '');
  const [lab, setLab] = useState(panel?.lab ?? '');
  const [q, setQ] = useState('');
  const [custom, setCustom] = useState('');
  const sum = items.reduce((a, i) => a + (i.price ?? 0), 0);
  const filtered = MARKERS.filter((m) => !q.trim() || m.name.toLowerCase().includes(q.trim().toLowerCase()) || m.short?.toLowerCase().includes(q.trim().toLowerCase()));
  const toggle = (key: string, name: string) => {
    setItems((cur) => cur.some((i) => i.markerKey === key) ? cur.filter((i) => i.markerKey !== key) : [...cur, { markerKey: key, name, price: priceMap.get(key) ?? null }]);
  };
  const id = useState(() => panel?.id ?? uid())[0];
  const [save, busy] = useGuard(async () => {
    if (!items.length) { toast.show('Bitte mindestens einen Marker wählen.', { error: true }); return; }
    await db.transaction('rw', db.labPanels, db.markerPrices, async () => {
      await db.labPanels.put({ ...(panel ?? { createdAt: Date.now(), status: 'geplant' as const }), id, date, time: time || null, lab: lab.trim() || undefined, plan: items } as LabPanel);
      for (const i of items) if (i.price !== null) await db.markerPrices.put({ markerKey: i.markerKey, price: i.price });
    });
    toast.show(panel ? 'Plan gespeichert' : 'Bluttest geplant');
    onClose();
  });
  return (
    <Sheet title={panel ? 'Plan bearbeiten' : 'Bluttest planen'} onClose={onClose} footer={<>
      <div className="grow" style={{ alignSelf: 'center' }}><div className="xs muted">{items.length} Marker</div><div className="mid num">{fmtNum(sum, 2, 2)} €</div></div>
      <button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button>
    </>}>
      <div className="stack">
        <div className="form-row">
          <DateField label="Termin" value={date} onChange={setDate} />
          <TimeField label="Uhrzeit" value={time} optional onChange={setTime} />
        </div>
        <TextField label="Labor / Praxis" value={lab} onChange={setLab} maxLength={80} />
        {items.length ? (
          <div className="stack tight">
            <span className="label silver small">Im Plan – Preise selbst eintragen</span>
            <ul className="list">
              {items.map((i) => (
                <li key={i.markerKey} className="li li-static" style={{ gap: 8 }}>
                  <span className="li-main li-title">{i.name}</span>
                  <div style={{ width: 120 }}><NumberInput value={i.price} decimals={2} unit="€" ariaLabel={`Preis ${i.name}`} onChange={(price) => setItems((cur) => cur.map((x) => x.markerKey === i.markerKey ? { ...x, price } : x))} /></div>
                  <button className="icon-btn" aria-label={`${i.name} entfernen`} onClick={() => toggle(i.markerKey, i.name)}><Icon name="close" size={18} /></button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <Field label="Marker hinzufügen">
          <input className="input" placeholder="Suchen …" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Marker suchen" />
        </Field>
        <div className="chips">
          {filtered.map((m) => (
            <button key={m.id} className="chip" aria-pressed={items.some((i) => i.markerKey === m.id)} onClick={() => toggle(m.id, m.name)}>{m.short ?? m.name}</button>
          ))}
        </div>
        <div className="form-row" style={{ alignItems: 'end' }}>
          <TextField label="Eigener Marker" value={custom} onChange={setCustom} maxLength={60} />
          <button className="btn" disabled={!custom.trim()} onClick={() => { toggle('custom:' + custom.trim().toLowerCase(), custom.trim()); setCustom(''); }}>Hinzufügen</button>
        </div>
        <p className="xs muted">Preise sind deine eigenen Angaben und werden je Marker für den nächsten Plan gemerkt.</p>
      </div>
    </Sheet>
  );
}
