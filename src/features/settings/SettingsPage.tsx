import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { Page } from '../shell/Page';
import { useGuard, useSettings } from '../../lib/hooks';
import { updateSettings } from '../../db/settings';
import { requestPersist } from '../../db/db';
import { NumField, Segmented, SelectField, Switch, TimeField } from '../../ui/fields';
import { SLOT_LABEL, SLOTS, type Settings } from '../../db/types';
import { hashPin } from '../../lib/crypto';
import { Sheet, Confirm } from '../../ui/Sheet';
import { useToast } from '../../ui/toast';
import { Icon, type IconName } from '../../ui/Icon';
import { fmtNum, round } from '../../lib/num';
import { kgToDisplay, displayToKg } from '../../lib/display';
import { DEFAULT_PLATES } from '../../lib/calc';
import { LinkRow } from '../../ui/common';
import { APP_VERSION } from '../../version';

const MODULES: { key: keyof Settings['modules']; label: string; hint?: string }[] = [
  { key: 'protocol', label: 'Protokoll', hint: 'Einträge, Einnahmen, Injektionsstellen' },
  { key: 'training', label: 'Training' },
  { key: 'nutrition', label: 'Ernährung' },
  { key: 'health', label: 'Gesundheit', hint: 'Körperwerte und Befinden' },
  { key: 'lab', label: 'Labor' },
  { key: 'photos', label: 'Fotos' },
  { key: 'timeline', label: 'Zeitachse' },
  { key: 'calendar', label: 'Kalender' },
  { key: 'notes', label: 'Notizen' }
];
const ALL_PLATES = [...new Set([...DEFAULT_PLATES, 50, 0.5])].sort((a, b) => b - a);
const restLabel = (n: number) => (n < 120 ? `${n} s` : `${fmtNum(n / 60, 1)} min`);
const LOCK_OPTIONS = [{ value: '0', label: 'sofort beim Verlassen' }, { value: '1', label: '1 Minute im Hintergrund' }, { value: '5', label: '5 Minuten' }, { value: '15', label: '15 Minuten' }, { value: '60', label: '1 Stunde' }];
const lockShort = (m: number) => (m === 0 ? 'sperrt sofort' : `sperrt nach ${m === 60 ? '1 Stunde' : m === 1 ? '1 Minute' : `${m} Minuten`}`);

/*
 * Einstellungen wie auf dem iPhone: eine kurze Liste mit dem aktuellen Wert je Zeile,
 * Antippen öffnet die Unterseite mit allen Optionen. Nichts fällt weg, es liegt nur eine Ebene tiefer.
 */
const SECTIONS = {
  bereiche: { title: 'Bereiche', icon: 'list' },
  einheiten: { title: 'Einheiten', icon: 'ruler' },
  tageszeiten: { title: 'Tageszeiten', icon: 'clock' },
  profil: { title: 'Profil', icon: 'body' },
  befinden: { title: 'Befinden', icon: 'mood' },
  labor: { title: 'Labor und Fotos', icon: 'flask' },
  training: { title: 'Training', icon: 'training' },
  sperre: { title: 'App-Sperre', icon: 'lock' },
  speicher: { title: 'Speicher', icon: 'layers' },
  info: { title: 'Über HormoneX', icon: 'info' }
} as const satisfies Record<string, { title: string; icon: IconName }>;
type SectionKey = keyof typeof SECTIONS;
const isSection = (k: string): k is SectionKey => Object.prototype.hasOwnProperty.call(SECTIONS, k);

export default function SettingsPage() {
  const { bereich } = useParams();
  if (bereich === undefined) return <SettingsList />;
  return isSection(bereich) ? <SettingsSection k={bereich} /> : <Navigate to="/einstellungen" replace />;
}

