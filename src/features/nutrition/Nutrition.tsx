import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { MEALS, MEAL_LABEL, type Meal, type MealItem } from '../../db/types';
import { useGuard, useSettings, useToday } from '../../lib/hooks';
import { addDays, fmtLong, fmtShort } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { goalFor, itemMacros, sumMacros } from '../../lib/nutrition';
import { Bar, LinkRow, PageTitle, SectionHead } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/fields';
import { AddFoodSheet } from './AddFood';
import { useToast } from '../../ui/toast';
import { uid } from '../../lib/id';
import { Confirm, Sheet } from '../../ui/Sheet';
import { NumField } from '../../ui/fields';
import { BarChart } from '../../ui/charts';
import { HealthDayCard, useHealthWeek } from '../connect/HealthCards';
import { useHSwipe } from '../../ui/gestures';

function mealForNow(): Meal {
  const h = new Date().getHours();
  return h < 10 ? 'fruehstueck' : h < 15 ? 'mittag' : h < 21 ? 'abend' : 'snack';
}

export default function Nutrition() {
  const today = useToday();
  const s = useSettings();
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const [date, setDate] = useState(today);
  const [add, setAdd] = useState<Meal | null>(null);
  const [edit, setEdit] = useState<MealItem | null>(null);
  const [copy, setCopy] = useState(false);
  const [waterSheet, setWaterSheet] = useState(false);
  useEffect(() => { if (sp.get('add') === '1') { setAdd(mealForNow()); setSp({}, { replace: true }); } }, [sp, setSp]);

  const d = useLiveQuery(async () => ({
    items: await db.mealItems.where('date').equals(date).toArray(),
    yesterday: await db.mealItems.where('date').equals(addDays(date, -1)).count(),
    water: await db.water.where('date').equals(date).toArray(),
    dayType: await db.dayTypes.get(date),
    workouts: await db.workouts.where('date').equals(date).count(),
    week: await db.mealItems.where('date').between(addDays(date, -6), date, true, true).toArray()
  }), [date]);
  const items = d?.items ?? [];
  const kind = d?.dayType?.type ?? (d?.workouts ? 'training' : 'ruhe');
  const goal = goalFor(s, kind);
  const eaten = sumMacros(items);
  const water = (d?.water ?? []).reduce((a, w) => a + w.ml, 0);
  const hkWeek = useHealthWeek(date);

  const week = useMemo(() => {
    const byDay = new Map<string, MealItem[]>();
    for (const i of d?.week ?? []) { const a = byDay.get(i.date); if (a) a.push(i); else byDay.set(i.date, [i]); }
    const days = [...byDay.values()].map((x) => sumMacros(x));
    const n = days.length;
    const avg = n ? days.reduce((a, m) => ({ kcal: a.kcal + m.kcal / n, protein: a.protein + m.protein / n, carbs: a.carbs + m.carbs / n, fat: a.fat + m.fat / n }), { kcal: 0, protein: 0, carbs: 0, fat: 0 }) : null;
    const bars = Array.from({ length: 7 }, (_, i) => { const dd = addDays(date, i - 6); const m = sumMacros(byDay.get(dd) ?? []); return { x: dd, y: m.kcal, label: `${fmtShort(dd)}: ${fmtNum(m.kcal, 0)} kcal` }; });
    return { avg, n, bars };
  }, [d?.week, date]);

  const [doCopy] = useGuard(async () => {
    const y = await db.mealItems.where('date').equals(addDays(date, -1)).toArray();
    const created = y.map((i) => ({ ...i, id: uid(), date, createdAt: Date.now() }));
    await db.mealItems.bulkAdd(created);
    toast.show(`${created.length} Einträge von gestern kopiert`, { undo: async () => { await db.mealItems.bulkDelete(created.map((c) => c.id)); } });
  });
  const addWater = async (ml: number) => {
    const row = { id: uid(), date, ml, createdAt: Date.now() };
    await db.water.add(row);
    toast.show(`+${ml} ml Wasser`, { undo: async () => { await db.water.delete(row.id); } });
  };

  // seitlich wischen blättert durch die Tage (nicht über heute hinaus)
  const daySwipe = useHSwipe<HTMLDivElement>((dir) => setDate(addDays(date, dir)), { canNext: date < today });

  return (
    <Page title="Ernährung" caption={<button className="caption-btn" onClick={() => setDate(today)} aria-label="Zu heute springen">{date === today ? 'Heute' : fmtLong(date)}</button>}>
      <div className="stack loose">
        <PageTitle large action={
          <span className="row title-nav">
            <button className="icon-btn" aria-label="Vorheriger Tag" onClick={() => setDate(addDays(date, -1))}><Icon name="chevL" /></button>
            <button className="icon-btn" aria-label="Nächster Tag" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}><Icon name="chevR" /></button>
          </span>}>Ernährung</PageTitle>

        <div ref={daySwipe.ref} className="stack loose hswipe" {...daySwipe.swipe}>
        {/* Hauptkarte wie auf „Heute“: Tagesart oben, Kalorien groß, Makros darunter */}
        <article className="hero card side-hero food-hero" aria-label="Kalorien und Makros">
          <div className="hero-top">
            <span className="caps">{kind === 'training' ? 'Trainingstag' : 'Ruhetag'}</span>
            {goal ? <span className="hero-time num">{goal.kcal - eaten.kcal >= 0 ? `noch ${fmtNum(goal.kcal - eaten.kcal, 0)}` : `${fmtNum(eaten.kcal - goal.kcal, 0)} über Ziel`}</span> : null}
          </div>
          <div className="hero-dose num">{fmtNum(eaten.kcal, 0)}<span className="unit">{goal ? ` / ${fmtNum(goal.kcal, 0)}` : ''} kcal</span></div>
          {goal ? <Bar value={eaten.kcal} max={goal.kcal} label="Kalorien" /> : null}
          <div className="macro-grid">
            {([['Eiweiß', eaten.protein, goal?.protein], ['Kohlenhydr.', eaten.carbs, goal?.carbs], ['Fett', eaten.fat, goal?.fat]] as const).map(([l, v, g]) => (
              <div key={l} className="stack tight" style={{ gap: 4 }}>
                <span className="xs muted">{l}</span>
                <span className="num" style={{ fontWeight: 600 }}>{fmtNum(v, 0)}{g ? <span className="muted"> / {fmtNum(g, 0)}</span> : ''} g</span>
                {g ? <Bar value={v} max={g} label={l} /> : null}
              </div>
            ))}
          </div>
          {!goal ? <Link className="btn" to="/ernaehrung/ziele">Ziele festlegen</Link> : null}
          <Segmented label="Tagesart" value={kind} onChange={(v) => void db.dayTypes.put({ date, type: v })} options={[{ value: 'training', label: 'Trainingstag' }, { value: 'ruhe', label: 'Ruhetag' }]} />
        </article>

        {/* Mahlzeiten in einer Karte, wie die Einnahmen auf „Heute“: Abschnitt in Großbuchstaben, Zeilen einzeilig */}
        <div className="card pad0 meal-card">
          {MEALS.map((m) => {
            const its = items.filter((i) => i.meal === m).sort((a, b) => a.createdAt - b.createdAt);
            const mm = sumMacros(its);
            return (
              <section key={m} aria-label={MEAL_LABEL[m]}>
                <div className="caps meal-head">
                  <span className="meal-name">{MEAL_LABEL[m]}{its.length ? <span className="num"> · {fmtNum(mm.kcal, 0)} kcal</span> : null}</span>
                  <button className="icon-btn" onClick={() => setAdd(m)} aria-label={`Zu ${MEAL_LABEL[m]} hinzufügen`}><Icon name="plus" size={20} /></button>
                </div>
                {its.map((i) => { const x = itemMacros(i); return (
                  <button key={i.id} className="li meal-item" onClick={() => setEdit(i)}><span className="li-main li-title">{i.name}</span><span className="li-end num">{fmtNum(x.kcal, 0)} kcal</span></button>
                ); })}
              </section>
            );
          })}
        </div>

        {d?.yesterday ? <button className="card more-row" onClick={() => (items.length ? setCopy(true) : void doCopy())}><span>Gestern kopieren ({d.yesterday})</span><Icon name="copy" size={18} /></button> : null}

        <div className="card row between water-card">
          <div><div className="caps">Wasser</div><div className="mid num">{fmtNum(water / 1000, 2)} <span className="small muted">/ {fmtNum(s.waterGoalMl / 1000, 1)} l</span></div></div>
          <div className="row">
            <button className="btn sm" onClick={() => void addWater(250)}>+250</button>
            <button className="btn sm" onClick={() => void addWater(500)}>+500</button>
            <button className="icon-btn" aria-label="Wasser bearbeiten" onClick={() => setWaterSheet(true)}><Icon name="drop" size={20} /></button>
          </div>
        </div>

        <HealthDayCard date={date} goal={goal} />
        </div>

        <section className="section">
          <SectionHead title="Wochenmittel" />
          {week.avg ? (
            <div className="card stack tight">
              <div className="row between"><span className="caps">Mittel aus {week.n} {week.n === 1 ? 'Tag' : 'Tagen'}</span><span className="num silver">Ø {fmtNum(week.avg.kcal, 0)} kcal</span></div>
              <BarChart ariaLabel="Kalorien der letzten 7 Tage" bars={week.bars} fmtY={(n) => fmtNum(n, 0)} fmtX={(x) => fmtShort(x).split(' ')[0]!} goal={goal?.kcal} />
            </div>
          ) : <p className="small muted">Noch keine Einträge in den letzten 7 Tagen.</p>}
          {hkWeek ? <p className="small silver num">Apple Health: Ø {fmtNum(hkWeek.kcal, 0)} kcal · E {fmtNum(hkWeek.protein, 0)} g · K {fmtNum(hkWeek.carbs, 0)} g · F {fmtNum(hkWeek.fat, 0)} g <span className="muted">({hkWeek.n} Tag{hkWeek.n === 1 ? '' : 'e'})</span></p> : null}
        </section>

        <ul className="list">
          <li><LinkRow to="/ernaehrung/lebensmittel" icon="list" title="Lebensmittel und Rezepte" /></li>
          <li><LinkRow to="/ernaehrung/ziele" icon="settings" title="Ziele" /></li>
        </ul>
      </div>


      {add ? <AddFoodSheet date={date} meal={add} onClose={() => setAdd(null)} /> : null}
      {edit ? <AddFoodSheet date={date} meal={edit.meal} existing={edit} onClose={() => setEdit(null)} /> : null}
      {copy ? <Confirm title="Gestern kopieren?" confirmLabel="Kopieren" text="Die Einträge von gestern werden zusätzlich zu den heutigen hinzugefügt. Nichts wird überschrieben." onConfirm={doCopy} onClose={() => setCopy(false)} /> : null}
      {waterSheet ? <WaterSheet date={date} onClose={() => setWaterSheet(false)} /> : null}
    </Page>
  );
}

function WaterSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const toast = useToast();
  const logs = useLiveQuery(() => db.water.where('date').equals(date).toArray(), [date]) ?? [];
  const [ml, setMl] = useState<number | null>(330);
  return (
    <Sheet title="Wasser" onClose={onClose}>
      <div className="stack">
        <div className="form-row" style={{ alignItems: 'end' }}>
          <NumField label="Menge" unit="ml" value={ml} onChange={setMl} integer decimals={0} />
          <button className="btn primary" disabled={!ml || ml <= 0 || ml > 5000} onClick={async () => { await db.water.add({ id: uid(), date, ml: ml!, createdAt: Date.now() }); toast.show(`+${ml} ml`); }}>Hinzufügen</button>
        </div>
        <ul className="list">
          {logs.map((w) => (
            <li key={w.id} className="li li-static"><span className="li-main num">{new Date(w.createdAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span><span className="num">{w.ml} ml</span>
              <button className="icon-btn" aria-label="Entfernen" onClick={async () => { await db.water.delete(w.id); toast.show('Entfernt', { undo: async () => { await db.water.put(w); } }); }}><Icon name="trash" size={18} /></button></li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
