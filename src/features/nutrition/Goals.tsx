import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { updateSettings } from '../../db/settings';
import { useGuard, useSettings } from '../../lib/hooks';
import { NumField, Segmented, SelectField } from '../../ui/fields';
import { startGoals, kcalFromMacros } from '../../lib/nutrition';
import { MIFFLIN_FORMULA } from '../../lib/calc';
import { fmtNum } from '../../lib/num';
import type { Macro } from '../../db/types';
import { Icon } from '../../ui/Icon';
import { useToast } from '../../ui/toast';
import { fmtKg } from '../../lib/display';

const PALS = [
  { value: '1.2', label: '1,2 – kaum Bewegung' }, { value: '1.375', label: '1,375 – leicht aktiv' }, { value: '1.55', label: '1,55 – mäßig aktiv' },
  { value: '1.725', label: '1,725 – sehr aktiv' }, { value: '1.9', label: '1,9 – extrem aktiv' }
];

export default function Goals() {
  const s = useSettings();
  const toast = useToast();
  const lastW = useLiveQuery(async () => (await db.body.where('[type+date]').between(['weight', '0000'], ['weight', '9999']).toArray()).sort((a, b) => a.date.localeCompare(b.date)).pop(), []);
  const sg = startGoals(s, lastW?.value ?? null);
  const [goals, setGoals] = useState<{ training: Macro; rest: Macro }>(s.goals ?? { training: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, rest: { kcal: 0, protein: 0, carbs: 0, fat: 0 } });
  const [water, setWater] = useState<number | null>(s.waterGoalMl);
  const [save, busy] = useGuard(async () => {
    await updateSettings({ goals, waterGoalMl: water && water > 0 ? water : 3000 });
    toast.show('Ziele gespeichert');
  });
  const editor = (k: 'training' | 'rest', label: string) => {
    const g = goals[k];
    const fromMacros = kcalFromMacros(g.protein, g.carbs, g.fat);
    const set = (patch: Partial<Macro>) => setGoals({ ...goals, [k]: { ...g, ...patch } });
    return (
      <div className="card stack">
        <h3>{label}</h3>
        <div className="form-row">
          <NumField label="Kalorien" unit="kcal" value={g.kcal || null} onChange={(v) => set({ kcal: v ?? 0 })} decimals={0} />
          <NumField label="Eiweiß" unit="g" value={g.protein || null} onChange={(v) => set({ protein: v ?? 0 })} decimals={0} />
          <NumField label="Kohlenhydrate" unit="g" value={g.carbs || null} onChange={(v) => set({ carbs: v ?? 0 })} decimals={0} />
          <NumField label="Fett" unit="g" value={g.fat || null} onChange={(v) => set({ fat: v ?? 0 })} decimals={0} />
        </div>
        {g.kcal > 0 && Math.abs(fromMacros - g.kcal) > 50 ? <p className="small muted">Aus den Makros ergeben sich {fmtNum(fromMacros, 0)} kcal (4/4/9 kcal je g).</p> : null}
        {sg && g.kcal > 0 && g.kcal < sg.bmr ? <div className="notice warn"><Icon name="info" className="warn" /><span>Dieses Ziel liegt unter deinem berechneten Grundumsatz von {fmtNum(sg.bmr, 0)} kcal.</span></div> : null}
      </div>
    );
  };
  return (
    <Page title="Ziele" back="/ernaehrung">
      <div className="stack loose">
        <h1>Ernährungsziele</h1>
        <section className="card stack">
          <h3>Grundlage</h3>
          <div className="field"><span className="label">Geschlecht (für die Formel)</span>
            <Segmented label="Geschlecht" value={s.profile.sex ?? 'x'} onChange={(v) => void updateSettings((c) => ({ profile: { ...c.profile, sex: v === 'x' ? null : v } }))} options={[{ value: 'm', label: 'Mann' }, { value: 'w', label: 'Frau' }, { value: 'x', label: 'keine Angabe' }]} /></div>
          <div className="form-row">
            <NumField label="Geburtsjahr" value={s.profile.birthYear} integer decimals={0} onChange={(v) => void updateSettings((c) => ({ profile: { ...c.profile, birthYear: v } }))} />
            <NumField label="Größe" unit="cm" value={s.profile.heightCm} decimals={1} onChange={(v) => void updateSettings((c) => ({ profile: { ...c.profile, heightCm: v } }))} />
          </div>
          <SelectField label="Aktivitätsfaktor" value={String(s.profile.pal)} onChange={(v) => void updateSettings((c) => ({ profile: { ...c.profile, pal: Number(v) } }))} options={PALS} />
          <p className="small muted">Gewicht: {lastW ? `${fmtKg(lastW.value, s)} (letzter Eintrag)` : 'bitte unter Gesundheit → Körper eintragen'}</p>
          {sg ? (
            <div className="stack tight">
              <p className="xs muted">{MIFFLIN_FORMULA}</p>
              {sg.explanation.map((e) => <p key={e} className="small silver num">{e}</p>)}
              <p className="silver">Vorschlag als Startwert: <b className="num">{fmtNum(sg.goal.kcal, 0)} kcal</b> · E {sg.goal.protein} g · K {sg.goal.carbs} g · F {sg.goal.fat} g</p>
              <button className="btn" onClick={() => setGoals({ training: sg.goal, rest: sg.goal })}>Als Startwert für beide Tage übernehmen</button>
              <p className="xs muted">Nur ein rechnerischer Ausgangspunkt. Alle Werte sind frei änderbar.</p>
            </div>
          ) : <p className="small muted">Für den Startwert werden Geschlecht, Geburtsjahr, Größe und ein Gewichtseintrag gebraucht. Du kannst die Ziele auch direkt eintragen.</p>}
        </section>
        {editor('training', 'Trainingstag')}
        {editor('rest', 'Ruhetag')}
        <div className="card"><NumField label="Wasserziel" unit="ml" value={water} onChange={setWater} integer decimals={0} /></div>
        <button className="btn primary" disabled={busy} onClick={() => void save()}>Ziele speichern</button>
      </div>
    </Page>
  );
}
