import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { Chips, NumField, SelectField, Segmented } from '../../ui/fields';
import { MARKERS, convert, factorLabel, unitDecimals } from '../../lib/units';
import { bmrMifflin, e1rm, epleyLabel, ffmi, MIFFLIN_FORMULA, plates } from '../../lib/calc';
import { fmtNum, round } from '../../lib/num';
import { useSettings } from '../../lib/hooks';
import { ageFrom, cmToDisplay, displayToCm, displayToKg, kgToDisplay } from '../../lib/display';
import { db } from '../../db/db';
import { PageTitle } from '../../ui/common';

type Tab = 'einheiten' | 'e1rm' | 'scheiben' | 'ffmi' | 'grundumsatz';
const TABS: { value: Tab; label: string }[] = [
  { value: 'einheiten', label: 'Laboreinheiten' }, { value: 'e1rm', label: 'e1RM' }, { value: 'scheiben', label: 'Scheiben' },
  { value: 'ffmi', label: 'FFMI' }, { value: 'grundumsatz', label: 'Grundumsatz' }
];

/** Rechner für Einheiten und Training. Bewusst keine Rechner zu Substanzen oder Dosen. */
export default function Calculators() {
  const [sp, setSp] = useSearchParams();
  const tab = (TABS.some((t) => t.value === sp.get('tab')) ? sp.get('tab') : 'einheiten') as Tab;
  return (
    <Page title="Rechner">
      <div className="stack loose">
        <PageTitle sub="Jede Rechnung zeigt ihre Formel. Ergebnisse sind Schätzungen.">Rechner</PageTitle>
        <Chips label="Rechner wählen" scroll value={tab} onChange={(v) => setSp({ tab: v }, { replace: true })} options={TABS} />
        {tab === 'einheiten' ? <UnitCalc /> : tab === 'e1rm' ? <E1rmCalc /> : tab === 'scheiben' ? <PlateCalc /> : tab === 'ffmi' ? <FfmiCalc /> : <BmrCalc />}
      </div>
    </Page>
  );
}

function Result({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card raised" aria-live="polite">
      <div className="small muted">{label}</div>
      <div className="big mt1">{value}</div>
      {sub ? <div className="small silver mt1">{sub}</div> : null}
    </div>
  );
}

const CONVERTIBLE = MARKERS.filter((m) => m.units.length > 1);

function UnitCalc() {
  const [markerId, setMarkerId] = useState(CONVERTIBLE[0]?.id ?? 'testo');
  const marker = CONVERTIBLE.find((m) => m.id === markerId) ?? CONVERTIBLE[0]!;
  const [from, setFrom] = useState(marker.units[0]!.unit);
  const [to, setTo] = useState(marker.units[1]!.unit);
  const [v, setV] = useState<number | null>(null);
  const pick = (id: string) => {
    const m = CONVERTIBLE.find((x) => x.id === id);
    if (!m) return;
    setMarkerId(id); setFrom(m.units[0]!.unit); setTo(m.units[1]!.unit);
  };
  const out = v === null ? null : convert(markerId, v, from, to);
  const f = factorLabel(markerId, from, to);
  const unitOpts = marker.units.map((u) => ({ value: u.unit, label: u.unit }));
  return (
    <div className="stack">
      <SelectField label="Marker" value={markerId} onChange={pick} options={CONVERTIBLE.map((m) => ({ value: m.id, label: m.name }))} />
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <SelectField label="Von" value={from} onChange={setFrom} options={unitOpts} />
        <SelectField label="Nach" value={to} onChange={setTo} options={unitOpts} />
      </div>
      <NumField label="Wert" value={v} onChange={setV} unit={from} decimals={4} placeholder="z. B. 20" />
      <Result label="Ergebnis" value={out === null ? '–' : `${fmtNum(out, unitDecimals(markerId, to) + 1)} ${to}`} sub={f ? `Umrechnung ${from} → ${to}: ${f}` : undefined} />
      {marker.note ? <p className="small muted">{marker.note}</p> : null}
      <p className="small muted">Prolaktin und Lp(a) werden nicht umgerechnet, weil die Umrechnung vom Test abhängt. Referenzbereiche immer vom eigenen Befund übernehmen – sie unterscheiden sich je Labor.</p>
    </div>
  );
}

