import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { useMenu } from '../shell/menuContext';
import { db } from '../../db/db';
import { useGuard, useSettings, useToday } from '../../lib/hooks';
import { updateSettings } from '../../db/settings';
import { backupFileName, exportBackupText, isEncrypted, parseBackupText, restoreBackup, summarize, type BackupData } from '../../lib/backup';
import { download } from '../../lib/csv';
import { useToast } from '../../ui/toast';
import { Icon } from '../../ui/Icon';
import { Confirm, Sheet } from '../../ui/Sheet';
import { Segmented, SelectField, Switch } from '../../ui/fields';
import { LinkRow } from '../../ui/common';
import { StorageCard } from '../settings/SettingsPage';
import { buildCsv, CSV_AREAS, type CsvArea } from './exports';
import { TableImportSheet } from './TableImport';
import { diffDays, fmtDate, localDate, relDays } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { TABLE_LABEL } from './labels';

export default function DataPage() {
  const s = useSettings();
  const today = useToday();
  const [exp, setExp] = useState(false);
  const [imp, setImp] = useState(false);
  const [tbl, setTbl] = useState(false);
  const [wipe, setWipe] = useState<0 | 1 | 2>(0);
  const toast = useToast();
  const { openDevice } = useMenu();
  const last = s.lastBackupAt ? localDate(new Date(s.lastBackupAt)) : null;

  return (
    <Page title="Daten">
      <div className="stack loose">
        <div>
          <h1>Daten</h1>
          <p className="small muted mt1">Alles liegt nur auf diesem Gerät. Ein Backup ist die einzige Kopie – speichere es an einem sicheren Ort.</p>
        </div>
        <ul className="list"><li><LinkRow to="/bericht" icon="file" title="Bericht für Arzt oder Coach" sub="Zeitraum wählen, drucken oder als PDF sichern" /></li></ul>

        <section className="card stack" aria-labelledby="d-bak">
          <h2 id="d-bak">Backup</h2>
          <div className={'notice' + (!last || relDaysNum(last, today) > 30 ? ' warn' : '')}>
            <Icon name={last ? 'check' : 'alert'} className={last && relDaysNum(last, today) <= 30 ? 'ok' : 'warn'} />
            <span>{last ? `Letztes Backup: ${fmtDate(last)} (${relDays(last, today)})` : 'Noch kein Backup erstellt.'}</span>
          </div>
          <div className="btn-row">
            <button className="btn primary" onClick={() => setExp(true)}><Icon name="download" size={18} /> Backup erstellen</button>
            <button className="btn" onClick={() => setImp(true)}><Icon name="upload" size={18} /> Backup einspielen</button>
          </div>
        </section>

        {openDevice ? (
          <section className="card stack" aria-labelledby="d-dev">
            <h2 id="d-dev">Anderes Gerät</h2>
            <p className="small muted">iPhone und iPad auf denselben Stand bringen: auf einem Gerät verschlüsselt sichern, auf dem anderen laden. Den Knopf dafür findest du auch oben rechts.</p>
            <div className="btn-row">
              <button className="btn" onClick={() => openDevice('save')}><Icon name="share" size={18} /> Für anderes Gerät sichern</button>
              <button className="btn" onClick={() => openDevice('load')}><Icon name="download" size={18} /> Von anderem Gerät laden</button>
            </div>
          </section>
        ) : null}

        <CsvCard />

        <section className="card stack" aria-labelledby="d-imp">
          <h2 id="d-imp">Tabellen importieren</h2>
          <p className="small muted">Körper- oder Laborwerte aus einer CSV- oder Excel-Datei übernehmen. Du ordnest die Spalten zu und siehst vor dem Import, was übernommen wird. Doppelte Werte werden übersprungen.</p>
          <button className="btn" onClick={() => setTbl(true)}><Icon name="upload" size={18} /> CSV oder Excel importieren</button>
        </section>

        <StorageCard />

        <section className="card stack" aria-labelledby="d-del">
          <h2 id="d-del" className="danger">Alle Daten löschen</h2>
          <p className="small muted">Löscht alle Einträge, Fotos und Einstellungen auf diesem Gerät. Das kann nicht rückgängig gemacht werden.</p>
          <button className="btn danger" onClick={() => setWipe(1)}><Icon name="trash" size={18} /> Alle Daten löschen</button>
        </section>
      </div>
      {exp ? <ExportSheet onClose={() => setExp(false)} /> : null}
      {imp ? <ImportSheet onClose={() => setImp(false)} /> : null}
      {tbl ? <TableImportSheet onClose={() => setTbl(false)} /> : null}
      {wipe === 1 ? <Confirm title="Alle Daten löschen?" text="Erstelle vorher ein Backup, wenn du die Daten behalten möchtest." confirmLabel="Weiter" danger onClose={() => setWipe((w) => (w === 1 ? 0 : w))} onConfirm={() => setWipe(2)} /> : null}
      {wipe === 2 ? <Confirm title="Wirklich endgültig löschen?" text="Alle Daten auf diesem Gerät werden unwiderruflich gelöscht. HormoneX startet danach neu." confirmLabel="Endgültig löschen" danger onClose={() => setWipe(0)}
        onConfirm={async () => { await wipeAll(); toast.show('Alle Daten gelöscht'); location.hash = '#/'; }} /> : null}
    </Page>
  );
}