function SettingsList() {
  const s = useSettings();
  const on = MODULES.filter((m) => s.modules[m.key]).length;
  const prof = [s.profile.sex === 'm' ? 'Mann' : s.profile.sex === 'w' ? 'Frau' : null, s.profile.birthYear ? `Jahrgang ${s.profile.birthYear}` : null, s.profile.heightCm ? `${fmtNum(s.profile.heightCm, 1)} cm` : null].filter(Boolean);
  const extras = [s.checkinExtras.sideEffects ? 'Nebenwirkungen' : null, s.checkinExtras.erection ? 'Erektionen' : null].filter(Boolean);
  const shortcuts = [s.health.setup.import, s.health.setup.weight, s.health.setup.bp, s.health.setup.glucose].filter(Boolean).length;
  return (
    <Page title="Einstellungen">
      <div className="stack loose">
        <div>
          <h1>Einstellungen</h1>
          <p className="small muted mt1">Änderungen werden sofort gespeichert.</p>
        </div>

        <SetGroup id="set-app" label="App">
          <SetRow k="bereiche" sub={`${on} von ${MODULES.length} eingeblendet`} />
          <SetRow k="einheiten" sub={`${s.units.weight} · ${s.units.length === 'in' ? 'Zoll' : 'cm'} · ${s.units.glucose}`} />
          <SetRow k="tageszeiten" sub={SLOTS.map((sl) => s.slotTimes[sl]).join(' · ')} />
        </SetGroup>

        <SetGroup id="set-log" label="Erfassen">
          <SetRow k="profil" sub={prof.length ? prof.join(' · ') : 'Keine Angaben'} />
          <SetRow k="befinden" sub={extras.length ? `Zusätzlich: ${extras.join(', ')}` : 'Ohne Zusatzfragen'} />
          <SetRow k="labor" sub={`Bereichshinweis ${s.labRangeHint ? 'an' : 'aus'} · Vorschauen ${s.blurThumbs ? 'unscharf' : 'scharf'}`} />
          <SetRow k="training" sub={`Pause ${restLabel(s.restDefaultSec)} · Stange ${fmtNum(round(kgToDisplay(s.barKg, s), 2), 2)} ${s.units.weight}`} />
        </SetGroup>

        <SetGroup id="set-data" label="Daten und Schutz">
          <NavRow to="/verbindungen" icon="link" title="Apple Health & Apps" sub={`${shortcuts} von 4 Kurzbefehlen eingerichtet`} />
          <SetRow k="sperre" sub={s.pin ? `PIN aktiv · ${lockShort(s.lockAfterMin)}` : 'Keine PIN'} />
          <SetRow k="speicher" sub="Dauerhafter Speicher" end={s.persisted
            ? <span className="status taken"><Icon name="check" size={14} stroke={2.4} />aktiv</span>
            : <span className="status unconfirmed"><Icon name="alert" size={14} stroke={2.4} />nicht bestätigt</span>} />
          <NavRow to="/daten" icon="download" title="Daten, Backup und Export" />
        </SetGroup>

        <SetGroup id="set-info" label="Info">
          <SetRow k="info" sub={`Version ${APP_VERSION} · Logbuch, kein Arzt`} />
          <NavRow to="/hilfe" icon="sos" title="Sofort Hilfe holen" />
        </SetGroup>
      </div>
    </Page>
  );
}

function SetGroup({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <section className="section" aria-labelledby={id}>
      <h2 id={id}>{label}</h2>
      <ul className="list ov-list">{children}</ul>
    </section>
  );
}

function SetRow({ k, sub, end }: { k: SectionKey; sub?: ReactNode; end?: ReactNode }) {
  return <NavRow to={`/einstellungen/${k}`} icon={SECTIONS[k].icon} title={SECTIONS[k].title} sub={sub} end={end} />;
}

function NavRow({ to, icon, title, sub, end }: { to: string; icon: IconName; title: string; sub?: ReactNode; end?: ReactNode }) {
  return (
    <li>
      <Link to={to} className="ov-row">
        <span className="ov-ic" aria-hidden="true"><Icon name={icon} size={18} /></span>
        <span className="ov-main">
          <span className="ov-title">{title}</span>
          {sub ? <span className="ov-sub">{sub}</span> : null}
        </span>
        {end}
        <Icon name="chevR" size={18} className="ov-chev" />
      </Link>
    </li>
  );
}

function SettingsSection({ k }: { k: SectionKey }) {
  const title = SECTIONS[k].title;
  return (
    <Page title={title} back="/einstellungen">
      <div className="stack loose">
        <h1>{title}</h1>
        {k === 'bereiche' ? <ModulesCard />
          : k === 'einheiten' ? <UnitsCard />
          : k === 'tageszeiten' ? <SlotsCard />
          : k === 'profil' ? <ProfileCard />
          : k === 'befinden' ? <CheckinCard />
          : k === 'labor' ? <LabCard />
          : k === 'training' ? <TrainingCard />
          : k === 'sperre' ? <PinCard />
          : k === 'speicher' ? <StorageCard heading={false} />
          : <AboutCard />}
      </div>
    </Page>
  );
}