function E1rmCalc() {
  const s = useSettings();
  const [w, setW] = useState<number | null>(null);
  const [r, setR] = useState<number | null>(null);
  const res = w !== null && r !== null ? e1rm(displayToKg(w, s), r) : null;
  const table = res ? [1, 2, 3, 5, 8, 10, 12].map((n) => ({ n, w: n === 1 ? res : res / (1 + n / 30) })) : [];
  return (
    <div className="stack">
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <NumField label="Gewicht" value={w} onChange={setW} unit={s.units.weight} decimals={2} />
        <NumField label="Wiederholungen" value={r} onChange={setR} integer decimals={0} />
      </div>
      <Result label="Geschätztes 1-Wiederholungs-Maximum" value={res === null ? '–' : `${fmtNum(kgToDisplay(res, s), 1)} ${s.units.weight}`}
        sub={r !== null && r > 12 ? 'Über 12 Wiederholungen ist die Schätzung zu ungenau und wird nicht berechnet.' : epleyLabel()} />
      {table.length ? (
        <table className="tbl">
          <caption className="small muted" style={{ textAlign: 'left', paddingBottom: 6 }}>Ungefähre Gewichte je Wiederholungszahl</caption>
          <thead><tr><th>Wdh.</th><th style={{ textAlign: 'right' }}>Gewicht</th></tr></thead>
          <tbody>{table.map((t) => <tr key={t.n}><td>{t.n}</td><td style={{ textAlign: 'right' }}>{fmtNum(kgToDisplay(t.w, s), 1)} {s.units.weight}</td></tr>)}</tbody>
        </table>
      ) : null}
    </div>
  );
}

function PlateCalc() {
  const s = useSettings();
  const [target, setTarget] = useState<number | null>(null);
  const [bar, setBar] = useState<number | null>(round(kgToDisplay(s.barKg, s), 2));
  const res = target !== null && bar !== null ? plates(displayToKg(target, s), displayToKg(bar, s), s.platesKg) : null;
  const groups = useMemo(() => {
    const m = new Map<number, number>();
    for (const p of res?.perSide ?? []) m.set(p, (m.get(p) ?? 0) + 1);
    return [...m.entries()];
  }, [res]);
  const unit = s.units.weight;
  return (
    <div className="stack">
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <NumField label="Zielgewicht" value={target} onChange={setTarget} unit={unit} decimals={2} />
        <NumField label="Stange" value={bar} onChange={setBar} unit={unit} decimals={2} />
      </div>
      <Result label="Je Seite"
        value={res === null ? '–' : res.perSide.length === 0 ? 'nur Stange' : res.perSide.map((p) => fmtNum(kgToDisplay(p, s), 2)).join(' + ')}
        sub={res === null ? (target !== null && bar !== null ? 'Zielgewicht muss mindestens so schwer wie die Stange sein.' : undefined)
          : res.remainder > 0.001 ? `Erreichbar: ${fmtNum(kgToDisplay(res.achieved, s), 2)} ${unit} (es fehlen ${fmtNum(kgToDisplay(res.remainder, s), 2)} ${unit})` : `Gesamt: ${fmtNum(kgToDisplay(res.achieved, s), 2)} ${unit}`} />
      {groups.length ? <div className="chips">{groups.map(([p, n]) => <span key={p} className="chip on">{n} × {fmtNum(kgToDisplay(p, s), 2)} {unit}</span>)}</div> : null}
      <p className="small muted">Verfügbare Scheiben: {s.platesKg.map((p) => fmtNum(kgToDisplay(p, s), 2)).join(', ')} {unit} – änderbar in den Einstellungen.</p>
    </div>
  );
}

function useLatest() {
  return useLiveQuery(async () => {
    const w = await db.body.where('[type+date]').between(['weight', ''], ['weight', '￿']).last();
    const bf = await db.body.where('[type+date]').between(['bodyfat', ''], ['bodyfat', '￿']).last();
    return { w: w?.value ?? null, bf: bf?.value ?? null };
  }, []);
}