const relDaysNum = (from: string, today: string) => diffDays(from, today);

export async function wipeAll() {
  await db.transaction('rw', db.tables, async () => { for (const t of db.tables) await t.clear(); });
  for (const k of Object.keys(localStorage)) if (k.startsWith('hx-')) localStorage.removeItem(k);
}

function ExportSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [media, setMedia] = useState(true);
  const [encrypt, setEncrypt] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const counts = useLiveQuery(async () => ({ photos: await db.photos.count(), att: await db.attachments.count() }), []);
  const [go, busy] = useGuard(async () => {
    if (encrypt) {
      if (pw.length < 8) { setErr('Das Passwort muss mindestens 8 Zeichen haben.'); return; }
      if (pw !== pw2) { setErr('Die Passwörter stimmen nicht überein.'); return; }
    }
    try {
      const text = await exportBackupText(media, encrypt ? pw : undefined);
      download(backupFileName(encrypt), text, 'application/json');
      await updateSettings({ lastBackupAt: Date.now() });
      toast.show('Backup heruntergeladen');
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Backup fehlgeschlagen.');
    }
  });
  return (
    <Sheet title="Backup erstellen" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy} onClick={() => void go()}>{busy ? 'Wird erstellt …' : 'Herunterladen'}</button></>}>
      <div className="stack">
        <Switch label="Fotos und Anhänge einschließen" hint={counts ? `${counts.photos} Fotos, ${counts.att} Anhänge – macht die Datei größer.` : undefined} checked={media} onChange={setMedia} />
        <Switch label="Mit Passwort verschlüsseln" hint="AES-256-GCM. Ohne Passwort lässt sich das Backup nicht wiederherstellen – es gibt keine Hintertür." checked={encrypt} onChange={(v) => { setErr(null); setEncrypt(v); }} />
        {encrypt ? (
          <>
            <div className="field"><label htmlFor="bk-pw">Passwort (mind. 8 Zeichen)</label><input id="bk-pw" className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => { setErr(null); setPw(e.target.value); }} /></div>
            <div className="field"><label htmlFor="bk-pw2">Passwort wiederholen</label><input id="bk-pw2" className="input" type="password" autoComplete="new-password" value={pw2} onChange={(e) => { setErr(null); setPw2(e.target.value); }} /></div>
          </>
        ) : <p className="small muted">Unverschlüsselte Backups kann jeder lesen, der die Datei öffnet.</p>}
        {err ? <p className="small danger" role="alert">{err}</p> : null}
        <p className="small muted">Auf dem iPhone landet die Datei unter „Dateien“ → „Downloads“. Von dort kannst du sie z. B. in iCloud Drive verschieben.</p>
      </div>
    </Sheet>
  );
}

function ImportSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [pw, setPw] = useState('');
  const [data, setData] = useState<BackupData | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<0 | 1 | 2>(0);
  const enc = text ? isEncrypted(text) : false;

  const onFile = async (f: File | undefined) => {
    setErr(null); setData(null); setPw('');
    if (!f) return;
    if (f.size > 500 * 1024 * 1024) { setErr('Die Datei ist zu groß.'); return; }
    setFileName(f.name);
    const t = await f.text();
    setText(t);
    if (!isEncrypted(t)) void read(t);
  };
  const [read, reading] = useGuard(async (t: string, password?: string) => {
    try { setData(await parseBackupText(t, password)); setErr(null); } catch (e) { setErr(e instanceof Error ? e.message : 'Datei konnte nicht gelesen werden.'); }
  });
  const [apply, applying] = useGuard(async () => {
    if (!data) return;
    try {
      const r = await restoreBackup(data, mode);
      toast.show(mode === 'merge' ? `${r.added} Datensätze ergänzt${r.skipped ? `, ${r.skipped} vorhandene übersprungen` : ''}` : `Backup eingespielt (${r.added} Datensätze)`);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Einspielen fehlgeschlagen. Es wurde nichts geändert.');
    }
  });
  const summary = useMemo(() => (data ? summarize(data) : []), [data]);
  const exported = data?.exportedAt ? new Date(data.exportedAt) : null;

  return (
    <Sheet title="Backup einspielen" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={!data || applying} onClick={() => (mode === 'replace' ? setConfirm(1) : void apply())}>Einspielen</button></>}>
      <div className="stack">
        <input ref={fileRef} type="file" accept=".json,application/json" className="sr-only" aria-label="Backup-Datei wählen" onChange={(e) => void onFile(e.target.files?.[0])} />
        <button className="btn" onClick={() => fileRef.current?.click()}><Icon name="file" size={18} /> {fileName ? `Andere Datei wählen (${fileName})` : 'Backup-Datei wählen'}</button>
        {enc && !data ? (
          <>
            <div className="field"><label htmlFor="imp-pw">Passwort des Backups</label>
              <input id="imp-pw" className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => { setErr(null); setPw(e.target.value); }} onKeyDown={(e) => { if (e.key === 'Enter' && text) void read(text, pw); }} /></div>
            <button className="btn primary" disabled={!pw || reading} onClick={() => text && void read(text, pw)}>{reading ? 'Wird entschlüsselt …' : 'Entschlüsseln'}</button>
          </>
        ) : null}
        {err ? <div className="notice danger" role="alert"><Icon name="alert" className="danger" /><span>{err}</span></div> : null}
        {data ? (
          <>
            <div className="card raised stack tight">
              <strong>Inhalt der Datei</strong>
              {exported ? <span className="small muted">Erstellt am {fmtDate(localDate(exported))}{data.includesMedia ? '' : ' · ohne Fotos und Anhänge'}</span> : null}
              {summary.length ? (
                <table className="tbl small"><tbody>{summary.map((x) => <tr key={x.table}><td>{TABLE_LABEL[x.table] ?? x.table}</td><td style={{ textAlign: 'right' }}>{fmtNum(x.count, 0)}</td></tr>)}</tbody></table>
              ) : <span className="small muted">Das Backup ist leer.</span>}
            </div>
            <Segmented label="Art des Einspielens" value={mode} onChange={setMode} options={[{ value: 'merge', label: 'Zusammenführen' }, { value: 'replace', label: 'Ersetzen' }]} />
            <p className="small muted">{mode === 'merge' ? 'Nur Datensätze, die hier noch fehlen, werden ergänzt. Vorhandenes und deine Einstellungen bleiben unverändert.' : 'Alle Daten auf diesem Gerät werden gelöscht und durch das Backup ersetzt.'}</p>
          </>
        ) : null}
      </div>
      {confirm === 1 ? <Confirm title="Alle Daten ersetzen?" text="Alles auf diesem Gerät wird durch den Inhalt des Backups ersetzt." confirmLabel="Weiter" danger onClose={() => setConfirm((c) => (c === 1 ? 0 : c))} onConfirm={() => setConfirm(2)} /> : null}
      {confirm === 2 ? <Confirm title="Wirklich ersetzen?" text="Daten, die nur auf diesem Gerät liegen und nicht im Backup sind, gehen verloren." confirmLabel="Endgültig ersetzen" danger onClose={() => setConfirm(0)} onConfirm={() => apply()} /> : null}
    </Sheet>
  );
}

function CsvCard() {
  const today = useToday();
  const toast = useToast();
  const [area, setArea] = useState<CsvArea>('einnahmen');
  const [go, busy] = useGuard(async () => {
    const { csv, rows } = await buildCsv(area, today);
    if (!rows) { toast.show('In diesem Bereich gibt es noch keine Daten.', { error: true }); return; }
    download(`hormonex-${area}-${today}.csv`, csv, 'text/csv;charset=utf-8');
    toast.show(`${rows} Zeilen exportiert`);
  });
  return (
    <section className="card stack" aria-labelledby="d-csv">
      <h2 id="d-csv">CSV-Export</h2>
      <p className="small muted">Für Excel oder Numbers: Semikolon getrennt, Dezimalkomma. Einnahmen enthalten vergangene, nicht bestätigte Plan-Einnahmen ausdrücklich als „unbestätigt“.</p>
      <SelectField label="Bereich" value={area} onChange={setArea} options={CSV_AREAS} />
      <button className="btn" disabled={busy} onClick={() => void go()}><Icon name="download" size={18} /> CSV herunterladen</button>
    </section>
  );
}
