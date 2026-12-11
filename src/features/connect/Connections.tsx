import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { updateSettings } from '../../db/settings';
import { BODY_LABEL, type BodyValue, type HealthSetup } from '../../db/types';
import { useSettings, useToday } from '../../lib/hooks';
import { addDays, fmtWdShort } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { fmtBody } from '../../lib/body';
import { Icon } from '../../ui/Icon';
import { Bar, SectionHead } from '../../ui/common';
import { Chips, Switch, TextArea } from '../../ui/fields';
import { Confirm } from '../../ui/Sheet';
import { useToast } from '../../ui/toast';
import { APPS, HEALTH_APP_URL, appStoreUrl, isAppleMobile, type AppId } from '../../lib/health/apps';
import { SHORTCUT_NAMES, isWriteType, shortcutUrl } from '../../lib/health/shortcuts';
import { parseShortcutText } from '../../lib/health/clip';
import type { HealthBatch } from '../../lib/health/model';
import { ExtLink } from './ExtLink';
import { SendToHealth } from './HealthSend';
import { ImportPreview } from './ImportPreview';
import { APP_STEPS, EXPORT_STEPS, IMPORT_GUIDE, IMPORT_TEMPLATE, WRITE_GUIDES, type Guide } from './guides';

type Range = '30' | '90' | '365' | 'alles';

export default function Connections() {
  const s = useSettings();
  const ios = isAppleMobile();
  const [sp] = useSearchParams();
  const importRef = useRef<HTMLElement>(null);
  useEffect(() => { if (sp.get('bereich') === 'holen') importRef.current?.scrollIntoView({ block: 'start' }); }, [sp]);

  return (
    <Page title="Apple Health & Apps">
      <div className="stack loose">
        <h1>Apple Health & Apps</h1>
        <p className="silver">YAZIO, Lyfta und StepsApp tragen ihre Daten in Apple Health ein. Kurzbefehle auf deinem iPhone bringen sie zu HormoneX und zurück.</p>
        <details className="more">
          <summary>Warum über Apple Health?</summary>
          <p className="small muted">Apple erlaubt Websites keinen direkten Zugriff auf Apple Health – auch nicht nach einer Anmeldung mit Apple-ID, YAZIO- oder Lyfta-Konto. Apple Health dient deshalb als Drehscheibe.</p>
        </details>
        <div className="notice info"><Icon name="lock" className="accent" /><span>Alles bleibt auf deinem Gerät. Kein Konto, kein Server; die Kurzbefehle laufen auf deinem iPhone.</span></div>
        {!ios ? <div className="notice warn"><Icon name="info" className="warn" /><span>Dieses Gerät ist kein iPhone oder iPad. Kurzbefehle und Apple Health gibt es nur dort. Eine Health-Export-Datei kannst du aber auch hier einlesen.</span></div> : null}

        <AppsSection />
        <section className="section" ref={importRef} aria-labelledby="hk-import"><ImportSection /></section>
        <SendSection />
        <SetupSection />
        <ImportedDataSection />

        <details className="more">
          <summary>Ginge es auch automatisch?</summary>
          <div className="card stack tight">
            <p className="small silver">Ja, mit einer echten iPhone-App: Sie könnte Apple Health direkt lesen und schreiben, ohne Kurzbefehle und im Hintergrund. Dafür bräuchte HormoneX einen nativen Rahmen (z. B. Capacitor mit HealthKit), einen Mac mit Xcode, ein kostenpflichtiges Apple-Entwicklerkonto und die Prüfung durch Apple.</p>
            <p className="small silver">HormoneX ist dafür vorbereitet: Senden, Lesen und Abgleich mit Apple Health sind an einer Stelle gebündelt und können später durch HealthKit ersetzt werden. Deine Daten und die Duplikat-Erkennung bleiben dabei gleich.</p>
            <p className="xs muted">Zu Konten: YAZIO bietet keine öffentliche Schnittstelle. Lyfta bietet einen persönlichen API-Schlüssel; ob ein Browser ihn direkt nutzen darf, ließ sich nicht prüfen. Über Apple Health klappt es ohne Konto und ohne Schlüssel.</p>
          </div>
        </details>
        {s.health.lastImportAt ? <p className="xs muted">Zuletzt aus Apple Health übernommen: {new Date(s.health.lastImportAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })} ({s.health.lastImportVia === 'export' ? 'Health-Export' : 'Kurzbefehl'}).</p> : null}
      </div>
    </Page>
  );
}

