import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { useSettings, useToday } from '../../lib/hooks';
import { addDays, addMonths, diffDays, fmtDate, localDate } from '../../lib/date';
import { adherence, buildRange, frequencyLabel, groupVersions, STATUS_LABEL, versionAt, type DayItem } from '../../lib/schedule';
import { DateField, SelectField } from '../../ui/fields';
import { Icon } from '../../ui/Icon';
import { fmtNum, fmtSigned } from '../../lib/num';
import { BODY_LABEL, ROUTE_SHORT, SLOT_LABEL, type BodyType } from '../../db/types';
import { bodyDecimals, bodyToDisplay, fmtBody } from '../../lib/body';
import { valueState } from '../health/lab';
import { SCALES, SIDE_EFFECTS, ERECTION } from '../../data/scales';
import { sumMacros } from '../../lib/nutrition';
import { volume, workSets } from '../../lib/training';
import { useProtocol } from '../protocol/data';

type Range = '28' | '90' | '180' | '365' | 'eigen';
type Section = 'protokoll' | 'koerper' | 'labor' | 'befinden' | 'training' | 'ernaehrung' | 'notizen';
const SECTIONS: { key: Section; label: string }[] = [
  { key: 'protokoll', label: 'Protokoll und Einnahmen' }, { key: 'labor', label: 'Laborwerte' }, { key: 'koerper', label: 'Körperwerte' },
  { key: 'befinden', label: 'Befinden' }, { key: 'training', label: 'Training' }, { key: 'ernaehrung', label: 'Ernährung' }, { key: 'notizen', label: 'Notizen' }
];

/** Druckbarer Bericht für Arzt oder Coach. Weiß, schmale Tabellen, unbestätigte Einnahmen ausdrücklich gekennzeichnet. */
export default function Report() {
  const today = useToday();
  const [range, setRange] = useState<Range>('90');
  const [from, setFrom] = useState(addMonths(today, -3));
  const [to, setTo] = useState(today);
  const [on, setOn] = useState<Record<Section, boolean>>({ protokoll: true, labor: true, koerper: true, befinden: true, training: false, ernaehrung: false, notizen: false });
  const f = range === 'eigen' ? from : addDays(today, -Number(range) + 1);
  const t = range === 'eigen' ? to : today;
  const valid = f <= t && diffDays(f, t) <= 366 * 3;

  return (
    <Page title="Bericht" back="/daten">
      <div className="stack loose">
        <div className="stack no-print">
          <h1>Bericht</h1>
          <p className="small muted">Für Arzttermin oder Coach. Über „Drucken“ kannst du ihn auch als PDF sichern (iPhone: Teilen → Drucken → mit zwei Fingern aufziehen).</p>
          <SelectField label="Zeitraum" value={range} onChange={setRange} options={[{ value: '28', label: 'Letzte 4 Wochen' }, { value: '90', label: 'Letzte 3 Monate' }, { value: '180', label: 'Letzte 6 Monate' }, { value: '365', label: 'Letzte 12 Monate' }, { value: 'eigen', label: 'Eigener Zeitraum' }]} />
          {range === 'eigen' ? (
            <div className="form-row">
              <DateField label="Von" value={from} max={today} onChange={setFrom} />
              <DateField label="Bis" value={to} max={today} onChange={setTo} error={from > to ? '„Bis“ liegt vor „Von“.' : null} />
            </div>
          ) : null}
          <div className="field"><span className="label">Abschnitte</span>
            <div className="chips">{SECTIONS.map((s) => <button key={s.key} type="button" className="chip" aria-pressed={on[s.key]} onClick={() => setOn((o) => ({ ...o, [s.key]: !o[s.key] }))}>{on[s.key] ? <Icon name="check" size={15} stroke={2.4} /> : null}{s.label}</button>)}</div>
          </div>
          <button className="btn primary" disabled={!valid} onClick={() => window.print()}><Icon name="file" size={18} /> Drucken oder als PDF sichern</button>
        </div>
        {valid ? <ReportBody from={f} to={t} on={on} /> : <p className="small danger no-print" role="alert">Bitte einen gültigen Zeitraum (höchstens 3 Jahre) wählen.</p>}
      </div>
    </Page>
  );
}