const set = (p: Partial<Settings> | ((c: Settings) => Partial<Settings>)) => { void updateSettings(p); };

function ModulesCard() {
  const s = useSettings();
  return (
    <section className="card stack" aria-label="Bereiche">
      <p className="small muted">Ausgeblendetes verschwindet aus der Navigation. Daten bleiben erhalten.</p>
      {MODULES.map((m) => (
        <Switch key={m.key} label={m.label} hint={m.hint} checked={s.modules[m.key]} onChange={(v) => set((c) => ({ modules: { ...c.modules, [m.key]: v } }))} />
      ))}
    </section>
  );
}

function UnitsCard() {
  const s = useSettings();
  return (
    <section className="card stack" aria-label="Einheiten">
      <div className="field"><span className="label">Gewicht</span><Segmented label="Gewichtseinheit" value={s.units.weight} onChange={(v) => set((c) => ({ units: { ...c.units, weight: v } }))} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} /></div>
      <div className="field"><span className="label">Länge</span><Segmented label="Längeneinheit" value={s.units.length} onChange={(v) => set((c) => ({ units: { ...c.units, length: v } }))} options={[{ value: 'cm', label: 'cm' }, { value: 'in', label: 'Zoll' }]} /></div>
      <div className="field"><span className="label">Blutzucker</span><Segmented label="Blutzuckereinheit" value={s.units.glucose} onChange={(v) => set((c) => ({ units: { ...c.units, glucose: v } }))} options={[{ value: 'mg/dL', label: 'mg/dL' }, { value: 'mmol/L', label: 'mmol/L' }]} /></div>
      <p className="small muted">Gespeichert wird immer in kg und cm. Die Einheit ändert nur die Anzeige.</p>
    </section>
  );
}

function SlotsCard() {
  const s = useSettings();
  return (
    <section className="card stack" aria-label="Tageszeiten">
      <p className="small muted">Uhrzeiten für Morgens, Mittags, Abends und Nachts. Sie bestimmen die Reihenfolge auf „Heute“ und die Termine im Kalender-Export.</p>
      <div className="form-row">
        {SLOTS.map((sl) => <SlotTime key={sl} label={SLOT_LABEL[sl]} value={s.slotTimes[sl]} onChange={(v) => set((c) => ({ slotTimes: { ...c.slotTimes, [sl]: v } }))} />)}
      </div>
    </section>
  );
}

function ProfileCard() {
  const s = useSettings();
  return (
    <section className="card stack" aria-label="Profil">
      <div className="field"><span className="label">Geschlecht (für Formeln)</span>
        <Segmented label="Geschlecht" value={s.profile.sex ?? 'x'} onChange={(v) => set((c) => ({ profile: { ...c.profile, sex: v === 'x' ? null : v } }))} options={[{ value: 'm', label: 'Mann' }, { value: 'w', label: 'Frau' }, { value: 'x', label: 'keine Angabe' }]} /></div>
      <ProfileNumbers />
    </section>
  );
}

function CheckinCard() {
  const s = useSettings();
  return (
    <section className="card stack" aria-label="Befinden">
      <Switch label="Nebenwirkungen erfassen" hint="Akne, Wassereinlagerung, Haarausfall, Brustspannen (0–3)" checked={s.checkinExtras.sideEffects} onChange={(v) => set((c) => ({ checkinExtras: { ...c.checkinExtras, sideEffects: v } }))} />
      <Switch label="Erektionen erfassen" hint="Morgens, vormittags, abends, beim Sex (0–4)" checked={s.checkinExtras.erection} onChange={(v) => set((c) => ({ checkinExtras: { ...c.checkinExtras, erection: v } }))} />
    </section>
  );
}

function LabCard() {
  const s = useSettings();
  return (
    <section className="card stack" aria-label="Labor und Fotos">
      <Switch label="Hinweis bei Werten außerhalb des Laborbereichs" hint="Zeigt „außerhalb des Laborbereichs, ärztlich besprechen“ – nur anhand des Bereichs auf deinem Befund." checked={s.labRangeHint} onChange={(v) => set({ labRangeHint: v })} />
      <Switch label="Foto-Vorschauen unscharf" hint="Vorschaubilder erst beim Antippen scharf zeigen." checked={s.blurThumbs} onChange={(v) => set({ blurThumbs: v })} />
    </section>
  );
}

