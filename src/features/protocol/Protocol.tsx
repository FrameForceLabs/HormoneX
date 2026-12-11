import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { Empty, LinkRow, PageTitle, SectionHead, Skeleton } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { useProtocol, currentPhase } from './data';
import { useToday, useGuard } from '../../lib/hooks';
import { EntryForm, PhaseForm, StackApply, ExtraDoseForm } from './forms';
import { addDays, diffDays, fmtDate, fmtShort, relDays, startOfWeek } from '../../lib/date';
import { buildRange, frequencyLabel, groupVersions, versionAt, weeklySums } from '../../lib/schedule';
import { fmtNum } from '../../lib/num';
import { SLOT_LABEL, isInjection, type Entry, type EntryVersion, type Phase, type Stack, type StackItem } from '../../db/types';
import { db } from '../../db/db';
import { uid } from '../../lib/id';
import { useToast } from '../../ui/toast';
import { Sheet } from '../../ui/Sheet';
import { TextField } from '../../ui/fields';
import { entryHue } from '../../ui/tokens';
import { SITE_BY_ID } from '../../data/sites';
import { ROUTE_ICON } from '../today/Today';
import { MiniSites, lastUseBySite } from './BodyMap';
import { useHSwipe } from '../../ui/gestures';

export default function Protocol() {
  const today = useToday();
  const data = useProtocol();
  const stacks = useLiveQuery(() => db.stacks.toArray(), []) ?? [];
  const [form, setForm] = useState<null | 'entry' | 'phase' | 'extra' | 'stack-save'>(null);
  const [editPhase, setEditPhase] = useState<Phase | null>(null);
  const [applyStack, setApplyStack] = useState<Stack | null>(null);
  const [weekStart, setWeekStart] = useState(startOfWeek(today));
  // Wochensummen: seitlich wischen wechselt die Woche
  const weekSwipe = useHSwipe<HTMLDivElement>((dir) => setWeekStart((w) => addDays(w, dir * 7)));
  const byEntry = useMemo(() => groupVersions(data.versions), [data.versions]);

  const active = data.entries.filter((e) => e.startDate <= today && (!e.endDate || e.endDate >= today)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const future = data.entries.filter((e) => e.startDate > today);
  const ended = data.entries.filter((e) => e.endDate && e.endDate < today);
  const phase = currentPhase(data.phases, today);
  const lastUse = useMemo(() => lastUseBySite(data.doses), [data.doses]);
  const lastSite = useMemo(() => [...data.doses].filter((d) => d.site && d.status === 'taken').sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? ''))[0], [data.doses]);
  const hasInjections = data.versions.some((v) => isInjection(v.route)) || lastUse.size > 0;

  const sums = useMemo(() => {
    const range = buildRange(weekStart, addDays(weekStart, 6), today, data);
    return weeklySums(range);
  }, [weekStart, today, data]);

  const row = (e: Entry) => <EntryRow key={e.id} e={e} versions={byEntry.get(e.id) ?? []} today={today} />;

  return (
    <Page title="Protokoll">
      <div className="stack loose">
        <PageTitle large action={<button className="btn tinted pill" onClick={() => setForm('entry')}><Icon name="plus" size={20} /> Eintrag</button>}>Protokoll</PageTitle>

        <section className="section" aria-label="Phase">
          {phase ? <PhaseHero phase={phase} today={today} onEdit={() => setEditPhase(phase)} /> : (
            <Empty art="layers" text="Keine aktive Phase. Phasen markieren Zeiträume auf der Zeitachse und im Labor." action={<button className="btn" onClick={() => setForm('phase')}>Phase anlegen</button>} />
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
          {phase ? <button className="btn ghost sm self-start" onClick={() => setForm('phase')}><Icon name="plus" size={18} /> Neue Phase</button> : null}
        </section>

        {/* Einträge als ruhige Liste: Name, Rhythmus, Menge. Einzeldosis, Konzentration und Halbwertszeit stehen auf der Detailseite. */}
        <section className="section" aria-label="Einträge">
          {!data.loaded ? <Skeleton card={2} /> : active.length ? (
            <div className="card pad0 entry-card"><div className="slot-label caps">Aktiv</div>{active.map(row)}</div>
          ) : (
            <Empty art="capsule" title="Noch keine aktiven Einträge" text="Lege Supplements, Medikamente oder Substanzen mit Menge, Frequenz und Tageszeit an." action={<button className="btn primary" onClick={() => setForm('entry')}>Ersten Eintrag anlegen</button>} />
          )}
          {future.length ? <div className="card pad0 entry-card"><div className="slot-label caps">Geplant</div>{future.map(row)}</div> : null}
        </section>

        {hasInjections ? (
          <Link to="/protokoll/stellen" className="card sites-link">
            <MiniSites lastUse={lastUse} today={today} />
            <span className="grow">
              <span className="sites-title">Injektionsstellen</span>
              <span className="small muted">{lastSite ? <>zuletzt: {SITE_BY_ID.get(lastSite.site!)?.label ?? lastSite.site} · {relDays(lastSite.date, today)}</> : 'Noch keine Stelle dokumentiert'}</span>
            </span>
            <Icon name="chevR" size={18} className="muted" />
          </Link>
        ) : (
          <ul className="list">
            <li><LinkRow to="/protokoll/stellen" icon="body" title="Injektionsstellen" /></li>
          </ul>
        )}

        <section className="section" aria-labelledby="ws">
          <SectionHead title={<span id="ws">Wochensummen</span>} action={
            <div className="row week-nav">
              <button className="icon-btn" aria-label="Vorherige Woche" onClick={() => setWeekStart(addDays(weekStart, -7))}><Icon name="chevL" /></button>
              <span className="small silver num">{fmtShort(weekStart)} – {fmtShort(addDays(weekStart, 6))}</span>
              <button className="icon-btn" aria-label="Nächste Woche" onClick={() => setWeekStart(addDays(weekStart, 7))}><Icon name="chevR" /></button>
            </div>} />
          <div ref={weekSwipe.ref} className="hswipe" {...weekSwipe.swipe}>
          {sums.length ? (
            <ul className="list">
              {sums.map((s) => (
                <li key={s.entryId + s.unit} className="li li-static sum-row">
                  <i className="hue-bar" style={{ background: entryHue(s.entryId) }} aria-hidden="true" />
                  <div className="li-main">
                    <div className="li-title">{s.name}</div>
                    <div className="sum-bar" aria-hidden="true"><i style={{ width: `${s.planned > 0 ? Math.min(100, (s.taken / s.planned) * 100) : 0}%`, background: entryHue(s.entryId) }} /></div>
                  </div>
                  <div className="li-end num" aria-label={`${fmtNum(s.taken, 3)} ${s.unit} bestätigt, ${fmtNum(s.planned, 3)} ${s.unit} geplant`}><b className="strong">{fmtNum(s.taken, 3)}</b><span className="muted"> / {fmtNum(s.planned, 3)} {s.unit}</span></div>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">In dieser Woche ist nichts geplant.</p>}
          </div>
          <p className="xs subtle">Bestätigt / geplant. Nur bestätigte Einnahmen zählen.</p>
        </section>

        {stacks.length ? (
          <section className="section" aria-labelledby="st">
            <SectionHead title={<span id="st">Stacks</span>} action={active.length ? <button className="btn ghost sm" onClick={() => setForm('stack-save')}>Aktive speichern</button> : null} />
            <ul className="list">
              {stacks.map((st) => (
                <li key={st.id}>
                  <button className="li" onClick={() => setApplyStack(st)}>
                    <Icon name="layers" className="silver" />
                    <div className="li-main"><div className="li-title">{st.name}</div></div>
                    <div className="li-end small muted">{st.items.length} {st.items.length === 1 ? 'Eintrag' : 'Einträge'}</div>
                    <Icon name="chevR" size={18} className="muted" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : active.length ? (
          <button className="card more-row" onClick={() => setForm('stack-save')}><span>Aktive Einträge als Stack speichern</span><Icon name="layers" size={18} /></button>
        ) : null}

        {ended.length ? (
          <details className="ended">
            <summary className="btn ghost" style={{ display: 'inline-flex' }}>Beendete Einträge ({ended.length})</summary>
            <div className="card pad0 entry-card mt1">{ended.map(row)}</div>
          </details>
        ) : null}
      </div>

      {form === 'entry' ? <EntryForm onClose={() => setForm(null)} /> : null}
      {form === 'phase' ? <PhaseForm onClose={() => setForm(null)} /> : null}
      {form === 'extra' ? <ExtraDoseForm onClose={() => setForm(null)} /> : null}
      {form === 'stack-save' ? <StackSave items={active.flatMap((e) => {
        const v = versionAt(byEntry.get(e.id) ?? [], today);
        return v ? [{ name: e.name, abbr: e.abbr, kind: e.kind, category: e.category, dose: v.dose, unit: v.unit, frequency: v.frequency, slots: v.slots, route: v.route,
          ...(v.volumeMl ? { volumeMl: v.volumeMl } : {}), ...(e.concentration ? { concentration: e.concentration, concUnit: e.concUnit ?? 'mg/ml' } : {}) }] : [];
      })} onClose={() => setForm(null)} /> : null}
      {editPhase ? <PhaseForm phase={editPhase} onClose={() => setEditPhase(null)} /> : null}
      {applyStack ? <StackApply stack={applyStack} onClose={() => setApplyStack(null)} /> : null}
    </Page>
  );
}

/** Phase als Hauptkarte: Beschriftung, Name, Tag X, bei festem Ende der Fortschritt im Zeitraum */
function PhaseHero({ phase, today, onEdit }: { phase: Phase; today: string; onEdit: () => void }) {
  const day = diffDays(phase.start, today) + 1;
  const total = phase.end ? diffDays(phase.start, phase.end) + 1 : null;
  const pct = total ? Math.min(100, Math.max(0, (day / total) * 100)) : null;
  return (
    <button className="card phase-hero" onClick={onEdit} aria-label={`Phase ${phase.name} bearbeiten`}>
      <span className="row between"><span className="caps phase-label">Phase{phase.type !== phase.name ? ` · ${phase.type}` : ''}</span><Icon name="edit" size={18} className="muted" /></span>
      <span className="phase-main">
        <span className="phase-name">{phase.name}</span>
        <span className="phase-day"><span className="caps">Tag</span><span className="big num">{day}</span>{total ? <span className="small muted num">von {total}</span> : null}</span>
      </span>
      {pct !== null ? <span className="phase-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span> : null}
      <span className="small muted">seit {fmtDate(phase.start)}{phase.end ? ` · bis ${fmtDate(phase.end)}` : ''}</span>
    </button>
  );
}

/** Eintrag als eine Zeile: Symbol nach Anwendungsweg, Name, Rhythmus und Menge. Genau ein Link zur Detailseite. */
function EntryRow({ e, versions, today }: { e: Entry; versions: EntryVersion[]; today: string }) {
  const v = versionAt(versions, e.startDate > today ? e.startDate : today) ?? versions[versions.length - 1] ?? null;
  const ended = !!e.endDate && e.endDate < today;
  const sub = ended ? `beendet am ${fmtDate(e.endDate!)}`
    : e.startDate > today ? `ab ${fmtDate(e.startDate)}`
    : v ? `${frequencyLabel(v.frequency)} · ${v.slots.map((sl) => SLOT_LABEL[sl]).join(', ')}` : 'ohne Plan';
  return (
    <Link to={`/protokoll/eintrag/${e.id}`} className={'entry-row' + (ended ? ' is-ended' : '')}>
      <span className="ov-ic" aria-hidden="true"><Icon name={ROUTE_ICON[v?.route ?? 'oral']} size={18} /></span>
      <span className="entry-main"><span className="entry-name">{e.name}</span><span className="entry-sub">{sub}</span></span>
      {v ? <span className="entry-amt num">{fmtNum(v.dose, 3)} <span className="unit">{v.unit}</span></span> : null}
      <Icon name="chevR" size={18} className="ov-chev" />
    </Link>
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
