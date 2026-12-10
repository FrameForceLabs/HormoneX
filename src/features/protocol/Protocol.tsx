import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { Empty, PageTitle, SectionHead, Skeleton } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { useProtocol, currentPhase } from './data';
import { useToday, useGuard } from '../../lib/hooks';
import { EntryForm, PhaseForm, StackApply, ExtraDoseForm } from './forms';
import { addDays, diffDays, fmtDate, fmtShort, fmtWdShort, relDays, startOfWeek } from '../../lib/date';
import { buildRange, frequencyLabel, groupVersions, versionAt, weeklySums } from '../../lib/schedule';
import { fmtNum } from '../../lib/num';
import { ROUTE_LABEL, SLOT_LABEL, isInjection, type Dose, type Entry, type EntryVersion, type Phase, type Stack, type StackItem } from '../../db/types';
import { db } from '../../db/db';
import { uid } from '../../lib/id';
import { useToast } from '../../ui/toast';
import { Sheet } from '../../ui/Sheet';
import { TextField } from '../../ui/fields';
import { entryHue } from '../../ui/tokens';
import { lastSiteFor, nextDue } from '../../lib/protocolView';
import { SITE_BY_ID } from '../../data/sites';
import { ROUTE_ICON } from '../today/Today';
import { MiniSites, lastUseBySite } from './BodyMap';

