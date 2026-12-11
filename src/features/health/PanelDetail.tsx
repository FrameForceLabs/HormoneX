import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { Empty, SectionHead } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { fmtNum, fmtSigned } from '../../lib/num';
import { fmtLong, fmtShort } from '../../lib/date';
import { useSettings, useToday } from '../../lib/hooks';
import { LabValueForm } from './LabValueForm';
import { LabPlanSheet, PanelForm } from './LabTab';
import { markerKey, previousOf, valueState } from './lab';
import { refLabel, unitDecimals } from '../../lib/units';
import type { Attachment, LabValue } from '../../db/types';
import { useToast } from '../../ui/toast';
import { deletePanelCascade } from '../../db/actions';
import { Confirm } from '../../ui/Sheet';
import { useProtocol, currentPhase } from '../protocol/data';
import { buildDay } from '../../lib/schedule';
import { SLOT_LABEL } from '../../db/types';
import { StatusTag } from '../../ui/common';
import { uid } from '../../lib/id';

export default function PanelDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const s = useSettings();
  const today = useToday();
  const toast = useToast();
  const proto = useProtocol();
  const d = useLiveQuery(async () => ({
    panel: await db.labPanels.get(id), values: await db.labValues.toArray(), panels: await db.labPanels.toArray(),
    att: await db.attachments.where('ownerId').equals(id).toArray()
  }), [id]);
  const [form, setForm] = useState<null | { kind: 'value'; v?: LabValue; preset?: string } | { kind: 'meta' } | { kind: 'plan' } | { kind: 'delete' }>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const panelMap = useMemo(() => new Map((d?.panels ?? []).map((p) => [p.id, p])), [d?.panels]);

  if (!d) return <Page title="Befund" back="/gesundheit/labor"><span /></Page>;
  const p = d.panel;
  if (!p) return <Page title="Befund" back="/gesundheit/labor"><Empty text="Dieser Befund existiert nicht mehr." /></Page>;
  const vals = d.values.filter((v) => v.panelId === p.id).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const missing = (p.plan ?? []).filter((i) => !vals.some((v) => markerKey(v) === i.markerKey));
  const testDay = buildDay(p.date, today, proto);
  const phase = currentPhase(proto.phases, p.date);
  const activeOnDay = proto.entries.filter((e) => e.startDate <= p.date && (!e.endDate || e.endDate >= p.date));

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const f of [...files]) {
      if (f.size > 25 * 1024 * 1024) { toast.show(`${f.name} ist größer als 25 MB.`, { error: true }); continue; }
      await db.attachments.put({ id: uid(), ownerId: p.id, name: f.name, mime: f.type || 'application/octet-stream', blob: f, createdAt: Date.now() });
    }
    toast.show('Anhang gespeichert (nur auf diesem Gerät)');
  };
  const openAtt = (a: Attachment) => {
    const url = URL.createObjectURL(a.blob);
    const w = window.open(url, '_blank', 'noopener');
    if (!w) { const link = document.createElement('a'); link.href = url; link.download = a.name; link.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <Page title={p.status === 'geplant' ? 'Geplanter Bluttest' : 'Befund'} back="/gesundheit/labor">
      <div className="stack loose">
        <div className="card detail-hero panel-hero">
          <span className="icon-tile" aria-hidden="true"><Icon name={p.status === 'geplant' ? 'calendar' : 'flask'} /></span>
          <div className="grow">
            <div className="caps accent">{p.status === 'geplant' ? 'Geplant' : 'Befund'}</div>
            <h1>{fmtLong(p.date, true)}</h1>
            <p className="small muted mt1">{[p.time ? `${p.time} Uhr` : null, p.lab, p.fasting === true ? 'nüchtern' : p.fasting === false ? 'nicht nüchtern' : null].filter(Boolean).join(' · ') || 'ohne weitere Angaben'}</p>
          </div>
          <button className="icon-btn bordered" aria-label="Angaben bearbeiten" onClick={() => setForm(p.status === 'geplant' ? { kind: 'plan' } : { kind: 'meta' })}><Icon name="edit" /></button>
        </div>

        {p.status === 'geplant' ? (
          <>
            <ul className="list">
              {(p.plan ?? []).map((i) => <li key={i.markerKey} className="li li-static"><span className="li-main li-title">{i.name}</span><span className="li-end num">{i.price !== null ? `${fmtNum(i.price, 2, 2)} €` : '–'}</span></li>)}
              <li className="li li-static"><span className="li-main li-title">Summe</span><span className="li-end num" style={{ fontWeight: 700 }}>{fmtNum((p.plan ?? []).reduce((a, i) => a + (i.price ?? 0), 0), 2, 2)} €</span></li>
            </ul>
            <button className="btn primary" onClick={async () => { await db.labPanels.update(p.id, { status: 'erfasst' }); toast.show('Jetzt die Werte eintragen'); }}>
              <Icon name="check" /> Abnahme erfolgt – Werte eintragen
            </button>
          </>
        ) : (
          <>
            <section className="section">
              <SectionHead title="Werte" action={<button className="btn ghost sm" onClick={() => setForm({ kind: 'value' })}><Icon name="plus" size={18} /> Wert</button>} />
              {missing.length ? (
                <div className="chips">
                  {missing.map((m) => <button key={m.markerKey} className="chip" onClick={() => setForm({ kind: 'value', preset: m.markerKey })}><Icon name="plus" size={16} /> {m.name}</button>)}
                </div>
              ) : null}
              {vals.length ? (
                <ul className="list">
                  {vals.map((v) => {
                    const st = valueState(v);
                    const prev = previousOf(v, p.date, d.values, panelMap);
                    const dec = unitDecimals(v.markerId, v.unit);
                    return (
                      <li key={v.id}>
                        <button className="li" onClick={() => setForm({ kind: 'value', v })}>
                          <div className="li-main">
                            <div className="li-title">{v.name}</div>
                            <div className="li-sub">Ref. {v.refRaw || refLabel({ type: v.refType, low: v.refLow, high: v.refHigh }, v.unit, (n) => fmtNum(n, 4))}
                              {prev ? (prev.delta !== null ? ` · ${fmtSigned(prev.delta, dec)} seit ${fmtShort(prev.prevDate)}` : !prev.comparable ? ' · Einheit nicht vergleichbar' : '') : ''}</div>
                            {s.labRangeHint && (st === 'oberhalb' || st === 'unterhalb') ? (
                              <div className="small warn row" style={{ gap: 4, marginTop: 2 }}><Icon name="alert" size={14} /> außerhalb des Laborbereichs, ärztlich besprechen</div>
                            ) : null}
                          </div>
                          <div className="li-end"><span className="num" style={{ fontWeight: 650 }}>{v.raw}</span> <span className="small muted">{v.unit}</span></div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : <Empty text="Noch keine Werte. Trage sie exakt wie auf dem Befund ein." action={<button className="btn primary" onClick={() => setForm({ kind: 'value' })}>Ersten Wert eintragen</button>} />}
              {vals.length ? <p className="xs muted">Vergleich nur bei gleicher oder sicher umrechenbarer Einheit. Der Hinweis ist keine Deutung.</p> : null}
            </section>

            <section className="section">
              <SectionHead title="Was lief am Testtag" />
              <div className="card stack tight">
                <div className="small silver">Phase: {phase ? `${phase.name} (${phase.type})` : 'keine'}</div>
                {testDay.length ? testDay.map((it) => (
                  <div key={it.key} className="testday-row">
                    <div className="testday-main"><div className="testday-name">{it.name}</div><div className="testday-sub">{SLOT_LABEL[it.slot]} · <span className="num">{fmtNum(it.amount, 3)} {it.unit}</span></div></div>
                    <StatusTag s={it.display} />
                  </div>
                )) : <div className="small muted">{activeOnDay.length ? 'An diesem Tag war keine Einnahme geplant.' : 'Keine aktiven Einträge an diesem Tag.'}</div>}
              </div>
            </section>
          </>
        )}

        <section className="section">
          <SectionHead title="Anhänge" action={<button className="btn ghost sm" onClick={() => fileRef.current?.click()}><Icon name="attach" size={18} /> PDF oder Foto</button>} />
          <input ref={fileRef} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ''; }} />
          {d.att.length ? (
            <ul className="list">
              {d.att.map((a) => (
                <li key={a.id} className="li li-static">
                  <Icon name={a.mime.startsWith('image/') ? 'image' : 'file'} className="silver" />
                  <button className="li-main" style={{ background: 'none', border: 0, textAlign: 'left', color: 'inherit', cursor: 'pointer', padding: 0 }} onClick={() => openAtt(a)}>
                    <div className="li-title">{a.name}</div><div className="li-sub">{fmtNum(a.blob.size / 1024, 0)} KB · antippen zum Öffnen</div>
                  </button>
                  <button className="icon-btn" aria-label={`${a.name} löschen`} onClick={async () => { await db.attachments.delete(a.id); toast.show('Anhang gelöscht', { undo: async () => { await db.attachments.put(a); } }); }}><Icon name="trash" size={18} /></button>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">Befund als PDF oder Foto anhängen. Bleibt lokal auf diesem Gerät.</p>}
        </section>

        <div className="row between">
          <Link to="/rechner?tab=einheiten" className="btn ghost"><Icon name="calc" size={18} /> Einheitenrechner</Link>
          <button className="btn danger" onClick={() => setForm({ kind: 'delete' })}><Icon name="trash" /> Löschen</button>
        </div>
      </div>

      {form?.kind === 'value' ? <LabValueForm panelId={p.id} existing={form.v} presetKey={form.preset} onClose={() => setForm(null)} /> : null}
      {form?.kind === 'meta' ? <PanelForm panel={p} onClose={() => setForm(null)} /> : null}
      {form?.kind === 'plan' ? <LabPlanSheet panel={p} onClose={() => setForm(null)} /> : null}
      {form?.kind === 'delete' ? (
        <Confirm title="Befund löschen?" danger confirmLabel="Löschen" onClose={() => setForm(null)} text={`Der Befund mit ${vals.length} Werten und ${d.att.length} Anhängen wird gelöscht. Direkt danach rückgängig machbar.`}
          onConfirm={async () => { const undo = await deletePanelCascade(p.id); toast.show('Befund gelöscht', { undo }); nav('/gesundheit/labor'); }} />
      ) : null}
    </Page>
  );
}
