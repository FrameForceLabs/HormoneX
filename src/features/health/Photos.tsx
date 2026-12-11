import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { Photo, Pose } from '../../db/types';
import { useGuard, useObjectUrl, useSettings, useToday } from '../../lib/hooks';
import { updateSettings } from '../../db/settings';
import { Icon } from '../../ui/Icon';
import { Empty } from '../../ui/common';
import { C } from '../../ui/tokens';
import { Sheet } from '../../ui/Sheet';
import { Chips, DateField, Switch, TextField } from '../../ui/fields';
import { useToast } from '../../ui/toast';
import { uid } from '../../lib/id';
import { fmtDate, fmtMonthYear, fmtShort, relDays } from '../../lib/date';

export const POSES: { value: Pose; label: string }[] = [
  { value: 'vorne', label: 'Vorne' }, { value: 'seite', label: 'Seite' }, { value: 'hinten', label: 'Hinten' }, { value: 'sonstige', label: 'Sonstige' }
];

async function toJpeg(source: CanvasImageSource, w: number, h: number, max: number, quality = 0.86): Promise<Blob> {
  const scale = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  c.getContext('2d')!.drawImage(source, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Bild konnte nicht erstellt werden.'))), 'image/jpeg', quality));
}
async function fileToBlobs(file: File): Promise<{ blob: Blob; thumb: Blob }> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const blob = await toJpeg(bmp, bmp.width, bmp.height, 1800);
  const thumb = await toJpeg(bmp, bmp.width, bmp.height, 360, 0.8);
  bmp.close();
  return { blob, thumb };
}

function Thumb({ p, blur, onClick }: { p: Photo; blur: boolean; onClick: () => void }) {
  const url = useObjectUrl(p.thumb);
  return (
    <button className={blur ? 'blur' : ''} onClick={onClick} aria-label={`Foto ${POSES.find((x) => x.value === p.pose)?.label} vom ${fmtDate(p.date)}`}>
      {url ? <img src={url} alt="" loading="lazy" /> : null}
      <span className="cap">{fmtShort(p.date)} · {POSES.find((x) => x.value === p.pose)?.label}</span>
    </button>
  );
}

export function PhotosTab() {
  const s = useSettings();
  const today = useToday();
  const photos = useLiveQuery(() => db.photos.orderBy('date').reverse().toArray(), []) ?? [];
  const [pose, setPose] = useState<Pose | 'alle'>('alle');
  const [sheet, setSheet] = useState<null | 'camera' | 'add'>(null);
  const [view, setView] = useState<Photo | null>(null);
  const list = photos.filter((p) => pose === 'alle' || p.pose === pose);
  const groups: { ym: string; items: Photo[] }[] = [];
  for (const p of list) {
    const ym = p.date.slice(0, 7);
    const g = groups[groups.length - 1];
    if (g && g.ym === ym) g.items.push(p);
    else groups.push({ ym, items: [p] });
  }
  const latest = photos[0];
  const first = photos[photos.length - 1];
  return (
    <div className="stack loose">
      <section className="card detail-hero photo-hero" aria-label="Fotos im Überblick">
        <div className="lab-hero-top">
          <span className="icon-tile" aria-hidden="true"><Icon name="camera" /></span>
          <div className="lab-hero-main">
            <span className="caps">Fortschrittsfotos</span>
            <div className="lab-hero-date">{photos.length === 0 ? 'Noch keine Fotos' : photos.length === 1 ? '1 Foto' : `${photos.length} Fotos`}</div>
            <div className="small muted">{latest ? `zuletzt ${relDays(latest.date, today)}${first && first.id !== latest.id ? ` · seit ${fmtDate(first.date)}` : ''}` : 'Gleiches Licht, gleiche Pose, gleicher Abstand.'}</div>
          </div>
        </div>
        <div className="btn-row lab-actions">
          <button className="btn tinted" onClick={() => setSheet('camera')}><Icon name="camera" size={20} /> Foto aufnehmen</button>
          <button className="btn" onClick={() => setSheet('add')}><Icon name="image" /> Aus Mediathek</button>
        </div>
        <div className="photo-privacy">
          <p className="xs subtle photo-lock"><Icon name="lock" size={14} /> Fotos bleiben nur auf diesem Gerät. Sie sind im Backup nur enthalten, wenn du das beim Export auswählst.</p>
          <Switch label="Vorschau unscharf" checked={s.blurThumbs} onChange={(v) => void updateSettings({ blurThumbs: v })} />
        </div>
      </section>

      {photos.length >= 2 ? (
        <Link className="card compare-cta" to="/gesundheit/fotos/vergleich">
          <span className="icon-tile sm-tile" aria-hidden="true"><Icon name="layers" size={18} /></span>
          <span className="grow"><b>Zwei Fotos vergleichen</b><span className="xs muted">Vorher und nachher übereinander legen</span></span>
          <Icon name="chevR" size={18} className="muted" />
        </Link>
      ) : null}

      {photos.length ? <Chips label="Pose" value={pose} onChange={setPose} options={[{ value: 'alle', label: 'Alle' }, ...POSES]} scroll /> : null}
      {groups.length ? groups.map((g) => (
        <section key={g.ym} className="photo-month" aria-label={fmtMonthYear(`${g.ym}-01`)}>
          <h3 className="caps">{fmtMonthYear(`${g.ym}-01`)} <span className="muted">· {g.items.length}</span></h3>
          <div className="photo-grid">{g.items.map((p) => <Thumb key={p.id} p={p} blur={s.blurThumbs} onClick={() => setView(p)} />)}</div>
        </section>
      )) : photos.length ? <Empty art="camera" text="Keine Fotos mit dieser Pose." /> : <Empty art="camera" text="Die Hilfslinien der Kamera helfen, Pose und Abstand bei jedem Foto gleich zu halten. So wird der Vergleich aussagekräftig." />}
      {sheet === 'camera' ? <CameraSheet last={photos} onClose={() => setSheet(null)} /> : null}
      {sheet === 'add' ? <AddPhotoSheet onClose={() => setSheet(null)} /> : null}
      {view ? <PhotoView photo={view} onClose={() => setView(null)} /> : null}
    </div>
  );
}