function ReportBody({ from, to, on }: { from: string; to: string; on: Record<Section, boolean> }) {
  const s = useSettings();
  const today = useToday();
  const proto = useProtocol();
  const d = useLiveQuery(async () => {
    const workouts = (await db.workouts.where('date').between(from, to, true, true).toArray()).filter((w) => w.status === 'fertig');
    const sets = workouts.length ? await db.sets.where('workoutId').anyOf(workouts.map((w) => w.id)).toArray() : [];
    const panels = (await db.labPanels.where('date').between(from, to, true, true).toArray()).filter((p) => p.status === 'erfasst').sort((a, b) => a.date.localeCompare(b.date));
    const values = panels.length ? await db.labValues.where('panelId').anyOf(panels.map((p) => p.id)).toArray() : [];
    return {
      body: await db.body.where('date').between(from, to, true, true).toArray(),
      checkins: await db.checkins.where('date').between(from, to, true, true).toArray(),
      meals: await db.mealItems.where('date').between(from, to, true, true).toArray(),
      notes: await db.notes.where('date').between(from, to, true, true).sortBy('date'),
      cardio: await db.cardio.where('date').between(from, to, true, true).toArray(),
      hkDays: await db.healthDays.where('date').between(from, to, true, true).toArray(),
      hkWorkouts: await db.healthWorkouts.where('date').between(from, to, true, true).sortBy('date'),
      workouts, sets, panels, values
    };
  }, [from, to]);

  const days = useMemo(() => (on.protokoll && proto.loaded ? buildRange(from, to, today, proto) : new Map<string, DayItem[]>()), [on.protokoll, proto, from, to, today]);
  const perEntry = useMemo(() => {
    const m = new Map<string, { name: string; items: ReturnType<typeof adherence>; sums: Map<string, number> }>();
    const all = [...days.values()].flat();
    for (const it of all) {
      const cur = m.get(it.entryId) ?? { name: it.name, items: { taken: 0, skipped: 0, open: 0, unconfirmed: 0, total: 0 }, sums: new Map<string, number>() };
      cur.items.total++;
      if (it.display === 'taken') { cur.items.taken++; cur.sums.set(it.unit, (cur.sums.get(it.unit) ?? 0) + it.amount); }
      else if (it.display === 'skipped') cur.items.skipped++;
      else if (it.display === 'unconfirmed') cur.items.unconfirmed++;
      else cur.items.open++;
      m.set(it.entryId, cur);
    }
    return [...m.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, 'de'));
  }, [days]);
  const deviations = useMemo(() => [...days.values()].flat().filter((it) => it.display === 'skipped' || it.display === 'unconfirmed'), [days]);
  const byEntry = useMemo(() => groupVersions(proto.versions), [proto.versions]);

  if (!d) return null;
  const relevantEntries = proto.entries.filter((e) => e.startDate <= to && (!e.endDate || e.endDate >= from)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const phases = proto.phases.filter((p) => p.start <= to && (!p.end || p.end >= from)).sort((a, b) => a.start.localeCompare(b.start));
  const bodyTypes = [...new Set(d.body.map((b) => b.type))] as BodyType[];
  const fmtB = (type: BodyType, v: number, v2?: number | null) => fmtBody(type, v, v2, s);
  const hkAvg = (k: 'kcal' | 'protein' | 'carbs' | 'fat') => avg(d.hkDays.map((x) => x[k]));
  const mealDays = new Set(d.meals.map((m) => m.date));
  const mealSum = sumMacros(d.meals);
  const avg = (vals: (number | null | undefined)[]) => { const x = vals.filter((v): v is number => typeof v === 'number'); return x.length ? { mean: x.reduce((a, b) => a + b, 0) / x.length, n: x.length } : null; };

  return (
    <article className="report" aria-label="Bericht">
      <header>
        <h1>HormoneX – Bericht</h1>
        <p className="muted">Zeitraum {fmtDate(from)} bis {fmtDate(to)} · erstellt am {fmtDate(localDate())}</p>
        <p className="muted" style={{ marginTop: 6 }}>Selbst geführtes Logbuch, keine ärztliche Bewertung. Als „unbestätigt“ markierte Einnahmen waren geplant, wurden aber weder als genommen noch als ausgelassen bestätigt. Rechenmodelle sind nicht enthalten.</p>
      </header>

      {on.protokoll ? (
        <section>
          <h2>Protokoll</h2>
          {phases.length ? <p>Phasen: {phases.map((p) => `${p.name} (${fmtDate(p.start)}–${p.end ? fmtDate(p.end) : 'laufend'})`).join('; ')}</p> : null}
          {relevantEntries.length ? (
            <div className="report-scroll"><table>
              <thead><tr><th>Eintrag</th><th>Menge</th><th>Häufigkeit</th><th>Tageszeit</th><th>Weg</th><th>Gültig</th></tr></thead>
              <tbody>
                {relevantEntries.flatMap((e) => {
                  const vs = (byEntry.get(e.id) ?? []).filter((v) => v.validFrom <= to).sort((a, b) => a.validFrom.localeCompare(b.validFrom));
                  const startV = versionAt(vs, from);
                  const shown = vs.filter((v) => v.validFrom > from || v === startV);
                  return shown.map((v, i) => (
                    <tr key={v.id}>
                      <td>{i === 0 ? e.name : ''}</td><td>{fmtNum(v.dose, 3)} {v.unit}</td><td>{frequencyLabel(v.frequency)}</td>
                      <td>{v.slots.map((x) => SLOT_LABEL[x]).join(', ')}</td><td>{ROUTE_SHORT[v.route]}</td>
                      <td>ab {fmtDate(v.validFrom > e.startDate ? v.validFrom : e.startDate)}{e.endDate && i === shown.length - 1 ? ` bis ${fmtDate(e.endDate)}` : ''}</td>
                    </tr>
                  ));
                })}
              </tbody>
            </table></div>
          ) : <p className="muted">Keine Einträge im Zeitraum.</p>}
          {perEntry.length ? (
            <>
              <h3 style={{ marginTop: 12, fontSize: 14 }}>Einnahmen im Zeitraum</h3>
              <div className="report-scroll"><table>
                <thead><tr><th>Eintrag</th><th>geplant</th><th>genommen</th><th>ausgelassen</th><th>unbestätigt</th><th>Summe genommen</th></tr></thead>
                <tbody>{perEntry.map(([id, x]) => (
                  <tr key={id}><td>{x.name}</td><td>{x.items.total}</td><td>{x.items.taken}</td><td>{x.items.skipped}</td><td>{x.items.unconfirmed}{x.items.open ? ` (+${x.items.open} offen)` : ''}</td>
                    <td>{[...x.sums.entries()].map(([u, v]) => `${fmtNum(v, 2)} ${u}`).join(', ') || '–'}</td></tr>
                ))}</tbody>
              </table></div>
              {deviations.length ? (
                <>
                  <h3 style={{ marginTop: 12, fontSize: 14 }}>Nicht genommene oder unbestätigte Einnahmen</h3>
                  <table>
                    <thead><tr><th>Eintrag</th><th>Status</th><th>Tage</th></tr></thead>
                    <tbody>{groupDeviations(deviations).map((g) => (
                      <tr key={g.key}><td>{g.name}</td><td>{STATUS_LABEL[g.status]} ({g.dates.length})</td><td>{g.dates.map((x) => fmtDate(x).slice(0, 6)).join(', ')}</td></tr>
                    ))}</tbody>
                  </table>
                </>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}

      {on.labor ? (
        <section>
          <h2>Laborwerte</h2>
          {d.panels.length ? d.panels.map((p) => {
            const vals = d.values.filter((v) => v.panelId === p.id).sort((a, b) => a.name.localeCompare(b.name, 'de'));
            return (
              <div key={p.id} style={{ marginTop: 8 }}>
                <strong>{fmtDate(p.date)}{p.time ? `, ${p.time} Uhr` : ''}{p.lab ? ` · ${p.lab}` : ''}{p.fasting === true ? ' · nüchtern' : p.fasting === false ? ' · nicht nüchtern' : ''}</strong>
                {vals.length ? (
                  <div className="report-scroll"><table>
                    <thead><tr><th>Marker</th><th>Wert</th><th>Referenz laut Befund</th><th>Lage</th></tr></thead>
                    <tbody>{vals.map((v) => {
                      const st = valueState(v);
                      const ref = v.refRaw || (v.refType === 'range' ? `${fmtNum(v.refLow ?? 0, 4)}–${fmtNum(v.refHigh ?? 0, 4)}` : v.refType === 'lt' ? `< ${fmtNum(v.refHigh ?? 0, 4)}` : v.refType === 'gt' ? `> ${fmtNum(v.refLow ?? 0, 4)}` : '–');
                      return <tr key={v.id}><td>{v.name}</td><td>{v.raw} {v.unit}</td><td>{ref}{ref !== '–' ? ` ${v.unit}` : ''}</td><td>{st === 'innerhalb' ? 'innerhalb' : st === 'oberhalb' ? 'oberhalb ↑' : st === 'unterhalb' ? 'unterhalb ↓' : '–'}</td></tr>;
                    })}</tbody>
                  </table></div>
                ) : <p className="muted">Keine Werte erfasst.</p>}
              </div>
            );
          }) : <p className="muted">Keine Bluttests im Zeitraum.</p>}
        </section>
      ) : null}

      {on.koerper ? (
        <section>
          <h2>Körperwerte</h2>
          {bodyTypes.length ? (
            <div className="report-scroll"><table>
              <thead><tr><th>Wert</th><th>Erster</th><th>Letzter</th><th>Änderung</th><th>Anzahl</th></tr></thead>
              <tbody>{bodyTypes.map((type) => {
                const xs = d.body.filter((b) => b.type === type).sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
                const a = xs[0]!; const z = xs[xs.length - 1]!;
                const unitDelta = bodyToDisplay(type, z.value, s) - bodyToDisplay(type, a.value, s);
                return <tr key={type}><td>{BODY_LABEL[type]}</td><td>{fmtB(type, a.value, a.value2)}<br /><span className="muted">{fmtDate(a.date)}</span></td><td>{fmtB(type, z.value, z.value2)}<br /><span className="muted">{fmtDate(z.date)}</span></td>
                  <td>{xs.length > 1 && type !== 'bp' ? fmtSigned(unitDelta, bodyDecimals(type, s)) : '–'}</td><td>{xs.length}</td></tr>;
              })}</tbody>
            </table></div>
          ) : <p className="muted">Keine Körperwerte im Zeitraum.</p>}
        </section>
      ) : null}

      {on.befinden ? (
        <section>
          <h2>Befinden</h2>
          {d.checkins.length ? (
            <>
              <p className="muted">{d.checkins.length} Check-ins. Durchschnitt nur über erfasste Tage.</p>
              <div className="report-scroll"><table>
                <thead><tr><th>Merkmal</th><th>Durchschnitt</th><th>erfasst</th></tr></thead>
                <tbody>
                  {SCALES.map((sc) => { const a = avg(d.checkins.map((c) => c[sc.key])); return a ? <tr key={sc.key}><td>{sc.label} (1–5)</td><td>{fmtNum(a.mean, 1)}</td><td>{a.n}×</td></tr> : null; })}
                  {s.checkinExtras.sideEffects ? SIDE_EFFECTS.map((x) => { const a = avg(d.checkins.map((c) => c[x.key])); return a ? <tr key={x.key}><td>{x.label} (0–3)</td><td>{fmtNum(a.mean, 1)}</td><td>{a.n}×</td></tr> : null; }) : null}
                  {s.checkinExtras.erection ? ERECTION.map((x) => { const a = avg(d.checkins.map((c) => c[x.key])); return a ? <tr key={x.key}><td>Erektion {x.label.toLowerCase()} (0–4)</td><td>{fmtNum(a.mean, 1)}</td><td>{a.n}×</td></tr> : null; }) : null}
                </tbody>
              </table></div>
            </>
          ) : <p className="muted">Keine Check-ins im Zeitraum.</p>}
        </section>
      ) : null}

      {on.training ? (
        <section>
          <h2>Training</h2>
          {d.workouts.length || d.cardio.length ? (
            <>
              <p>{d.workouts.length} Krafttrainings · {workSets(d.sets.filter((x) => x.done)).length} Arbeitssätze · Volumen {fmtNum(volume(d.sets.filter((x) => x.done)), 0)} kg{d.cardio.length ? ` · ${d.cardio.length}× Cardio, ${fmtNum(d.cardio.reduce((a, c) => a + c.minutes, 0), 0)} min` : ''}</p>
              <div className="report-scroll"><table>
                <thead><tr><th>Datum</th><th>Training</th><th>Sätze</th><th>Volumen</th></tr></thead>
                <tbody>{[...d.workouts].sort((a, b) => a.date.localeCompare(b.date)).map((w) => { const ws = d.sets.filter((x) => x.workoutId === w.id && x.done); return <tr key={w.id}><td>{fmtDate(w.date)}</td><td>{w.name}</td><td>{workSets(ws).length}</td><td>{fmtNum(volume(ws), 0)} kg</td></tr>; })}</tbody>
              </table></div>
            </>
          ) : <p className="muted">Kein Training im Zeitraum.</p>}
          {d.hkWorkouts.length ? (
            <>
              <h3>Workouts aus Apple Health</h3>
              <p className="muted">Von anderen Apps (z. B. Lyfta) in Apple Health eingetragen und von dort übernommen.</p>
              <div className="report-scroll"><table>
                <thead><tr><th>Datum</th><th>Art</th><th>Dauer</th><th>kcal</th><th>App</th></tr></thead>
                <tbody>{d.hkWorkouts.map((w) => <tr key={w.id}><td>{fmtDate(w.date)}</td><td>{w.label}</td><td>{w.minutes} min</td><td>{w.kcal ?? '–'}</td><td>{w.source ?? '–'}</td></tr>)}</tbody>
              </table></div>
            </>
          ) : null}
        </section>
      ) : null}

      {on.ernaehrung ? (
        <section>
          <h2>Ernährung</h2>
          {mealDays.size ? (
            <p>{mealDays.size} Tag{mealDays.size === 1 ? '' : 'e'} erfasst. Durchschnitt je erfasstem Tag: {fmtNum(mealSum.kcal / mealDays.size, 0)} kcal · Eiweiß {fmtNum(mealSum.protein / mealDays.size, 0)} g · Kohlenhydrate {fmtNum(mealSum.carbs / mealDays.size, 0)} g · Fett {fmtNum(mealSum.fat / mealDays.size, 0)} g</p>
          ) : <p className="muted">Keine Mahlzeiten im Zeitraum.</p>}
          {d.hkDays.length ? (
            <p>Aus Apple Health (z. B. YAZIO), getrennt von den HormoneX-Einträgen: {d.hkDays.length} Tag{d.hkDays.length === 1 ? '' : 'e'}. Durchschnitt je Tag mit Werten: {[
              hkAvg('kcal') ? `${fmtNum(hkAvg('kcal')!.mean, 0)} kcal` : null,
              hkAvg('protein') ? `Eiweiß ${fmtNum(hkAvg('protein')!.mean, 0)} g` : null,
              hkAvg('carbs') ? `Kohlenhydrate ${fmtNum(hkAvg('carbs')!.mean, 0)} g` : null,
              hkAvg('fat') ? `Fett ${fmtNum(hkAvg('fat')!.mean, 0)} g` : null
            ].filter(Boolean).join(' · ')}</p>
          ) : null}
        </section>
      ) : null}

      {on.notizen ? (
        <section>
          <h2>Notizen</h2>
          {d.notes.length ? <table><tbody>{d.notes.map((n) => <tr key={n.id}><td style={{ whiteSpace: 'nowrap' }}>{fmtDate(n.date)}</td><td style={{ whiteSpace: 'pre-wrap' }}>{n.text}</td></tr>)}</tbody></table> : <p className="muted">Keine Notizen im Zeitraum.</p>}
        </section>
      ) : null}
    </article>
  );
}

/** Abweichungen je Eintrag und Status zusammenfassen, damit der Bericht kurz bleibt */
function groupDeviations(items: DayItem[]): { key: string; name: string; status: DayItem['display']; dates: string[] }[] {
  const m = new Map<string, { key: string; name: string; status: DayItem['display']; dates: string[] }>();
  for (const it of items) {
    const k = it.entryId + '|' + it.display;
    const g = m.get(k) ?? { key: k, name: it.name, status: it.display, dates: [] };
    if (!g.dates.includes(it.date)) g.dates.push(it.date);
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'de') || a.status.localeCompare(b.status));
}