export default function Protocol() {
  const today = useToday();
  const data = useProtocol();
  const stacks = useLiveQuery(() => db.stacks.toArray(), []) ?? [];
  const [form, setForm] = useState<null | 'entry' | 'phase' | 'extra' | 'stack-save'>(null);
  const [extraFor, setExtraFor] = useState<string | null>(null);
  const [editPhase, setEditPhase] = useState<Phase | null>(null);
  const [applyStack, setApplyStack] = useState<Stack | null>(null);
  const [weekStart, setWeekStart] = useState(startOfWeek(today));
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

  const card = (e: Entry, i: number) => (
    <CompoundCard key={e.id} e={e} i={i} versions={byEntry.get(e.id) ?? []} doses={data.doses} today={today} onExtra={setExtraFor} />
  );

  return (
    <Page title="Protokoll">
      <div className="stack loose">
        <PageTitle sub="Phasen, Einträge und Einnahmen. Alles wird gespeichert und gezeigt, nichts bewertet."
          action={<button className="btn primary pill" onClick={() => setForm('entry')}><Icon name="plus" /> Eintrag</button>}>Protokoll</PageTitle>

        <section className="section" aria-labelledby="ph">
          <SectionHead title={<span id="ph">Phase</span>} action={<button className="btn ghost sm" onClick={() => setForm('phase')}><Icon name="plus" size={18} /> Phase</button>} />
          {phase ? <PhaseHero phase={phase} today={today} onEdit={() => setEditPhase(phase)} /> : (
            <Empty art="layers" text="Keine aktive Phase. Phasen (TRT, Blast, Cruise, Pause, Supplements) markieren Zeiträume auf der Zeitachse und im Labor." action={<button className="btn" onClick={() => setForm('phase')}>Phase anlegen</button>} />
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
          {!data.loaded ? <Skeleton card={2} /> : active.length ? <div className="cc-list">{active.map(card)}</div> : (
            <Empty art="capsule" title="Noch keine aktiven Einträge" text="Lege Supplements, Medikamente oder Substanzen mit Menge, Frequenz und Tageszeit an." action={<button className="btn primary" onClick={() => setForm('entry')}>Ersten Eintrag anlegen</button>} />
          )}
          {future.length ? <><h3 className="mt1">Geplant</h3><div className="cc-list">{future.map(card)}</div></> : null}
        </section>

        {hasInjections ? (
          <Link to="/protokoll/stellen" className="card sites-link">
            <MiniSites lastUse={lastUse} today={today} />
            <span className="grow">
              <span className="caps">Rotation</span>
              <span className="sites-title">Injektionsstellen</span>
              <span className="small muted">{lastSite ? <>zuletzt: {SITE_BY_ID.get(lastSite.site!)?.label ?? lastSite.site} · {relDays(lastSite.date, today)}</> : 'Körperkarte vorne und hinten, zuletzt genutzt'}</span>
            </span>
            <Icon name="chevR" size={18} className="muted" />
          </Link>
        ) : (
          <ul className="list">
            <li><Link to="/protokoll/stellen" className="li"><Icon name="body" className="silver" /><div className="li-main"><div className="li-title">Injektionsstellen</div><div className="li-sub">Körperkarte vorne und hinten, zuletzt genutzt</div></div><Icon name="chevR" size={18} className="muted" /></Link></li>
          </ul>
        )}

        <section className="section" aria-labelledby="ws">
          <SectionHead title={<span id="ws">Wochensummen</span>} action={
            <div className="row week-nav">
              <button className="icon-btn" aria-label="Vorherige Woche" onClick={() => setWeekStart(addDays(weekStart, -7))}><Icon name="chevL" /></button>
              <span className="small silver num">{fmtShort(weekStart)} – {fmtShort(addDays(weekStart, 6))}</span>
              <button className="icon-btn" aria-label="Nächste Woche" onClick={() => setWeekStart(addDays(weekStart, 7))}><Icon name="chevR" /></button>
            </div>} />
          {sums.length ? (
            <ul className="list">
              {sums.map((s) => (
                <li key={s.entryId + s.unit} className="li li-static sum-row">
                  <i className="hue-bar" style={{ background: entryHue(s.entryId) }} aria-hidden="true" />
                  <div className="li-main">
                    <div className="li-title">{s.name}</div>
                    <div className="sum-bar" aria-hidden="true"><i style={{ width: `${s.planned > 0 ? Math.min(100, (s.taken / s.planned) * 100) : 0}%`, background: entryHue(s.entryId) }} /></div>
                    <div className="li-sub">geplant {fmtNum(s.planned, 3)} {s.unit}</div>
                  </div>
                  <div className="li-end"><div className="num strong">{fmtNum(s.taken, 3)} {s.unit}</div><div className="xs muted">bestätigt</div></div>
                </li>
              ))}
            </ul>
          ) : <p className="small muted">In dieser Woche ist nichts geplant.</p>}
          <p className="xs subtle">Je Eintrag und Einheit getrennt; verschiedene Einheiten werden nie addiert. Nur bestätigte Einnahmen zählen als genommen.</p>
        </section>

        <section className="section" aria-labelledby="st">
          <SectionHead title={<span id="st">Stacks</span>} action={active.length ? <button className="btn ghost sm" onClick={() => setForm('stack-save')}>Aktive speichern</button> : null} />
          {stacks.length ? (
            <div className="decks">
              {stacks.map((st, i) => (
                <button key={st.id} className="deck" onClick={() => setApplyStack(st)} style={{ '--k': i } as CSSProperties}>
                  <span className="deck-layer l2" aria-hidden="true" /><span className="deck-layer l1" aria-hidden="true" />
                  <span className="deck-card">
                    <span className="row between"><span className="deck-ic"><Icon name="layers" size={18} /></span><span className="badge">{st.items.length} {st.items.length === 1 ? 'Eintrag' : 'Einträge'}</span></span>
                    <span className="deck-name">{st.name}</span>
                    <span className="deck-items">
                      {st.items.slice(0, 4).map((it, k) => <span key={k} className="deck-chip">{it.abbr || it.name}</span>)}
                      {st.items.length > 4 ? <span className="deck-chip more">+{st.items.length - 4}</span> : null}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : <p className="small muted">Speichere deine aktiven Einträge als Vorlage, um sie später mit neuem Startdatum anzuwenden.</p>}
        </section>

        {ended.length ? (
          <details className="ended">
            <summary className="btn ghost" style={{ display: 'inline-flex' }}>Beendete Einträge ({ended.length})</summary>
            <div className="cc-list mt1">{ended.map(card)}</div>
          </details>
        ) : null}
      </div>

      {form === 'entry' ? <EntryForm onClose={() => setForm(null)} /> : null}
      {form === 'phase' ? <PhaseForm onClose={() => setForm(null)} /> : null}
      {form === 'extra' ? <ExtraDoseForm onClose={() => setForm(null)} /> : null}
      {extraFor ? <ExtraDoseForm entryId={extraFor} onClose={() => setExtraFor(null)} /> : null}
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

/** Phase als Hauptkarte: Typ, Name, Tag X, bei festem Ende der Fortschritt im Zeitraum */
function PhaseHero({ phase, today, onEdit }: { phase: Phase; today: string; onEdit: () => void }) {
  const day = diffDays(phase.start, today) + 1;
  const total = phase.end ? diffDays(phase.start, phase.end) + 1 : null;
  const pct = total ? Math.min(100, Math.max(0, (day / total) * 100)) : null;
  return (
    <button className="card phase-hero" onClick={onEdit} aria-label={`Phase ${phase.name} bearbeiten`}>
      <span className="row between"><span className="badge accent">{phase.type}</span><Icon name="edit" size={18} className="muted" /></span>
      <span className="phase-main">
        <span className="phase-name">{phase.name}</span>
        <span className="phase-day"><span className="caps">Tag</span><span className="big num">{day}</span>{total ? <span className="small muted num">von {total}</span> : null}</span>
      </span>
      {pct !== null ? <span className="phase-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span> : null}
      <span className="small muted">seit {fmtDate(phase.start)}{phase.end ? ` · bis ${fmtDate(phase.end)}` : ''}</span>
    </button>
  );
}

/**
 * Eintrag als Karte: Symbol nach Anwendungsweg, Menge, Rhythmus, dokumentierte Konzentration und Volumen,
 * Halbwertszeit nur wenn selbst eingetragen (mit Quelle), nächster Plantermin und zuletzt dokumentierte Stelle.
 * Genau ein Link zur Detailseite (die ganze Karte), daneben der Knopf „Einzeldosis“.
 */
function CompoundCard({ e, i, versions, doses, today, onExtra }: { e: Entry; i: number; versions: EntryVersion[]; doses: Dose[]; today: string; onExtra: (id: string) => void }) {
  const hue = entryHue(e.id);
  const v = versionAt(versions, e.startDate > today ? e.startDate : today) ?? versions[versions.length - 1] ?? null;
  const ended = !!e.endDate && e.endDate < today;
  const nd = ended ? null : nextDue(e, versions, doses, today);
  const site = v && isInjection(v.route) ? lastSiteFor(e.id, doses) : null;
  const vol = v && v.unit !== 'ml' ? v.volumeMl ?? null : null;
  return (
    <article className={'cc card' + (ended ? ' is-ended' : '')} style={{ '--hue': hue, '--k': i } as CSSProperties}>
      <div className="cc-head">
        <span className="icon-tile" aria-hidden="true"><Icon name={ROUTE_ICON[v?.route ?? 'oral']} /></span>
        <div className="cc-title">
          <Link to={`/protokoll/eintrag/${e.id}`} className="cc-link">{e.name}</Link>
          <div className="cc-sub">{[e.abbr, v ? ROUTE_LABEL[v.route] : 'ohne Plan', e.category].filter(Boolean).join(' · ')}</div>
        </div>
        <Icon name="chevR" size={18} className="cc-chev" />
      </div>
      {v ? (
        <div className="cc-specs">
          <span className="spec"><span className="spec-v num">{fmtNum(v.dose, 3)}<small> {v.unit}</small></span><span className="spec-l">je Einnahme</span></span>
          <span className="spec"><span className="spec-v">{frequencyLabel(v.frequency)}</span><span className="spec-l">{v.slots.map((s) => SLOT_LABEL[s]).join(', ')}</span></span>
          {e.concentration ? <span className="spec"><span className="spec-v num">{fmtNum(e.concentration, 3)}<small> {e.concUnit ?? 'mg/ml'}</small></span><span className="spec-l">Konzentration</span></span> : null}
          {vol ? <span className="spec"><span className="spec-v num">{fmtNum(vol, 3)}<small> ml</small></span><span className="spec-l">Volumen, dokumentiert</span></span> : null}
          {e.halfLifeDays ? <span className="spec model"><span className="spec-v num">{fmtNum(e.halfLifeDays, 2)}<small> Tage</small></span><span className="spec-l">HWZ · {e.halfLifeSource || 'ohne Quelle'}</span></span> : null}
        </div>
      ) : null}
      <div className="cc-foot">
        <div className="cc-next">
          {ended ? <span className="subtle">beendet am {fmtDate(e.endDate!)}</span>
            : nd ? <><span className="caps">Nächste</span><span>{nd.date === today ? 'heute' : fmtWdShort(nd.date)} · {SLOT_LABEL[nd.slot]}</span></>
            : <span className="subtle">keine weitere Einnahme geplant</span>}
          {site ? <span className="cc-site">zuletzt: {SITE_BY_ID.get(site.site)?.label ?? site.site} · {relDays(site.date, today)}</span> : null}
        </div>
        {!ended ? <button className="btn sm pill cc-add" onClick={() => onExtra(e.id)} aria-label={`Einzeldosis ${e.name} erfassen`}><Icon name="plus" size={16} /> Einzeldosis</button> : null}
      </div>
    </article>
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
