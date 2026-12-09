import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { useObjectUrl, useSettings } from '../../lib/hooks';
import { diffDays, fmtDate } from '../../lib/date';
import { Empty } from '../../ui/common';
import { POSES } from './Photos';
import { fmtKg } from '../../lib/display';
import type { Photo } from '../../db/types';

/** Regler blendet flüssig zwischen zwei Fotos über */
export default function PhotoCompare() {
  const s = useSettings();
  const photos = useLiveQuery(() => db.photos.orderBy('date').toArray(), []);
  const weights = useLiveQuery(() => db.body.where('type').equals('weight').toArray(), []) ?? [];
  const [aId, setA] = useState<string | null>(null);
  const [bId, setB] = useState<string | null>(null);
  const [mix, setMix] = useState(50);
  if (!photos) return <Page title="Vergleich" back="/gesundheit/fotos"><span /></Page>;
  if (photos.length < 2) return <Page title="Vergleich" back="/gesundheit/fotos"><Empty text="Für einen Vergleich braucht es mindestens zwei Fotos." /></Page>;
  const a = photos.find((p) => p.id === aId) ?? photos[0]!;
  const sameAsA = photos.filter((p) => p.pose === a.pose && p.id !== a.id);
  const b = photos.find((p) => p.id === bId) ?? sameAsA[sameAsA.length - 1] ?? photos[photos.length - 1]!;
  const wAt = (p: Photo) => weights.filter((w) => Math.abs(diffDays(w.date, p.date)) <= 3).sort((x, y) => Math.abs(diffDays(x.date, p.date)) - Math.abs(diffDays(y.date, p.date)))[0];
  const label = (p: Photo) => `${fmtDate(p.date)} · ${POSES.find((x) => x.value === p.pose)?.label}`;

  return (
    <Page title="Fotovergleich" back="/gesundheit/fotos">
      <div className="stack loose">
        <h1>Fotovergleich</h1>
        <div className="form-row">
          <div className="field"><label htmlFor="pa">Vorher</label>
            <select id="pa" className="select" value={a.id} onChange={(e) => setA(e.target.value)}>{photos.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}</select></div>
          <div className="field"><label htmlFor="pb">Nachher</label>
            <select id="pb" className="select" value={b.id} onChange={(e) => setB(e.target.value)}>{photos.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}</select></div>
        </div>
        <Overlay a={a} b={b} mix={mix} />
        <div className="field">
          <label htmlFor="mix" className="row between"><span>Vorher</span><span className="num muted">{mix} %</span><span>Nachher</span></label>
          <input id="mix" type="range" min={0} max={100} value={mix} onChange={(e) => setMix(Number(e.target.value))} aria-valuetext={`${mix} Prozent Nachher`} />
        </div>
        <div className="kpis">
          <div className="kpi"><div className="label">Abstand</div><div className="mid num">{Math.abs(diffDays(a.date, b.date))} Tage</div></div>
          <div className="kpi"><div className="label">Gewicht vorher</div><div className="mid num">{wAt(a) ? fmtKg(wAt(a)!.value, s) : '–'}</div></div>
          <div className="kpi"><div className="label">Gewicht nachher</div><div className="mid num">{wAt(b) ? fmtKg(wAt(b)!.value, s) : '–'}</div></div>
        </div>
      </div>
    </Page>
  );
}

function Overlay({ a, b, mix }: { a: Photo; b: Photo; mix: number }) {
  const ua = useObjectUrl(a.blob);
  const ub = useObjectUrl(b.blob);
  return (
    <div className="compare" role="img" aria-label={`Überblendung ${fmtDate(a.date)} und ${fmtDate(b.date)}`}>
      {ua ? <img src={ua} alt="" /> : null}
      {ub ? <img src={ub} alt="" style={{ opacity: mix / 100 }} /> : null}
    </div>
  );
}
