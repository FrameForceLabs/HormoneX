import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { updateSettings } from '../../db/settings';
import type { DeviceSync } from '../../db/types';
import { useGuard, useSettings, useToday } from '../../lib/hooks';
import {
  compareBackup, DEVICE_SYNC_KEEP, exportBackupText, isEncrypted, parseBackupText, recommendedMode, restoreBackup, restoreSnapshot, snapshotDb,
  SYNC_FILE_NAME, undoMerge, type BackupData, type BackupDiff
} from '../../lib/backup';
import { hashPin } from '../../lib/crypto';
import { download } from '../../lib/csv';
import { deviceName } from '../../lib/device';
import { uid } from '../../lib/id';
import { hasUnsaved, quietly, useLastChange } from '../../lib/changes';
import { fmtFromWhen, fmtWhen } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { Confirm, Sheet } from '../../ui/Sheet';
import { Icon } from '../../ui/Icon';
import { Switch } from '../../ui/fields';
import { useToast } from '../../ui/toast';
import { TABLE_LABEL } from './labels';
import type { DeviceStep } from '../shell/menuContext';

/**
 * Gerätewechsel ohne Server: Auf einem Gerät eine verschlüsselte Datei erzeugen und teilen
 * (iOS: „In Dateien sichern“ → iCloud Drive), auf dem anderen Gerät laden.
 * Das Passwort-Formular ist so gebaut, dass Safari ein starkes Passwort vorschlägt, es im
 * iCloud-Schlüsselbund speichert und später per Face ID ausfüllt. HormoneX speichert das Passwort nicht.
 */

type Mode = 'merge' | 'replace';
interface ExportMeta { id: string; media: boolean; pwCheck: { hash: string; salt: string } }
type Step =
  | { k: 'home' } | { k: 'save' } | { k: 'load' }
  | { k: 'ready'; file: File; meta: ExportMeta; aborted: boolean }
  | { k: 'saved'; via: 'share' | 'download' }
  | { k: 'preview'; data: BackupData; diff: BackupDiff; pw: string | null }
  | { k: 'done'; mode: Mode; data: BackupData; diff: BackupDiff; added: number; undo: (() => Promise<void>) | null };

const DEFAULT_ACCOUNT = 'HormoneX-Backup';
const MOBILE = new Set(['iPhone', 'iPad', 'Android-Handy', 'Android-Tablet']);
/** Vorgabe für Safaris Passwort-Vorschlag (React kennt das Attribut nicht, darum als Objekt) */
const PW_RULES = { passwordrules: 'minlength: 12; required: lower; required: upper; required: digit;' } as Record<string, string>;
const FACE_ID_HINT = 'Über der Tastatur erscheint dein gespeichertes Passwort. Antippen und mit Face ID bzw. Touch ID bestätigen.';

const count = (n: number, one: string, many: string) => `${fmtNum(n, 0)} ${n === 1 ? one : many}`;
const errName = (e: unknown) => (e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '');