/* ---------------- Apps ---------------- */
function AppsSection() {
  const ios = isAppleMobile();
  const order: AppId[] = ['yazio', 'lyfta', 'stepsapp', 'health'];
  return (
    <section className="section" aria-labelledby="hk-apps">
      <SectionHead title={<span id="hk-apps">Apps</span>} />
      <ul className="list">
        {order.map((id) => {
          const a = APPS[id];
          const href = id === 'health' && ios ? HEALTH_APP_URL : appStoreUrl(a);
          return (
            <li key={id} className="li li-static app-row">
              <div className="li-main"><div className="li-title">{a.name} <span className="muted small">· {a.area}</span></div><div className="li-sub">{a.name === 'Apple Health' ? 'Sammelt die Daten aller Apps an einem Ort.' : `${a.role[0]!.toUpperCase()}${a.role.slice(1)}.`}</div></div>
              <ExtLink href={href} newTab={!href.startsWith('x-')} className="btn sm" ariaLabel={`${a.name} öffnen`}>Öffnen</ExtLink>
            </li>
          );
        })}
      </ul>
      <p className="xs muted">YAZIO, Lyfta und StepsApp öffnen über ihre Seite im App Store – dort steht „Öffnen“, wenn die App installiert ist. Direktlinks in diese Apps bieten die Hersteller nicht dokumentiert an.</p>
    </section>
  );
}