function TrainingCard() {
  const s = useSettings();
  return (
    <section className="card stack" aria-label="Training">
      <div className="form-row">
        <SelectField label="Standard-Pause" value={String(s.restDefaultSec)} onChange={(v) => set({ restDefaultSec: Number(v) })}
          options={[60, 90, 120, 150, 180, 240, 300].map((n) => ({ value: String(n), label: restLabel(n) }))} />
        <NumField label="Stange" unit={s.units.weight} decimals={2} value={round(kgToDisplay(s.barKg, s), 2)} onChange={(v) => { if (v !== null && v >= 0 && v <= 60) set({ barKg: displayToKg(v, s) }); }} />
      </div>
      <div className="field">
        <span className="label">Verfügbare Scheiben (für den Scheibenrechner)</span>
        <div className="chips">
          {ALL_PLATES.map((p) => {
            const on = s.platesKg.includes(p);
            return <button key={p} type="button" className="chip" aria-pressed={on} onClick={() => set((c) => ({ platesKg: on ? c.platesKg.filter((x) => x !== p) : [...c.platesKg, p].sort((a, b) => b - a) }))}>{fmtNum(p, 2)} kg</button>;
          })}
        </div>
      </div>
    </section>
  );
}

function PinCard() {
  const s = useSettings();
  const toast = useToast();
  const [pinSheet, setPinSheet] = useState(false);
  const [removePin, setRemovePin] = useState(false);
  return (
    <section className="card stack" aria-label="App-Sperre">
      <div className="notice"><Icon name="info" className="accent" /><span>Die PIN ist ein <b>Sichtschutz</b> gegen neugierige Blicke. Sie verschlüsselt deine Daten nicht. Für verschlüsselte Sicherungen nutze beim Backup ein Passwort.</span></div>
      {s.pin ? (
        <>
          <SelectField label="Sperren nach" value={String(s.lockAfterMin)} onChange={(v) => set({ lockAfterMin: Number(v) })} options={LOCK_OPTIONS} />
          <div className="btn-row">
            <button className="btn" onClick={() => setPinSheet(true)}>PIN ändern</button>
            <button className="btn danger" onClick={() => setRemovePin(true)}>PIN entfernen</button>
          </div>
        </>
      ) : <button className="btn" onClick={() => setPinSheet(true)}><Icon name="lock" size={18} /> PIN festlegen</button>}
      {pinSheet ? <PinSheet onClose={() => setPinSheet(false)} /> : null}
      {removePin ? <Confirm title="PIN entfernen?" text="Die App öffnet sich danach ohne PIN." confirmLabel="Entfernen" danger onClose={() => setRemovePin(false)}
        onConfirm={async () => { await updateSettings({ pin: null }); toast.show('PIN entfernt'); }} /> : null}
    </section>
  );
}

function AboutCard() {
  return (
    <section className="card stack" aria-label="Über HormoneX">
      <p className="small silver">Version {APP_VERSION}. HormoneX ist ein Logbuch, kein Arzt: Die App gibt keine Empfehlungen zu Substanzen, Dosen oder Kombinationen und stellt keine Diagnosen.</p>
      <p className="small silver">Kein Konto, kein Tracking, keine Werbung. Alle Daten bleiben auf diesem Gerät und verlassen es nur, wenn du sie selbst exportierst. Bei der Online-Lebensmittelsuche wird nur der Suchbegriff oder Barcode an Open Food Facts gesendet.</p>
      <ul className="list">
        <li><LinkRow to="/daten" icon="download" title="Daten, Backup und Export" /></li>
        <li><LinkRow to="/hilfe" icon="sos" title="Sofort Hilfe holen" /></li>
      </ul>
    </section>
  );
}

