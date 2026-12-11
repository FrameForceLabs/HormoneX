import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { markerKey, markerName, valueState } from './lab';
import { MARKER_BY_ID, convert, refLabel, unitDecimals } from '../../lib/units';
import { LineChart } from '../../ui/charts';
import { C } from '../../ui/tokens';
import { fmtDate, fmtShort, localDate, toDateTime } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { Chips } from '../../ui/fields';
import { useProtocol } from '../protocol/data';
import { useSettings } from '../../lib/hooks';
import { Icon } from '../../ui/Icon';
import { Empty } from '../../ui/common';

/** Verlauf eines Markers mit Referenzband und Phasenmarken. Umrechnung nur, wenn sicher möglich. */
export default function MarkerTrend() {
  const { key = '' } = useParams();
  const k = decodeURIComponent(key);
  const s = useSettings();
  const { phases } = useProtocol();
  const d = useLiveQuery(async () => ({ values: await db.labValues.toArray(), panels: await db.labPanels.toArray() }), []);
  const marker = MARKER_BY_ID.get(k);
  const rows = useMemo(() => {
    if (!d) return [];
    const pm = new Map(d.panels.map((p) => [p.id, p]));
    return d.values.filter((v) => markerKey(v) === k).map((v) => ({ v, p: pm.get(v.panelId)! })).filter((r) => r.p && r.p.status === 'erfasst').sort((a, b) => a.p.date.localeCompare(b.p.date));
  }, [d, k]);
  const units = marker ? marker.units.map((u) => u.unit) : [...new Set(rows.map((r) => r.v.unit))];
  const defaultUnit = rows.length ? rows[rows.length - 1]!.v.unit : units[0] ?? '';
  const [unit, setUnit] = useState<string | null>(null);
  const u = unit ?? (marker && !marker.units.some((x) => x.unit === defaultUnit) ? marker.units[0]!.unit : defaultUnit);

  const conv = rows.map((r) => ({ ...r, cv: convert(r.v.markerId, r.v.value, r.v.unit, u) }));
  const plotted = conv.filter((r) => r.cv !== null);
  const excluded = conv.filter((r) => r.cv === null);
  const last = plotted[plotted.length - 1];
  const band = (() => {
    if (!last) return null;
    const v = last.v;
    const lo = v.refLow != null ? convert(v.markerId, v.refLow, v.unit, u) : null;
    const hi = v.refHigh != null ? convert(v.markerId, v.refHigh, v.unit, u) : null;
    if (v.refType === 'range' && lo !== null && hi !== null) return { low: lo, high: hi, label: `Referenz laut Befund vom ${fmtShort(last.p.date)}` };
    return null;
  })();
  const dec = unitDecimals(marker?.id, u);
  const name = markerName(k, rows[0]?.v.name);
  const xs = plotted.map((r) => toDateTime(r.p.date).getTime());
  const phaseMarks = phases.filter((p) => xs.length && toDateTime(p.start).getTime() >= Math.min(...xs) - 30 * 864e5 && toDateTime(p.start).getTime() <= Math.max(...xs)).map((p) => ({ x: toDateTime(p.start).getTime(), label: p.type }));

  return (
    <Page title={name} back="/gesundheit/labor">
      <div className="stack loose">
        <div><div className="caps">{marker?.category ?? 'Eigener Marker'}</div><h1>{name}</h1></div>
        {units.length > 1 ? <Chips label="Einheit" value={u} onChange={setUnit} options={units.map((x) => ({ value: x, label: x }))} /> : null}
        {plotted.length ? (
          <div className="card">
            <LineChart ariaLabel={`Verlauf ${name}`} height={210}
              series={[{ id: 'v', points: plotted.map((r) => ({ x: toDateTime(r.p.date).getTime(), y: r.cv! })), color: C.accent, dots: true, label: `${name} (${u})` }]}
              band={band} markers={phaseMarks}
              fmtX={(x) => fmtShort(localDate(new Date(x)))} fmtY={(y) => fmtNum(y, dec)} />
            <p className="xs muted mt1">Senkrechte Linien: Beginn einer Phase. Das Band zeigt die Referenz des letzten Befunds{band ? '' : ' (nicht vorhanden oder nicht umrechenbar)'}.</p>
          </div>
        ) : <Empty text="Keine Werte in dieser Einheit." />}
        {excluded.length ? (
          <div className="notice"><Icon name="info" className="muted" /><span>{excluded.length} Wert{excluded.length === 1 ? '' : 'e'} in anderer, nicht sicher umrechenbarer Einheit ({[...new Set(excluded.map((r) => r.v.unit))].join(', ')}) – nicht im Diagramm.</span></div>
        ) : null}
        <ul className="list">
          {[...conv].reverse().map((r) => {
            const st = valueState(r.v);
            return (
              <li key={r.v.id}>
                <Link to={`/gesundheit/labor/panel/${r.p.id}`} className="li">
                  <div className="li-main">
                    <div className="li-title">{fmtDate(r.p.date)}{r.p.lab ? ` · ${r.p.lab}` : ''}</div>
                    <div className="li-sub">Ref. {r.v.refRaw || refLabel({ type: r.v.refType, low: r.v.refLow, high: r.v.refHigh }, r.v.unit, (n) => fmtNum(n, 4))}{r.cv !== null && r.v.unit !== u ? ` · = ${fmtNum(r.cv, dec)} ${u}` : ''}</div>
                    {s.labRangeHint && (st === 'oberhalb' || st === 'unterhalb') ? <div className="small warn row" style={{ gap: 4 }}><Icon name="alert" size={14} /> außerhalb des Laborbereichs</div> : null}
                  </div>
                  <div className="li-end num">{r.v.raw} <span className="small muted">{r.v.unit}</span></div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </Page>
  );
}