function PhotoView({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const url = useObjectUrl(photo.blob);
  const toast = useToast();
  return (
    <Sheet title={`${POSES.find((x) => x.value === photo.pose)?.label} · ${fmtDate(photo.date)}`} onClose={onClose} footer={<>
      <button className="btn danger" onClick={async () => { await db.photos.delete(photo.id); toast.show('Foto gelöscht', { undo: async () => { await db.photos.put(photo); } }); onClose(); }}><Icon name="trash" /> Löschen</button>
      <button className="btn" onClick={onClose}>Schließen</button>
    </>}>
      {url ? <img src={url} alt="" style={{ width: '100%', borderRadius: 12 }} /> : null}
      {photo.note ? <p className="silver mt2">{photo.note}</p> : null}
    </Sheet>
  );
}

function AddPhotoSheet({ onClose }: { onClose: () => void }) {
  const today = useToday();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [pose, setPose] = useState<Pose>('vorne');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const preview = useObjectUrl(file);
  const id = useState(uid)[0];
  const [save, busy] = useGuard(async () => {
    if (!file) return;
    try {
      const { blob, thumb } = await fileToBlobs(file);
      await db.photos.put({ id, date, pose, blob, thumb, note: note.trim() || undefined, createdAt: Date.now() });
      toast.show('Foto gespeichert');
      onClose();
    } catch {
      toast.show('Dieses Bildformat kann der Browser nicht lesen. Bitte JPEG oder PNG wählen.', { error: true });
    }
  });
  return (
    <Sheet title="Foto hinzufügen" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={!file || busy} onClick={() => void save()}>Speichern</button></>}>
      <div className="stack">
        <label className="btn block"><Icon name="image" /> Bild wählen<input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        {preview ? <img src={preview} alt="Vorschau" style={{ maxHeight: 300, objectFit: 'contain', borderRadius: 12 }} /> : null}
        <Chips label="Pose" value={pose} onChange={setPose} options={POSES} />
        <DateField label="Datum" value={date} onChange={setDate} max={today} />
        <TextField label="Notiz (optional)" value={note} onChange={setNote} maxLength={200} />
      </div>
    </Sheet>
  );
}