function SlotTime({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return <TimeField label={label} value={v} onChange={(t) => { setV(t); if (/^\d{2}:\d{2}$/.test(t)) onChange(t); }} />;
}

function ProfileNumbers() {
  const s = useSettings();
  const year = new Date().getFullYear();
  const [by, setBy] = useState<number | null>(s.profile.birthYear);
  const [h, setH] = useState<number | null>(s.profile.heightCm);
  const byErr = by !== null && (by > year - 18 || by < year - 110) ? 'Geburtsjahr passt nicht zu 18+.' : null;
  const hErr = h !== null && (h < 120 || h > 230) ? 'Größe zwischen 120 und 230 cm.' : null;
  return (
    <div className="form-row">
      <NumField label="Geburtsjahr" value={by} integer decimals={0} error={byErr} onChange={(v) => { setBy(v); if (v === null || (v <= year - 18 && v >= year - 110)) void updateSettings((c) => ({ profile: { ...c.profile, birthYear: v } })); }} />
      <NumField label="Größe" unit="cm" value={h} decimals={1} error={hErr} onChange={(v) => { setH(v); if (v === null || (v >= 120 && v <= 230)) void updateSettings((c) => ({ profile: { ...c.profile, heightCm: v } })); }} />
    </div>
  );
}

function PinSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [save, busy] = useGuard(async () => {
    if (!/^\d{4,6}$/.test(a)) { setErr('Die PIN muss aus 4 bis 6 Ziffern bestehen.'); return; }
    if (a !== b) { setErr('Die beiden Eingaben stimmen nicht überein.'); return; }
    const h = await hashPin(a);
    await updateSettings({ pin: { hash: h.hash, salt: h.salt, len: a.length } });
    toast.show('PIN gespeichert');
    onClose();
  });
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);
  return (
    <Sheet title="PIN festlegen" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy} onClick={() => void save()}>Speichern</button></>}>
      <div className="stack">
        <div className="field"><label htmlFor="pin-a">Neue PIN (4–6 Ziffern)</label>
          <input id="pin-a" className="input" type="password" inputMode="numeric" autoComplete="new-password" value={a} onChange={(e) => { setErr(null); setA(digits(e.target.value)); }} /></div>
        <div className="field"><label htmlFor="pin-b">PIN wiederholen</label>
          <input id="pin-b" className="input" type="password" inputMode="numeric" autoComplete="new-password" value={b} onChange={(e) => { setErr(null); setB(digits(e.target.value)); }} /></div>
        {err ? <p className="small danger" role="alert">{err}</p> : null}
        <p className="small muted">Wer die PIN vergisst, kann die App nur zurücksetzen – dabei werden alle Daten gelöscht. Halte ein aktuelles Backup bereit.</p>
      </div>
    </Sheet>
  );
}

export function StorageCard({ heading = true }: { heading?: boolean }) {
  const s = useSettings();
  const toast = useToast();
  const [est, setEst] = useState<{ usage: number; quota: number } | null>(null);
  useEffect(() => {
    let alive = true;
    navigator.storage?.estimate?.().then((e) => { if (alive) setEst({ usage: e.usage ?? 0, quota: e.quota ?? 0 }); }).catch(() => {});
    return () => { alive = false; };
  }, []);
  const [ask, busy] = useGuard(async () => {
    const p = await requestPersist();
    await updateSettings({ persisted: p });
    toast.show(p ? 'Speicher ist jetzt dauerhaft' : 'Der Browser hat dauerhaften Speicher nicht gewährt', { error: !p });
  });
  const mb = (n: number) => `${fmtNum(n / 1_048_576, n < 10_485_760 ? 1 : 0)} MB`;
  return (
    <section className="card stack" {...(heading ? { 'aria-labelledby': 'st-store' } : { 'aria-label': 'Speicher' })}>
      {heading ? <h2 id="st-store">Speicher</h2> : null}
      <div className="row between">
        <span>Dauerhafter Speicher</span>
        {s.persisted ? <span className="status taken"><Icon name="check" size={15} stroke={2.2} />aktiv</span> : <span className="status unconfirmed"><Icon name="alert" size={15} stroke={2.2} />nicht bestätigt</span>}
      </div>
      {est ? <div className="row between"><span>Belegt</span><span className="num">{mb(est.usage)}{est.quota ? ` von ${mb(est.quota)}` : ''}</span></div> : null}
      {!s.persisted ? (
        <>
          <p className="small muted">Ohne dauerhaften Speicher darf der Browser Daten bei Speichermangel löschen. Auf dem iPhone hilft es, HormoneX zum Home-Bildschirm hinzuzufügen. Mach regelmäßig ein Backup.</p>
          <button className="btn" disabled={busy} onClick={() => void ask()}>Dauerhaften Speicher anfordern</button>
        </>
      ) : <p className="small muted">Der Browser löscht die Daten nicht automatisch. Ein Backup schützt trotzdem vor Geräteverlust.</p>}
    </section>
  );
}
