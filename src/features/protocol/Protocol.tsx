import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { Empty, LinkRow, PageTitle, SectionHead } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { useProtocol, currentPhase } from './data';
import { useToday, useGuard } from '../../lib/hooks';
import { EntryForm, PhaseForm, StackApply, ExtraDoseForm } from './forms';
import { addDays, diffDays, fmtDate, fmtShort, startOfWeek } from '../../lib/date';
import { buildRange, frequencyLabel, groupVersions, versionAt, weeklySums } from '../../lib/schedule';
import { fmtNum } from '../../lib/num';
import { ROUTE_SHORT, SLOT_LABEL, type Phase, type Stack, type StackItem } from '../../db/types';
import { db } from '../../db/db';
import { uid } from '../../lib/id';
import { useToast } from '../../ui/toast';
import { Sheet } from '../../ui/Sheet';
import { TextField } from '../../ui/fields';

export default function Protocol() {
  const today = useToday();
  const data = useProtocol();
  const stacks = useLiveQuery(() => db.stacks.toArray(), []) ?? [];
  const [form, setForm] = useState<null | 'entry' | 'phase' | 'extra' | 'stack-save'>(null);
  const [editPhase, setEditPhase] = useState<Phase | null>(null);
  const [applyStack, setApplyStack] = useState<Stack | null>(null);
  const [weekStart, setWeekStart] = useState(startOfWeek(today));
  const byEntry = useMemo(() => groupVersions(data.versions), [data.versions]);

  const active = data.entries.filter((e) => e.startDate <= today && (!e.endDate || e.endDate >= today)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const future = data.entries.filter((e) => e.startDate > today);
  const ended = data.entries.filter((e) => e.endDate && e.endDate < today);
  const phase = currentPhase(data.phases, today);

  const sums = useMemo(() => {
    const range = buildRange(weekStart, addDays(weekStart, 6), today, data);
    return weeklySums(range);
  }, [weekStart, today, data]);

  const entryRow = (id: string) => {
    const e = data.entries.find((x) => x.id === id)!;
    const v = versionAt(byEntry.get(id) ?? [], e.startDate > today ? e.startDate : today);
    return (
      <li key={id}>
        <LinkRow to={`/protokoll/eintrag/${id}`} title={<>{e.name}{e.abbr ? <span className="muted"> · {e.abbr}</span> : null}</>}
          sub={v ? `${frequencyLabel(v.frequency)} · ${v.slots.map((s) => SLOT_LABEL[s]).join(', ')} · ${ROUTE_SHORT[v.route]}` : 'ohne Plan'}
          end={v ? <span className="num">{fmtNum(v.dose, 3)} {v.unit}</span> : null} />
      </li>
    );
  };

  return (
    <Page title="Protokoll">
      <div className="stack loose">
        <PageTitle sub="Phasen, Einträge und Einnahmen. Alles wird gespeichert und gezeigt, nichts bewertet."
          action={<button className="btn primary" onClick={() => setForm('entry')}><Icon name="plus" /> Eintrag</button>}>Protokoll</PageTitle>

        <section className="section" aria-labelledby="ph">
          <SectionHead title={<span id="ph">Phase</span>} action={<button className="btn ghost sm" onClick={() => setForm('phase')}><Icon name="plus" size={18} /> Phase</button>} />
          {phase ? (
            <button className="card li" style={{ padding: 16 }} onClick={() => setEditPhase(phase)}>
              <div className="li-main">
                <div className="caps">{phase.type}</div>
                <div className="mid">{phase.name}</div>
                <div className="small muted">seit {fmtDate(phase.start)} · Tag {diffDays(phase.start, today) + 1}{phase.end ? ` · bis ${fmtDate(phase.end)}` : ''}</div>
              </div>
              <Icon name="edit" className="muted" />
            </button>
          ) : (
            <Empty text="Keine aktive Phase. Phasen (TRT, Blast, Cruise, Pause, Supplements) markieren Zeiträume auf der Zeitachse und im Labor." action={<button className="btn" onClick={() => setForm('phase')}>Phase anlegen</button>} />
          )}
          {data.phases.length > 1 || (data.phases.length === 1 && !phase) ? (
            <ul className="list">
              {[...data.phases].reverse().filter((p) => p.id !== phase?.id).map((p) => (
                <li key={p.id}>
                  <button className="li" onClick={() => setEditPhase(p)}>
                    <div className="li-main"><div className="li-title">{p.name}</div><div className="li-sub">{p.type} · {fmtDate(p.start)} – {p.end ? fmtDate(p.end) : 'offen'}</div></div>
                    <Icon name="edit" size={18} className="muted" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className="section" aria-labelledby="act">
          <SectionHead title={<span id="act">Aktive Einträge</span>} action={data.entries.length ? <button className="btn ghost sm" onClick={() => setForm('extra')}><Icon name="plus" size={18} /> Einzeldosis</button> : null} />
          {active.length ? <ul className="list">{active.map((e) => entryRow(e.id))}</ul> : (
            <Empty text="Noch keine aktiven Einträge. Lege Supplements, Medikamente oder Substanzen mit Menge, Frequenz und Tageszeit an." action={<button className="btn primary" onClick={() => setForm('entry')}>Ersten Eintrag anlegen</button>} />
          )}
          {future.length ? <><h3 className="mt1">Geplant</h3><ul className="list">{future.map((e) => entryRow(e.id))}</ul></> : null}
        </section>

        <section className="section" aria-labelledby="ws">
          <SectionHead title={<span id="ws">Wochensummen</span>} action={
            <div className="row">
              <button className="icon-btn" aria-label="Vorherige Woche" onClick={() => setWeekStart(addDays(weekStart, -7))}><Icon name="chevL" /></button>
              <span className="small silver num">{fmtShort(weekStart)} – {fmtShort(addDays(weekStart, 6))}</span>
              <button className="icon-btn" aria-label="Nächste Woche" onClick={() => setWeekStart(addDays(weekStart, 7))}><Icon name="chevR" /></button>
            </div>} />
          {sums.length ? (
            <ul className="list">
              {sums.map((s) => (
                <li key={s.entryId + s.unit} className="li li-static">
                  <div className="li-main"><div className="li-title">{s.name}</div><div className="li-sub">geplant {fmtNum(s.planned, 3)} {s.unit}</div></div>
                  <div className="li-end"><div className="num" style={{ fontWeight: 600 }}>{fmtNum(s.taken, 3)} {s.unit}</div><div className="xs muted">bestätigt</div></div>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">In dieser Woche ist nichts geplant.</p>}
          <p className="xs muted">Je Eintrag und Einheit getrennt; verschiedene Einheiten werden nie addiert. Nur bestätigte Einnahmen zählen als genommen.</p>
        </section>

        <section className="section" aria-labelledby="st">
          <SectionHead title={<span id="st">Stacks</span>} action={active.length ? <button className="btn ghost sm" onClick={() => setForm('stack-save')}>Aktive speichern</button> : null} />
          {stacks.length ? (
            <ul className="list">
              {stacks.map((s) => (
                <li key={s.id}><button className="li" onClick={() => setApplyStack(s)}><Icon name="layers" className="silver" /><div className="li-main"><div className="li-title">{s.name}</div><div className="li-sub">{s.items.length} Einträge</div></div><Icon name="chevR" size={18} className="muted" /></button></li>
              ))}
            </ul>
          ) : <p className="small muted">Speichere deine aktiven Einträge als Vorlage, um sie später mit neuem Startdatum anzuwenden.</p>}
        </section>

        <ul className="list">
          <li><LinkRow to="/protokoll/stellen" icon="health" title="Injektionsstellen" sub="Körperkarte vorne und hinten, zuletzt genutzt" /></li>
        </ul>

        {ended.length ? (
          <details>
            <summary className="btn ghost" style={{ display: 'inline-flex' }}>Beendete Einträge ({ended.length})</summary>
            <ul className="list mt1">{ended.map((e) => entryRow(e.id))}</ul>
          </details>
        ) : null}
      </div>

      {form === 'entry' ? <EntryForm onClose={() => setForm(null)} /> : null}
      {form === 'phase' ? <PhaseForm onClose={() => setForm(null)} /> : null}
      {form === 'extra' ? <ExtraDoseForm onClose={() => setForm(null)} /> : null}
      {form === 'stack-save' ? <StackSave items={active.map((e) => { const v = versionAt(byEntry.get(e.id) ?? [], today)!; return { name: e.name, abbr: e.abbr, kind: e.kind, category: e.category, dose: v.dose, unit: v.unit, frequency: v.frequency, slots: v.slots, route: v.route }; })} onClose={() => setForm(null)} /> : null}
      {editPhase ? <PhaseForm phase={editPhase} onClose={() => setEditPhase(null)} /> : null}
      {applyStack ? <StackApply stack={applyStack} onClose={() => setApplyStack(null)} /> : null}
    </Page>
  );
}

function StackSave({ items, onClose }: { items: StackItem[]; onClose: () => void }) {
  const [name, setName] = useState('');
  const toast = useToast();
  const [id] = useState(uid);
  const [save, busy] = useGuard(async () => {
    if (!name.trim()) return;
    await db.stacks.put({ id, name: name.trim(), items, createdAt: Date.now() });
    toast.show('Stack gespeichert');
    onClose();
  });
  return (
    <Sheet title="Als Stack speichern" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy || !name.trim()} onClick={() => void save()}>Speichern</button></>}>
      <div className="stack">
        <TextField label="Name des Stacks" value={name} onChange={setName} placeholder="z. B. Basis-Supplements" maxLength={60} />
        <p className="small muted">{items.length} aktive Einträge mit aktueller Menge, Frequenz und Tageszeit.</p>
      </div>
    </Sheet>
  );
}
