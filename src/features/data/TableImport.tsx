import { useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import { db } from '../../db/db';
import { Sheet } from '../../ui/Sheet';
import { SelectField, Switch } from '../../ui/fields';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/toast';
import { useGuard, useToday } from '../../lib/hooks';
import { buildBodyRows, buildLabRows, guessColumn, splitHeader, type Grid } from '../../lib/importer';
import { BODY_LABEL, type BodyType } from '../../db/types';
import { CM_PER_IN, KG_PER_LB, fmtNum } from '../../lib/num';
import { MGDL_PER_MMOL } from '../../lib/body';
import { uid } from '../../lib/id';
import { fmtDate } from '../../lib/date';

type Target = 'koerper' | 'labor';
const BODY_TYPES = Object.keys(BODY_LABEL) as BodyType[];
const LENGTH_TYPES: BodyType[] = ['waist', 'chest', 'arm', 'thigh', 'calf', 'hips', 'neck', 'shoulders'];

async function readGrid(file: File): Promise<Grid> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx')) {
    const { readSheet } = await import('read-excel-file/browser');
    return (await readSheet(file)) as Grid;
  }
  if (name.endsWith('.xls')) throw new Error('Das alte Excel-Format .xls wird nicht unterstützt. Bitte als .xlsx oder CSV speichern.');
  const text = await file.text();
  const res = Papa.parse<string[]>(text.replace(/^﻿/, ''), { skipEmptyLines: 'greedy' });
  if (res.errors.length && !res.data.length) throw new Error('Die CSV-Datei konnte nicht gelesen werden.');
  return res.data;
}