/** Teilen nur auf Handy/Tablet (dort gibt es „In Dateien sichern“); am Computer direkt herunterladen */
function canShareFile(file: File): boolean {
  try {
    return MOBILE.has(deviceName()) && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export default function DeviceSheet({ start, onClose }: { start: DeviceStep; onClose: () => void }) {
  const s = useSettings();
  const ds = s.deviceSync;
  const today = useToday();
  const toast = useToast();
  const last = useLastChange();
  const [step, setStepRaw] = useState<Step>({ k: start });
  const [err, setErr] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const setStep = (st: Step) => { setErr(null); setStepRaw(st); };
  // Bei jedem Schritt den Fokus an den Anfang setzen (Screenreader), ohne Tastatur zu öffnen
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    bodyRef.current?.focus({ preventScroll: true });
  }, [step.k]);

  // ---------- Sichern ----------
  const [account, setAccount] = useState(ds.account || DEFAULT_ACCOUNT);
  const [newPw, setNewPw] = useState(!ds.savedOnce);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [media, setMedia] = useState(ds.includeMedia);
  const counts = useLiveQuery(async () => ({ photos: await db.photos.count(), att: await db.attachments.count() }), []);

  const markExported = async (meta: ExportMeta) => {
    const now = Date.now();
    await updateSettings((cur) => ({
      lastBackupAt: now,
      deviceSync: {
        ...cur.deviceSync, savedOnce: true, account: account.trim() || DEFAULT_ACCOUNT, includeMedia: meta.media, pwCheck: meta.pwCheck,
        lastExportAt: now, lastExportId: meta.id, cleanAt: now
      }
    }));
  };
  const share = async (file: File, meta: ExportMeta) => {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      const n = errName(e);
      setStep({ k: 'ready', file, meta, aborted: n === 'AbortError' });
      if (n !== 'AbortError' && n !== 'NotAllowedError') setErr('Teilen hat nicht geklappt. Du kannst die Datei stattdessen herunterladen.');
      return;
    }
    await markExported(meta);
    setStep({ k: 'saved', via: 'share' });
  };
  const saveDownload = async (file: File, meta: ExportMeta) => {
    download(SYNC_FILE_NAME, file, 'application/json');
    await markExported(meta);
    setStep({ k: 'saved', via: 'download' });
  };
  const [save, saving] = useGuard(async () => {
    setErr(null);
    if (newPw) {
      if (pw.length < 8) { setErr('Das Passwort muss mindestens 8 Zeichen haben.'); return; }
      if (pw !== pw2) { setErr('Die Passwörter stimmen nicht überein.'); return; }
    } else {
      if (!pw) { setErr('Bitte Passwort eingeben.'); return; }
      if (ds.pwCheck && (await hashPin(pw, ds.pwCheck.salt)).hash !== ds.pwCheck.hash) {
        setErr('Das Passwort passt nicht zu deiner letzten Sicherung. Für ein neues Passwort tippe auf „Neues Passwort festlegen“.');
        return;
      }
    }
    let file: File; let meta: ExportMeta;
    try {
      meta = { id: uid(), media, pwCheck: !newPw && ds.pwCheck ? ds.pwCheck : await hashPin(pw) };
      const text = await exportBackupText(media, pw, { device: deviceName(), exportId: meta.id });
      file = new File([text], SYNC_FILE_NAME, { type: 'application/json' });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Sichern fehlgeschlagen.');
      return;
    }
    setPw(''); setPw2('');
    if (canShareFile(file)) await share(file, meta);
    else await saveDownload(file, meta);
  });

  // ---------- Laden ----------
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; text: string; enc: boolean } | null>(null);
  const [lpw, setLpw] = useState('');
  const [mode, setMode] = useState<Mode>('merge');
  const [confirm, setConfirm] = useState<0 | 1 | 2>(0);

  const onFile = async (input: HTMLInputElement) => {
    const f = input.files?.[0];
    setErr(null); setFile(null);
    if (!f) return;
    if (f.size > 500 * 1024 * 1024) { setErr('Die Datei ist zu groß.'); input.value = ''; return; }
    try {
      const text = await f.text();
      setFile({ name: f.name, text, enc: isEncrypted(text) });
    } catch {
      setErr('Die Datei konnte nicht gelesen werden.');
    }
    input.value = ''; // dieselbe Datei lässt sich erneut wählen (z. B. nachdem iCloud sie aktualisiert hat)
  };
  const [read, reading] = useGuard(async () => {
    if (!file) { setErr('Bitte zuerst die Datei wählen.'); return; }
    if (file.enc && !lpw) { setErr('Bitte Passwort eingeben.'); return; }
    try {
      const data = await parseBackupText(file.text, file.enc ? lpw : undefined);
      const diff = await compareBackup(data);
      setMode(recommendedMode(diff));
      setStep({ k: 'preview', data, diff, pw: file.enc ? lpw : null });
      setLpw('');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Die Datei konnte nicht gelesen werden.');
    }
  });

  /** Laden vermerken: Datum, Kennung, Herkunft; Passwort ist jetzt bekannt (Prüfwert für späteres Sichern) */
  const markImported = async (data: BackupData, diff: BackupDiff, m: Mode, filePw: string | null) => {
    const now = Date.now();
    const pwCheck = filePw ? await hashPin(filePw) : null;
    const equal = m === 'replace' || (diff.localOnly === 0 && diff.changed === 0);
    await updateSettings((cur) => ({
      deviceSync: {
        ...cur.deviceSync,
        lastImportAt: now, lastImportId: data.exportId ?? null, lastImportFileAt: data.exportedAt || null, lastImportFrom: data.device ?? null,
        cleanAt: equal ? now : cur.deviceSync.cleanAt,
        ...(pwCheck ? { savedOnce: true, pwCheck, account: account.trim() || DEFAULT_ACCOUNT } : {})
      }
    }));
  };
  const [apply, applying] = useGuard(async () => {
    if (step.k !== 'preview') return;
    const { data, diff, pw: filePw } = step;
    const before: DeviceSync = { ...ds };
    let added = 0;
    let undoData: (() => Promise<void>) | null = null;
    try {
      if (mode === 'merge') {
        const r = await quietly(() => restoreBackup(data, 'merge'));
        added = r.added;
        if (r.added) undoData = () => undoMerge(r.addedKeys);
      } else {
        const snap = await snapshotDb(data.includesMedia);
        await quietly(() => restoreBackup(data, 'replace', { keepLocal: DEVICE_SYNC_KEEP }));
        added = diff.fresh;
        undoData = () => restoreSnapshot(snap);
      }
    } catch (e) {
      setErr((e instanceof Error ? e.message + ' ' : '') + 'Es wurde nichts geändert.');
      return;
    }
    try { await markImported(data, diff, mode, filePw); } catch { /* nur ein Vermerk */ }
    const run = undoData;
    const undo = run ? async () => { await quietly(run); await updateSettings({ deviceSync: before }); } : null;
    setStep({ k: 'done', mode, data, diff, added, undo });
  });
  const [applySame, applyingSame] = useGuard(async () => {
    if (step.k !== 'preview') return;
    try { await markImported(step.data, step.diff, 'merge', step.pw); } catch { /* nur ein Vermerk */ }
    toast.show('Dieses Gerät ist schon auf dem Stand der Sicherung.');
    onClose();
  });
  const [undo, undoing] = useGuard(async () => {
    if (step.k !== 'done' || !step.undo) return;
    try {
      await step.undo();
      toast.show('Laden rückgängig gemacht');
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Rückgängig machen hat nicht geklappt.');
    }
  });

  // ---------- Darstellung ----------
  const title = step.k === 'home' ? 'Anderes Gerät' : ['save', 'ready', 'saved'].includes(step.k) ? 'Für anderes Gerät sichern' : 'Von anderem Gerät laden';
  const errBox = err ? <div className="notice danger" role="alert"><Icon name="alert" className="danger" /><span>{err}</span></div> : null;
  const back = (to: Step) => <button className="btn" type="button" onClick={() => setStep(to)}>Zurück</button>;

  let body: ReactNode = null;
  let footer: ReactNode = null;

  if (step.k === 'home') {
    const unsaved = hasUnsaved(ds, last);
    body = (
      <div className="stack">
        {unsaved ? (
          <div className="notice info"><Icon name="info" className="accent" /><span>Neue Einträge oder Änderungen seit der letzten Sicherung. Das andere Gerät hat sie noch nicht.</span></div>
        ) : null}
        <ul className="list">
          <li>
            <button className="li" type="button" onClick={() => setStep({ k: 'save' })}>
              <Icon name="share" className="silver" />
              <span className="li-main"><span className="li-title">Für anderes Gerät sichern</span>
                <span className="li-sub">{ds.lastExportAt ? `Zuletzt ${fmtWhen(ds.lastExportAt, today)}` : 'Verschlüsselt, z. B. in iCloud Drive'}</span></span>
              <Icon name="chevR" size={18} className="muted" />
            </button>
          </li>
          <li>
            <button className="li" type="button" onClick={() => setStep({ k: 'load' })}>
              <Icon name="download" className="silver" />
              <span className="li-main"><span className="li-title">Von anderem Gerät laden</span>
                <span className="li-sub">{ds.lastImportAt ? `Zuletzt ${fmtWhen(ds.lastImportAt, today)}${ds.lastImportFrom ? ` · vom ${ds.lastImportFrom}` : ''}` : 'Datei aus iCloud Drive öffnen'}</span></span>
              <Icon name="chevR" size={18} className="muted" />
            </button>
          </li>
        </ul>
        <details className="guide card">
          <summary>So funktioniert’s</summary>
          <ol className="howto">
            <li>Auf dem Gerät mit den neuesten Einträgen: „Für anderes Gerät sichern“. Im Teilen-Fenster „In Dateien sichern“ und iCloud Drive wählen. Fragt iOS, ob die vorhandene Datei ersetzt werden soll: „Ersetzen“.</li>
            <li>Auf dem anderen Gerät: „Von anderem Gerät laden“ und in iCloud Drive die Datei „{SYNC_FILE_NAME}“ wählen.</li>
            <li>Passwort: Beim ersten Mal im Passwortfeld „Starkes Passwort verwenden“ wählen. Safari speichert es im iCloud-Schlüsselbund. Danach erscheint es über der Tastatur und du bestätigst mit Face ID bzw. Touch ID. Dafür muss der iCloud-Schlüsselbund auf beiden Geräten eingeschaltet sein.</li>
            <li>Ist die neue Datei auf dem anderen Gerät noch nicht da, kurz warten: iCloud Drive braucht manchmal einen Moment.</li>
          </ol>
        </details>
        <p className="xs muted">Kein automatischer Abgleich: Du tippst auf beiden Geräten. Die Datei ist immer verschlüsselt und verlässt dein Gerät nur, wenn du sie teilst.</p>
      </div>
    );
    footer = <button className="btn" type="button" onClick={onClose}>Schließen</button>;
  }

  if (step.k === 'save') {
    body = (
      <form id="ds-save" className="stack" method="post" action="#" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="field">
          <label htmlFor="ds-user">Name im Schlüsselbund</label>
          <input id="ds-user" name="username" className="input" type="text" autoComplete="username" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            value={account} maxLength={60} onChange={(e) => setAccount(e.target.value)} />
          <span className="hint">Unter diesem Namen merkt sich Safari das Passwort.</span>
        </div>
        {newPw ? (
          <>
            <div className="field">
              <label htmlFor="ds-new">Neues Passwort (mind. 8 Zeichen)</label>
              <input id="ds-new" name="new-password" className="input" type="password" autoComplete="new-password" {...PW_RULES}
                value={pw} onChange={(e) => { setErr(null); setPw(e.target.value); }} />
              <span className="hint">Tipp ins Feld und wähle „Starkes Passwort verwenden“. Safari speichert es im iCloud-Schlüsselbund.</span>
            </div>
            <div className="field">
              <label htmlFor="ds-new2">Passwort wiederholen</label>
              <input id="ds-new2" name="new-password-repeat" className="input" type="password" autoComplete="new-password" {...PW_RULES}
                value={pw2} onChange={(e) => { setErr(null); setPw2(e.target.value); }} />
            </div>
            {ds.savedOnce ? <button type="button" className="btn ghost sm self-start" onClick={() => { setNewPw(false); setPw(''); setPw2(''); setErr(null); }}>Gespeichertes Passwort verwenden</button> : null}
          </>
        ) : (
          <>
            <div className="field">
              <label htmlFor="ds-pw">Passwort</label>
              <input id="ds-pw" name="password" className="input" type="password" autoComplete="current-password"
                value={pw} onChange={(e) => { setErr(null); setPw(e.target.value); }} />
              <span className="hint">{FACE_ID_HINT}</span>
            </div>
            <button type="button" className="btn ghost sm self-start" onClick={() => { setNewPw(true); setPw(''); setPw2(''); setErr(null); }}>Neues Passwort festlegen</button>
          </>
        )}
        <Switch label="Fotos und Anhänge mitnehmen"
          hint={counts ? (counts.photos + counts.att ? `${count(counts.photos, 'Foto', 'Fotos')}, ${count(counts.att, 'Anhang', 'Anhänge')} – macht die Datei größer.` : 'Zurzeit keine Fotos oder Anhänge.') : undefined}
          checked={media} onChange={setMedia} />
        {errBox}
        <p className="small muted">Danach öffnet sich das Teilen-Fenster: „In Dateien sichern“ → iCloud Drive. HormoneX speichert das Passwort nicht. Ohne Passwort lässt sich die Datei nicht öffnen.</p>
      </form>
    );
    footer = <>{back({ k: 'home' })}<button className="btn primary" type="submit" form="ds-save" disabled={saving}>{saving ? 'Wird verschlüsselt …' : 'Sichern'}</button></>;
  }

  if (step.k === 'ready') {
    const { file: f, meta, aborted } = step;
    body = (
      <div className="stack">
        <div className={'notice ' + (aborted ? 'warn' : 'info')}>
          <Icon name={aborted ? 'alert' : 'info'} className={aborted ? 'warn' : 'accent'} />
          <span>{aborted ? 'Teilen abgebrochen. Die Datei ist noch nicht gesichert.' : 'Die Datei ist fertig. Tippe auf „Teilen“ und wähle „In Dateien sichern“.'}</span>
        </div>
        {errBox}
      </div>
    );
    footer = <>
      <button className="btn" type="button" onClick={() => void saveDownload(f, meta)}><Icon name="download" size={18} /> Herunterladen</button>
      <button className="btn primary" type="button" onClick={() => void share(f, meta)}><Icon name="share" size={18} /> Teilen</button>
    </>;
  }

  if (step.k === 'saved') {
    body = (
      <div className="stack">
        <div className="done-head"><Icon name="check" size={28} className="ok" /><strong>Gesichert</strong></div>
        <p className="silver">So geht es weiter: Auf dem anderen Gerät oben auf den Knopf „Anderes Gerät“ tippen, dann „Von anderem Gerät laden“.</p>
        {step.via === 'download'
          ? <p className="small muted">Die Datei liegt im Ordner „Downloads“. Auf iPhone und iPad findest du sie in der App „Dateien“, meist in iCloud Drive.</p>
          : null}
      </div>
    );
    footer = <button className="btn primary" type="button" onClick={onClose}>Fertig</button>;
  }

  if (step.k === 'load') {
    body = (
      <form id="ds-load" className="stack" method="post" action="#" onSubmit={(e) => { e.preventDefault(); void read(); }}>
        <input ref={fileRef} type="file" accept=".json,application/json" className="sr-only" aria-label="Sicherungsdatei wählen" tabIndex={-1}
          onChange={(e) => void onFile(e.currentTarget)} />
        <button className="btn" type="button" onClick={() => fileRef.current?.click()}>
          <Icon name="file" size={18} /> {file ? `Andere Datei wählen (${file.name})` : 'Datei wählen'}
        </button>
        {!file ? <p className="small muted">In iCloud Drive die Datei „{SYNC_FILE_NAME}“ wählen.</p> : null}
        {file?.enc ? (
          <>
            <div className="field">
              <label htmlFor="ds-luser">Name im Schlüsselbund</label>
              <input id="ds-luser" name="username" className="input" type="text" autoComplete="username" autoCapitalize="off" autoCorrect="off" spellCheck={false}
                value={account} maxLength={60} onChange={(e) => setAccount(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="ds-lpw">Passwort</label>
              <input id="ds-lpw" name="password" className="input" type="password" autoComplete="current-password"
                value={lpw} onChange={(e) => { setErr(null); setLpw(e.target.value); }} />
              <span className="hint">{FACE_ID_HINT}</span>
            </div>
          </>
        ) : file ? <p className="small muted">Diese Datei ist nicht verschlüsselt.</p> : null}
        {errBox}
      </form>
    );
    footer = <>{back({ k: 'home' })}<button className="btn primary" type="submit" form="ds-load" disabled={!file || reading}>{reading ? 'Wird geöffnet …' : 'Weiter'}</button></>;
  }

  if (step.k === 'preview') {
    const { data, diff } = step;
    const same = diff.fresh === 0 && diff.changed === 0 && diff.localOnly === 0 && !diff.settingsDiffer;
    const recommendReplace = recommendedMode(diff) === 'replace';
    const freshRows = diff.tables.filter((t) => t.fresh > 0);
    let hint: { warn: boolean; text: string } | null = null;
    if (data.exportId && data.exportId === ds.lastExportId) hint = { warn: true, text: 'Diese Sicherung hast du auf diesem Gerät erstellt.' };
    else if (data.exportId && data.exportId === ds.lastImportId) hint = { warn: false, text: 'Diese Sicherung hast du schon geladen. Hast du auf dem anderen Gerät neu gesichert? Dann ist die neue Datei vielleicht noch nicht angekommen – iCloud Drive braucht manchmal einen Moment.' };
    else if (ds.lastImportFileAt && data.exportedAt && data.exportedAt < ds.lastImportFileAt) hint = { warn: true, text: `Diese Sicherung ist älter als die zuletzt geladene (${fmtWhen(ds.lastImportFileAt, today)}).` };
    body = (
      <div className="stack">
        <div className="card raised stack tight">
          <strong>Sicherung {data.exportedAt ? fmtFromWhen(data.exportedAt, today) : 'ohne Datum'}{data.device ? ` · ${data.device}` : ''}</strong>
          {!data.includesMedia ? <span className="small muted">Ohne Fotos und Anhänge – die auf diesem Gerät bleiben erhalten.</span> : null}
        </div>
        {hint ? <div className={'notice ' + (hint.warn ? 'warn' : 'info')}><Icon name={hint.warn ? 'alert' : 'info'} className={hint.warn ? 'warn' : 'accent'} /><span>{hint.text}</span></div> : null}
        {same ? (
          <div className="notice"><Icon name="check" className="ok" /><span>Schon aktuell: Dieses Gerät hat genau den Stand dieser Sicherung.</span></div>
        ) : (
          <>
            <div className="diff-tiles" role="group" aria-label="Vergleich mit diesem Gerät">
              <div className="diff-tile"><span className="big-num">{fmtNum(diff.fresh, 0)}</span><span className="small muted">neu</span></div>
              <div className="diff-tile"><span className="big-num">{fmtNum(diff.changed, 0)}</span><span className="small muted">anders als hier</span></div>
              <div className="diff-tile"><span className="big-num">{fmtNum(diff.localOnly, 0)}</span><span className="small muted">nur auf diesem Gerät</span></div>
            </div>
            {diff.settingsDiffer ? <p className="small muted">Auch die Einstellungen unterscheiden sich (z. B. Einheiten, Ziele oder Bereiche). Sie kommen nur mit „Genau diesen Stand übernehmen“ mit.</p> : null}
            {freshRows.length ? (
              <table className="tbl small"><caption className="sr-only">Neue Einträge nach Bereich</caption><tbody>
                {freshRows.map((t) => <tr key={t.table}><td>{TABLE_LABEL[t.table] ?? t.table}</td><td style={{ textAlign: 'right' }}>+{fmtNum(t.fresh, 0)}</td></tr>)}
              </tbody></table>
            ) : null}
            <div className="choices" role="radiogroup" aria-label="Wie übernehmen?">
              <label className={'choice' + (mode === 'merge' ? ' on' : '')}>
                <input type="radio" name="ds-mode" value="merge" checked={mode === 'merge'} onChange={() => setMode('merge')} />
                <span className="choice-text">
                  <span className="choice-title">Neue Einträge ergänzen{!recommendReplace ? <span className="badge">Empfohlen</span> : null}</span>
                  <span className="small muted">{diff.fresh ? `${count(diff.fresh, 'neuer Eintrag kommt', 'neue Einträge kommen')} dazu.` : 'Es kommen keine neuen Einträge dazu.'} Hier wird nichts geändert oder gelöscht. Änderungen und Löschungen vom anderen Gerät kommen so nicht mit.</span>
                </span>
              </label>
              <label className={'choice' + (mode === 'replace' ? ' on' : '')}>
                <input type="radio" name="ds-mode" value="replace" checked={mode === 'replace'} onChange={() => setMode('replace')} />
                <span className="choice-text">
                  <span className="choice-title">Genau diesen Stand übernehmen{recommendReplace ? <span className="badge">Empfohlen</span> : null}</span>
                  <span className="small muted">Dieses Gerät bekommt genau den Stand der Sicherung, mit Änderungen, Löschungen und Einstellungen. {diff.localOnly ? `${count(diff.localOnly, 'Eintrag, der nur hier ist, wird', 'Einträge, die nur hier sind, werden')} entfernt.` : 'Kein Eintrag geht verloren, der nur hier ist.'} Direkt danach kannst du es rückgängig machen.</span>
                </span>
              </label>
            </div>
          </>
        )}
        {errBox}
      </div>
    );
    footer = same
      ? <button className="btn primary" type="button" disabled={applyingSame} onClick={() => void applySame()}>Fertig</button>
      : <>{back({ k: 'load' })}<button className="btn primary" type="button" disabled={applying} onClick={() => (mode === 'replace' ? setConfirm(1) : void apply())}>{applying ? 'Wird übernommen …' : 'Übernehmen'}</button></>;
  }

  if (step.k === 'done') {
    const { mode: m, data, diff, added } = step;
    body = (
      <div className="stack">
        <div className="done-head"><Icon name="check" size={28} className="ok" /><strong>Übernommen</strong></div>
        <p className="silver">
          {m === 'replace'
            ? `Dieses Gerät hat jetzt den Stand ${data.exportedAt ? fmtFromWhen(data.exportedAt, today) : 'der Sicherung'}${data.device ? ` (${data.device})` : ''}.`
            : added ? `${count(added, 'neuer Eintrag', 'neue Einträge')} ergänzt.` : 'Keine neuen Einträge – dieses Gerät hatte schon alles aus der Sicherung.'}
        </p>
        {m === 'merge' && diff.changed ? <p className="small muted">{count(diff.changed, 'Eintrag ist', 'Einträge sind')} hier anders als in der Sicherung und {diff.changed === 1 ? 'blieb' : 'blieben'} unverändert.</p> : null}
        {m === 'merge' && diff.localOnly ? <p className="small muted">{count(diff.localOnly, 'Eintrag gibt', 'Einträge gibt')} es nur auf diesem Gerät (neu hier oder auf dem anderen Gerät gelöscht). {diff.localOnly === 1 ? 'Er bleibt' : 'Sie bleiben'} erhalten.</p> : null}
        {errBox}
      </div>
    );
    footer = <>
      {step.undo ? <button className="btn" type="button" disabled={undoing} onClick={() => void undo()}><Icon name="undo" size={18} /> Rückgängig</button> : null}
      <button className="btn primary" type="button" onClick={onClose}>Fertig</button>
    </>;
  }

  const preview = step.k === 'preview' ? step : null;
  return (
    <Sheet title={title} onClose={onClose} footer={footer}>
      <div ref={bodyRef} tabIndex={-1} className="ds-body">{body}</div>
      {confirm === 1 && preview ? (
        <Confirm title="Genau diesen Stand übernehmen?" danger
          text={<ul className="plain-list">
            {preview.diff.fresh ? <li>{count(preview.diff.fresh, 'neuer Eintrag kommt', 'neue Einträge kommen')} dazu.</li> : null}
            {preview.diff.changed ? <li>{count(preview.diff.changed, 'Eintrag wird', 'Einträge werden')} durch die Fassung aus der Sicherung ersetzt.</li> : null}
            {preview.diff.localOnly ? <li>{count(preview.diff.localOnly, 'Eintrag, der nur hier ist, wird', 'Einträge, die nur hier sind, werden')} entfernt.</li> : null}
            <li>Einstellungen kommen aus der Sicherung. PIN und Sperre dieses Geräts bleiben.</li>
          </ul>}
          confirmLabel={preview.diff.localOnly ? 'Weiter' : 'Übernehmen'}
          onClose={() => setConfirm((c) => (c === 1 ? 0 : c))}
          onConfirm={() => (preview.diff.localOnly ? setConfirm(2) : apply())} />
      ) : null}
      {confirm === 2 && preview ? (
        <Confirm title="Wirklich ersetzen?" danger
          text={`${count(preview.diff.localOnly, 'Eintrag, der nur auf diesem Gerät ist, wird', 'Einträge, die nur auf diesem Gerät sind, werden')} entfernt. Direkt danach kannst du es noch rückgängig machen.`}
          confirmLabel="Ersetzen" onClose={() => setConfirm(0)} onConfirm={() => apply()} />
      ) : null}
    </Sheet>
  );
}