function FfmiCalc() {
  const s = useSettings();
  const latest = useLatest();
  const [w, setW] = useState<number | null>(null);
  const [h, setH] = useState<number | null>(s.profile.heightCm ? round(cmToDisplay(s.profile.heightCm, s), 1) : null);
  const [bf, setBf] = useState<number | null>(null);
  const res = w !== null && h !== null && bf !== null ? ffmi(displayToKg(w, s), displayToCm(h, s), bf) : null;
  return (
    <div className="stack">
      {latest && (latest.w !== null || latest.bf !== null) && w === null && bf === null ? (
        <button className="btn" onClick={() => { if (latest.w !== null) setW(round(kgToDisplay(latest.w, s), 1)); if (latest.bf !== null) setBf(latest.bf); }}>Letzte Messwerte übernehmen</button>
      ) : null}
      <NumField label="Gewicht" value={w} onChange={setW} unit={s.units.weight} decimals={2} />
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <NumField label="Größe" value={h} onChange={setH} unit={s.units.length} decimals={1} />
        <NumField label="Körperfett" value={bf} onChange={setBf} unit="%" decimals={1} />
      </div>
      <Result label="FFMI" value={res ? fmtNum(res.ffmi, 1) : '–'} sub={res ? `Fettfreie Masse ${fmtNum(kgToDisplay(res.leanKg, s), 1)} ${s.units.weight} · normalisiert auf 1,80 m: ${fmtNum(res.normalized, 1)}` : undefined} />
      <p className="small muted">FFMI = fettfreie Masse (kg) ÷ Größe (m)². Normalisiert: FFMI + 6,1 × (1,8 − Größe in m). Die Genauigkeit hängt vor allem von der Körperfett-Messung ab.</p>
    </div>
  );
}

function BmrCalc() {
  const s = useSettings();
  const latest = useLatest();
  const [sex, setSex] = useState<'m' | 'w'>(s.profile.sex ?? 'm');
  const [w, setW] = useState<number | null>(null);
  const [h, setH] = useState<number | null>(s.profile.heightCm ? round(cmToDisplay(s.profile.heightCm, s), 1) : null);
  const [age, setAge] = useState<number | null>(ageFrom(s));
  const [pal, setPal] = useState<number | null>(s.profile.pal);
  const res = w !== null && h !== null && age !== null ? bmrMifflin(sex, displayToKg(w, s), displayToCm(h, s), age) : null;
  return (
    <div className="stack">
      <Segmented label="Geschlecht" value={sex} onChange={setSex} options={[{ value: 'm', label: 'Mann' }, { value: 'w', label: 'Frau' }]} />
      {latest?.w != null && w === null ? <button className="btn" onClick={() => setW(round(kgToDisplay(latest.w!, s), 1))}>Letztes Gewicht übernehmen ({fmtNum(kgToDisplay(latest.w, s), 1)} {s.units.weight})</button> : null}
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <NumField label="Gewicht" value={w} onChange={setW} unit={s.units.weight} decimals={2} />
        <NumField label="Größe" value={h} onChange={setH} unit={s.units.length} decimals={1} />
        <NumField label="Alter" value={age} onChange={setAge} unit="Jahre" integer decimals={0} />
        <NumField label="Aktivitätsfaktor (PAL)" value={pal} onChange={setPal} decimals={2} hint="1,2 sitzend · 1,55 mäßig · 1,9 sehr aktiv" />
      </div>
      <Result label="Grundumsatz" value={res === null ? '–' : `${fmtNum(Math.round(res), 0)} kcal`} sub={res !== null && pal !== null && pal >= 1 && pal <= 2.5 ? `Gesamtumsatz bei PAL ${fmtNum(pal, 2)}: ca. ${fmtNum(Math.round(res * pal), 0)} kcal` : undefined} />
      <p className="small muted">{MIFFLIN_FORMULA} (Mifflin-St Jeor). Individuelle Abweichungen von 10 % und mehr sind normal.</p>
    </div>
  );
}