/** CSV/Excel → Körper- oder Laborwerte, mit Spaltenzuordnung, Vorschau und Prüfung */
export function TableImportSheet({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const today = useToday();
  const fileRef = useRef<HTMLInputElement>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [fileName, setFileName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [hasHeader, setHasHeader] = useState(true);
  const [target, setTarget] = useState<Target>('koerper');
  const [bodyType, setBodyType] = useState<BodyType>('weight');
  const [fileUnit, setFileUnit] = useState<'kg' | 'lb' | 'cm' | 'in' | 'mg/dL' | 'mmol/L'>('kg');
  const [map, setMap] = useState<Record<string, number>>({});

  const split = useMemo(() => (grid ? splitHeader(grid, hasHeader) : null), [grid, hasHeader]);
  const headers = split?.headers ?? [];
  const col = (k: string, words: string[]) => (k in map ? map[k]! : guessColumn(headers, words));
  const bodyMap = { date: col('date', ['datum', 'date', 'tag']), time: col('time', ['uhrzeit', 'zeit', 'time']), value: col('value', ['gewicht', 'weight', 'wert', 'value', 'körperfett', 'fett', 'umfang']), value2: col('value2', ['diastol', 'unten', 'dia']), note: col('note', ['notiz', 'note', 'kommentar', 'bemerkung']) };
  const labMap = { date: col('date', ['datum', 'date', 'abnahme']), name: col('name', ['marker', 'parameter', 'analyt', 'name', 'test']), value: col('value', ['wert', 'ergebnis', 'value', 'result']), unit: col('unit', ['einheit', 'unit']), ref: col('ref', ['referenz', 'normbereich', 'norm', 'reference', 'ref']), lab: col('lab', ['labor', 'lab']) };

  const factor = target === 'koerper' ? (bodyType === 'weight' && fileUnit === 'lb' ? KG_PER_LB : LENGTH_TYPES.includes(bodyType) && fileUnit === 'in' ? CM_PER_IN : bodyType === 'glucose' && fileUnit === 'mmol/L' ? MGDL_PER_MMOL : 1) : 1;
  const result = useMemo(() => {
    if (!split) return null;
    return target === 'koerper' ? buildBodyRows(split.rows, bodyMap, bodyType, factor, today) : buildLabRows(split.rows, labMap, today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [split, target, bodyType, factor, today, JSON.stringify(bodyMap), JSON.stringify(labMap)]);

  const onFile = async (f: File | undefined) => {
    setErr(null); setGrid(null); setMap({});
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) { setErr('Die Datei ist zu groß (max. 20 MB).'); return; }
    setFileName(f.name);
    try {
      const g = await readGrid(f);
      if (!g.length) throw new Error('Die Datei enthält keine Zeilen.');
      setGrid(g.slice(0, 20001));
    } catch (e) { setErr(e instanceof Error ? e.message : 'Datei konnte nicht gelesen werden.'); }
  };

  const [run, busy] = useGuard(async () => {
    if (!result || !result.ok.length) return;
    let added = 0; let dup = 0;
    if (target === 'koerper') {
      const existing = await db.body.where('type').equals(bodyType).toArray();
      const seen = new Set(existing.map((b) => `${b.date}|${b.time ?? ''}|${Math.round(b.value * 100)}`));
      const rows = [];
      for (const r of result.ok as ReturnType<typeof buildBodyRows>['ok']) {
        const k = `${r.date}|${r.time ?? ''}|${Math.round(r.value * 100)}`;
        if (seen.has(k)) { dup++; continue; }
        seen.add(k);
        rows.push({ id: uid(), type: bodyType, date: r.date, time: r.time, value: r.value, value2: r.value2, note: r.note, createdAt: Date.now() });
      }
      await db.body.bulkAdd(rows);
      added = rows.length;
    } else {
      const lab = result.ok as ReturnType<typeof buildLabRows>['ok'];
      await db.transaction('rw', db.labPanels, db.labValues, async () => {
        const panels = await db.labPanels.where('status').equals('erfasst').toArray();
        const values = await db.labValues.toArray();
        const panelFor = new Map<string, string>(); // date|lab → panelId
        for (const p of panels) panelFor.set(`${p.date}|${(p.lab ?? '').toLowerCase()}`, p.id);
        const seen = new Set(values.map((v) => `${v.panelId}|${v.name.toLowerCase()}|${v.raw}|${v.unit}`));
        for (const r of lab) {
          const pk = `${r.date}|${r.lab.toLowerCase()}`;
          let pid = panelFor.get(pk);
          if (!pid) {
            pid = uid();
            await db.labPanels.add({ id: pid, status: 'erfasst', date: r.date, lab: r.lab || undefined, createdAt: Date.now() });
            panelFor.set(pk, pid);
          }
          const vk = `${pid}|${r.name.toLowerCase()}|${r.raw}|${r.unit}`;
          if (seen.has(vk)) { dup++; continue; }
          seen.add(vk);
          await db.labValues.add({ id: uid(), panelId: pid, markerId: r.markerId, name: r.name, raw: r.raw, qualifier: r.qualifier, value: r.value, unit: r.unit, refType: r.refType, refLow: r.refLow, refHigh: r.refHigh, refRaw: r.refRaw || undefined, createdAt: Date.now() });
          added++;
        }
      });
    }
    toast.show(`${added} Werte importiert${dup ? `, ${dup} doppelte übersprungen` : ''}`);
    onClose();
  });

  const colOpts = [{ value: '-1', label: '– keine –' }, ...headers.map((h, i) => ({ value: String(i), label: h }))];
  const mapSel = (k: string, label: string, value: number) => (
    <SelectField key={k} label={label} value={String(value)} onChange={(v) => setMap((m) => ({ ...m, [k]: Number(v) }))} options={colOpts} />
  );
  const unitOpts = bodyType === 'weight' ? [{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }] : LENGTH_TYPES.includes(bodyType) ? [{ value: 'cm', label: 'cm' }, { value: 'in', label: 'Zoll' }] : bodyType === 'glucose' ? [{ value: 'mg/dL', label: 'mg/dL' }, { value: 'mmol/L', label: 'mmol/L' }] : null;

  return (
    <Sheet title="Tabelle importieren" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={!result?.ok.length || busy} onClick={() => void run()}>{result?.ok.length ? `${result.ok.length} Werte importieren` : 'Importieren'}</button></>}>
      <div className="stack">
        <input ref={fileRef} type="file" accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" aria-label="Tabellendatei wählen" onChange={(e) => void onFile(e.target.files?.[0])} />
        <button className="btn" onClick={() => fileRef.current?.click()}><Icon name="file" size={18} /> {fileName ? `Andere Datei (${fileName})` : 'CSV- oder Excel-Datei wählen'}</button>
        {err ? <div className="notice danger" role="alert"><Icon name="alert" className="danger" /><span>{err}</span></div> : null}
        {split ? (
          <>
            <Switch label="Erste Zeile enthält Überschriften" checked={hasHeader} onChange={(v) => { setHasHeader(v); setMap({}); }} />
            <SelectField label="Was enthält die Datei?" value={target} onChange={(v) => { setTarget(v); setMap({}); }} options={[{ value: 'koerper', label: 'Körperwerte' }, { value: 'labor', label: 'Laborwerte' }]} />
            {target === 'koerper' ? (
              <>
                <div className="form-row">
                  <SelectField label="Art" value={bodyType} onChange={(v) => { setBodyType(v); setFileUnit(v === 'weight' ? 'kg' : v === 'glucose' ? 'mg/dL' : 'cm'); }} options={BODY_TYPES.map((t) => ({ value: t, label: BODY_LABEL[t] }))} />
                  {unitOpts ? <SelectField label="Einheit in der Datei" value={fileUnit} onChange={(v) => setFileUnit(v as typeof fileUnit)} options={unitOpts} /> : <span />}
                </div>
                <div className="form-row">
                  {mapSel('date', 'Spalte Datum', bodyMap.date)}
                  {mapSel('value', bodyType === 'bp' ? 'Spalte oberer Wert' : 'Spalte Wert', bodyMap.value)}
                  {bodyType === 'bp' ? mapSel('value2', 'Spalte unterer Wert', bodyMap.value2) : null}
                  {mapSel('time', 'Spalte Uhrzeit (optional)', bodyMap.time)}
                  {mapSel('note', 'Spalte Notiz (optional)', bodyMap.note)}
                </div>
              </>
            ) : (
              <>
                <div className="form-row">
                  {mapSel('date', 'Spalte Datum', labMap.date)}
                  {mapSel('name', 'Spalte Marker', labMap.name)}
                  {mapSel('value', 'Spalte Wert', labMap.value)}
                  {mapSel('unit', 'Spalte Einheit', labMap.unit)}
                  {mapSel('ref', 'Spalte Referenz (optional)', labMap.ref)}
                  {mapSel('lab', 'Spalte Labor (optional)', labMap.lab)}
                </div>
                <p className="small muted">Werte und Referenzen werden genau so übernommen, wie sie in der Datei stehen. Werte vom selben Tag und Labor landen in einem Befund.</p>
              </>
            )}
            {result ? (
              <div className="card raised stack tight" aria-live="polite">
                <strong>Vorschau</strong>
                <span className="small"><span className="ok">{result.ok.length} gültig</span>{result.errors.length ? <> · <span className="warn">{result.errors.length} mit Fehlern (werden übersprungen)</span></> : null}</span>
                {result.ok.length ? (
                  <div className="report-scroll">
                    <table className="tbl small">
                      <thead><tr><th>Datum</th>{target === 'labor' ? <><th>Marker</th><th>Wert</th><th>Referenz</th></> : <th style={{ textAlign: 'right' }}>Wert</th>}</tr></thead>
                      <tbody>
                        {result.ok.slice(0, 8).map((r) => (
                          <tr key={r.line}>
                            <td>{fmtDate(r.date)}</td>
                            {'name' in r ? <><td>{r.name}{r.markerId ? '' : ' *'}</td><td>{r.raw} {r.unit}</td><td>{r.refRaw || '–'}</td></>
                              : <td style={{ textAlign: 'right' }}>{fmtNum(r.value, 2)}{r.value2 != null ? `/${fmtNum(r.value2, 0)}` : ''} {bodyType === 'weight' ? 'kg' : LENGTH_TYPES.includes(bodyType) ? 'cm' : ''}</td>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
                {target === 'labor' && result.ok.some((r) => 'markerId' in r && !r.markerId) ? <span className="small muted">* Marker oder Einheit nicht im Katalog – wird als eigener Wert ohne Umrechnung gespeichert.</span> : null}
                {result.errors.slice(0, 5).map((e) => <span key={e.row} className="small warn">Zeile {e.row + (hasHeader ? 1 : 0)}: {e.message}</span>)}
                {result.errors.length > 5 ? <span className="small muted">… und {result.errors.length - 5} weitere</span> : null}
              </div>
            ) : null}
          </>
        ) : <p className="small muted">Unterstützt: CSV (Komma oder Semikolon) und Excel (.xlsx). Datumsformate wie 01.03.2024 oder 2024-03-01, Dezimalkomma oder -punkt.</p>}
      </div>
    </Sheet>
  );
}