/* ---------------- Holen ---------------- */
function ImportSection() {
  const s = useSettings();
  const today = useToday();
  const ios = isAppleMobile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [batch, setBatch] = useState<HealthBatch | null>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('90');
  const [progress, setProgress] = useState<number | null>(null);
  const [fileName, setFileName] = useState('');

  const fromText = (t: string) => {
    setErr(null);
    if (!t.trim()) { setErr('Die Zwischenablage ist leer. Lief der Kurzbefehl „' + SHORTCUT_NAMES.import + '“ bis zum Ende?'); return; }
    setBatch(parseShortcutText(t, today));
  };
  const paste = async () => {
    setErr(null);
    try {
      if (!navigator.clipboard?.readText) throw new Error('nicht verfügbar');
      fromText(await navigator.clipboard.readText());
    } catch {
      setErr('Die Zwischenablage konnte nicht gelesen werden. Füge den Text unten selbst ein (lange tippen → „Einsetzen“).');
    }
  };
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setErr(null); setFileName(f.name); setProgress(0);
    try {
      const { readHealthFile } = await import('../../lib/health/read');
      const from = range === 'alles' ? null : addDays(today, -(Number(range) - 1));
      const b = await readHealthFile(f, { from, today, onProgress: setProgress });
      setBatch(b);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Die Datei konnte nicht gelesen werden.');
    } finally {
      setProgress(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <>
      <SectionHead title={<span id="hk-import">Aus Apple Health holen</span>} />
      <div className="card stack">
        <div className="caps">Schnell: Kurzbefehl</div>
        <p className="small silver">Kalorien und Makros (z. B. von YAZIO) und Schritte der letzten 7 Tage.</p>
        {s.health.setup.import && ios ? (
          <ExtLink href={shortcutUrl(SHORTCUT_NAMES.import)} className="btn primary"><Icon name="play" size={18} /> Kurzbefehl „{SHORTCUT_NAMES.import}“ ausführen</ExtLink>
        ) : <p className="xs muted">{ios ? <>Zuerst unten den Kurzbefehl „{SHORTCUT_NAMES.import}“ einrichten.</> : 'Kurzbefehle gibt es nur auf iPhone und iPad.'}</p>}
        <button className="btn" onClick={() => void paste()}><Icon name="copy" size={18} /> Aus Zwischenablage einfügen</button>
        <details className="guide">
          <summary>Text selbst einfügen</summary>
          <div className="stack mt1">
            <TextArea label="Text vom Kurzbefehl" value={text} onChange={setText} maxLength={200000} placeholder={'HX1\n#kcal\n…'} />
            <button className="btn" disabled={!text.trim()} onClick={() => fromText(text)}>Text prüfen</button>
          </div>
        </details>
      </div>

      <div className="card stack">
        <div className="caps">Vollständig: Health-Export</div>
        <p className="small silver">Alle Werte eines Zeitraums aus der Export-Datei von Apple Health – auch Workouts (z. B. von Lyfta), Gewicht, Blutdruck, Blutzucker und Ruhepuls.</p>
        <div className="field"><span className="label">Zeitraum</span>
          <Chips label="Zeitraum" value={range} onChange={setRange} options={[{ value: '30', label: '30 Tage' }, { value: '90', label: '90 Tage' }, { value: '365', label: '1 Jahr' }, { value: 'alles', label: 'Alles' }]} />
        </div>
        <input ref={fileRef} type="file" accept=".zip,.xml,application/zip,text/xml,application/xml" className="sr-only" aria-label="Health-Export-Datei wählen" onChange={(e) => void onFile(e.target.files?.[0])} />
        <button className="btn" disabled={progress !== null} onClick={() => fileRef.current?.click()}><Icon name="file" size={18} /> Export-Datei wählen</button>
        {progress !== null ? (
          <div className="stack tight" aria-live="polite">
            <Bar value={progress * 100} max={100} label="Fortschritt beim Lesen" />
            <span className="xs muted">Lese {fileName} … {fmtNum(progress * 100, 0)} %</span>
          </div>
        ) : null}
        <details className="guide">
          <summary>So erstellst du die Export-Datei</summary>
          <ol className="howto">{EXPORT_STEPS.map((x, i) => <li key={i}>{x}</li>)}</ol>
        </details>
      </div>
      {err ? <div className="notice danger" role="alert"><Icon name="alert" className="danger" /><span>{err}</span></div> : null}
      {batch ? <ImportPreview batch={batch} onClose={() => setBatch(null)} onDone={() => setText('')} /> : null}
    </>
  );
}

/* ---------------- Senden ---------------- */
function SendSection() {
  const s = useSettings();
  const today = useToday();
  const ios = isAppleMobile();
  const from = addDays(today, -13);
  const rows = useLiveQuery(() => db.body.where('date').aboveOrEqual(from).toArray(), [from]) ?? [];
  const anySetup = s.health.setup.weight || s.health.setup.bp || s.health.setup.glucose;
  const open = rows.filter((v) => isWriteType(v.type) && v.source !== 'health' && !v.hkAt && s.health.setup[v.type as 'weight']).sort((a, b) => (b.date + (b.time ?? '')).localeCompare(a.date + (a.time ?? '')));
  return (
    <section className="section" aria-labelledby="hk-send">
      <SectionHead title={<span id="hk-send">In Apple Health eintragen</span>} />
      <p className="small silver">Gewicht, Blutdruck und Blutzucker trägst du wie gewohnt in HormoneX ein. Nach dem Speichern erscheint „An Health senden“; hier stehen alle noch nicht gesendeten Werte der letzten 14 Tage.</p>
      {!anySetup ? <p className="small muted">Richte unten mindestens einen der Kurzbefehle „{SHORTCUT_NAMES.weight}“, „{SHORTCUT_NAMES.bp}“ oder „{SHORTCUT_NAMES.glucose}“ ein.</p>
        : !ios ? <p className="small muted">Senden geht nur auf iPhone und iPad.</p>
          : open.length ? (
            <ul className="list">
              {open.map((v) => <OpenRow key={v.id} v={v} />)}
            </ul>
          ) : <p className="small muted">Keine offenen Werte – alles Gesendete ist bestätigt.</p>}
    </section>
  );
}

function OpenRow({ v }: { v: BodyValue }) {
  const s = useSettings();
  return (
    <li className="li li-static">
      <div className="li-main"><div className="li-title">{BODY_LABEL[v.type]} <span className="num">{fmtBody(v.type, v.value, v.value2, s)}</span></div><div className="li-sub">{fmtWdShort(v.date)}{v.time ? ` · ${v.time}` : ''}</div></div>
      <SendToHealth value={v} className="btn sm" label="Senden" />
    </li>
  );
}

/* ---------------- Einrichtung ---------------- */
function SetupSection() {
  const s = useSettings();
  const set = (k: keyof HealthSetup, v: boolean) => void updateSettings((c) => ({ health: { ...c.health, setup: { ...c.health.setup, [k]: v } } }));
  return (
    <section className="section" aria-labelledby="hk-setup">
      <SectionHead title={<span id="hk-setup">Einrichtung</span>} />
      <p className="small silver">Einmalig auf dem iPhone. Die Kurzbefehle legst du selbst in der Kurzbefehle-App an – fertige Dateien kann eine Website nicht installieren. Hake ab, was eingerichtet ist; erst dann zeigt HormoneX die passenden Knöpfe.</p>
      <details className="guide card">
        <summary>1. YAZIO, Lyfta und StepsApp mit Apple Health verbinden</summary>
        <ol className="howto">{APP_STEPS.map((x, i) => <li key={i}>{x}</li>)}</ol>
      </details>
      {[...WRITE_GUIDES, IMPORT_GUIDE].map((g, i) => <GuideCard key={g.key} n={i + 2} g={g} done={s.health.setup[g.key]} onDone={(v) => set(g.key, v)} />)}
    </section>
  );
}

function GuideCard({ g, n, done, onDone }: { g: Guide; n: number; done: boolean; onDone: (v: boolean) => void }) {
  return (
    <details className="guide card">
      <summary>{n}. {g.title} {done ? <span className="status taken"><Icon name="check" size={15} stroke={2.2} />eingerichtet</span> : null}</summary>
      <div className="stack mt1">
        <p className="small silver">{g.intro}</p>
        <ol className="howto">{g.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
        {g.key === 'import' ? <pre className="template" aria-label="Vorlage für die Aktion Text">{IMPORT_TEMPLATE}</pre> : null}
        {g.payload ? <p className="xs muted">{g.payload}</p> : null}
        <Switch label={`„${SHORTCUT_NAMES[g.key]}“ ist eingerichtet`} checked={done} onChange={onDone} />
      </div>
    </details>
  );
}

/* ---------------- Übernommene Daten ---------------- */
function ImportedDataSection() {
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const d = useLiveQuery(async () => ({
    body: await db.body.filter((b) => b.source === 'health').count(),
    days: await db.healthDays.count(),
    workouts: await db.healthWorkouts.count()
  }), []);
  if (!d || !(d.body + d.days + d.workouts)) return null;
  const remove = async () => {
    const [body, days, workouts] = await Promise.all([db.body.filter((b) => b.source === 'health').toArray(), db.healthDays.toArray(), db.healthWorkouts.toArray()]);
    await db.transaction('rw', [db.body, db.healthDays, db.healthWorkouts], async () => {
      await db.body.bulkDelete(body.map((b) => b.id));
      await db.healthDays.clear();
      await db.healthWorkouts.clear();
    });
    toast.show('Übernommene Apple-Health-Daten gelöscht', { undo: async () => {
      await db.transaction('rw', [db.body, db.healthDays, db.healthWorkouts], async () => {
        await db.body.bulkPut(body); await db.healthDays.bulkPut(days); await db.healthWorkouts.bulkPut(workouts);
      });
    } });
  };
  return (
    <section className="section" aria-labelledby="hk-data">
      <SectionHead title={<span id="hk-data">Übernommene Daten</span>} />
      <div className="card stack tight">
        <p className="small silver num">{fmtNum(d.body, 0)} Körperwert{d.body === 1 ? '' : 'e'} · {fmtNum(d.days, 0)} Tag{d.days === 1 ? '' : 'e'} Ernährung · {fmtNum(d.workouts, 0)} Workout{d.workouts === 1 ? '' : 's'} aus Apple Health</p>
        <p className="xs muted">Löschen entfernt die Werte nur aus HormoneX. In Apple Health selbst ändert sich dadurch nichts.</p>
        <button className="btn danger" onClick={() => setAsk(true)}><Icon name="trash" size={18} /> Übernommene Daten löschen</button>
      </div>
      {ask ? <Confirm title="Übernommene Daten löschen?" danger confirmLabel="Löschen" text="Gelöscht werden nur Werte, die aus Apple Health übernommen wurden. Deine eigenen HormoneX-Einträge bleiben. Danach ist „Rückgängig“ möglich." onConfirm={remove} onClose={() => setAsk(false)} /> : null}
    </section>
  );
}