/** Kamera mit Posen-Hilfslinien und halbtransparentem letzten Foto derselben Pose */
function CameraSheet({ last, onClose }: { last: Photo[]; onClose: () => void }) {
  const today = useToday();
  const toast = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [pose, setPose] = useState<Pose>('vorne');
  const [facing, setFacing] = useState<'user' | 'environment'>('environment');
  const [error, setError] = useState<string | null>(null);
  const [ghost, setGhost] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [delay, setDelay] = useState<'0' | '5' | '10'>('0');
  const ref = last.find((p) => p.pose === pose);
  const ghostUrl = useObjectUrl(ghost ? ref?.blob : null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setError('Dieser Browser erlaubt keinen Kamerazugriff. Bitte „Aus Mediathek“ nutzen.'); return; }
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1440 }, height: { ideal: 1920 } }, audio: false });
        if (cancelled) { st.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = st;
        if (videoRef.current) { videoRef.current.srcObject = st; await videoRef.current.play().catch(() => {}); }
        setError(null);
      } catch {
        setError('Kein Kamerazugriff. Erlaube die Kamera in den Browser-Einstellungen oder nutze „Aus Mediathek“.');
      }
    })();
    return () => { cancelled = true; };
  }, [facing]);
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  const capture = async () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    try {
      const blob = await toJpeg(v, v.videoWidth, v.videoHeight, 1800);
      const thumb = await toJpeg(v, v.videoWidth, v.videoHeight, 360, 0.8);
      await db.photos.put({ id: uid(), date: today, pose, blob, thumb, createdAt: Date.now() });
      toast.show('Foto gespeichert');
      onClose();
    } catch {
      toast.show('Foto konnte nicht gespeichert werden.', { error: true });
    }
  };
  const start = () => {
    const n = Number(delay);
    if (!n) { void capture(); return; }
    setCountdown(n);
    let left = n;
    const t = window.setInterval(() => {
      left -= 1;
      if (left <= 0) { window.clearInterval(t); setCountdown(null); void capture(); }
      else setCountdown(left);
    }, 1000);
  };

  return (
    <Sheet title="Foto aufnehmen" onClose={onClose} footer={<>
      <button className="btn" onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>Kamera wechseln</button>
      <button className="btn primary" disabled={!!error || countdown !== null} onClick={start}><Icon name="camera" /> {countdown !== null ? countdown : 'Auslösen'}</button>
    </>}>
      <div className="stack">
        {error ? <div className="notice warn"><Icon name="alert" className="warn" /><span>{error}</span></div> : (
          <div className="camera">
            <video ref={videoRef} playsInline muted style={{ transform: facing === 'user' ? 'scaleX(-1)' : undefined }} />
            {ghostUrl ? <img className="ghost" src={ghostUrl} alt="" /> : null}
            <svg className="guides" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true">
              <g style={{ stroke: C.accent }} strokeOpacity="0.7" strokeWidth="1" strokeDasharray="4 4" fill="none">
                <line x1="150" y1="0" x2="150" y2="400" />
                <line x1="0" y1="70" x2="300" y2="70" />
                <line x1="0" y1="120" x2="300" y2="120" />
                <line x1="0" y1="215" x2="300" y2="215" />
                <line x1="0" y1="310" x2="300" y2="310" />
                <ellipse cx="150" cy="44" rx="26" ry="32" />
              </g>
              <g style={{ fill: C.accent }} fillOpacity="0.85" fontSize="10" fontFamily="sans-serif">
                <text x="4" y="66">Kinn</text><text x="4" y="116">Schultern</text><text x="4" y="211">Hüfte</text><text x="4" y="306">Knie</text>
              </g>
            </svg>
            {countdown !== null ? <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 72, fontWeight: 700, color: '#fff' }}>{countdown}</div> : null}
          </div>
        )}
        <Chips label="Pose" value={pose} onChange={setPose} options={POSES} />
        <div className="row between wrap">
          <Chips label="Selbstauslöser" value={delay} onChange={setDelay} options={[{ value: '0', label: 'sofort' }, { value: '5', label: '5 s' }, { value: '10', label: '10 s' }]} />
          {ref ? <button className="btn ghost sm" aria-pressed={ghost} onClick={() => setGhost(!ghost)}>{ghost ? 'Letztes Foto aus' : 'Letztes Foto ein'}</button> : null}
        </div>
        <p className="xs muted">Kopf in die Ellipse, Schultern und Hüfte an die Linien. {ref ? 'Das letzte Foto dieser Pose liegt halbtransparent darüber.' : ''}</p>
      </div>
    </Sheet>
  );
}
