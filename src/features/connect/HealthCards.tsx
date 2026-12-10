import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { Macro } from '../../db/types';
import { useSettings } from '../../lib/hooks';
import { addDays, fmtWdShort } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { Bar, LinkRow, SectionHead } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { APPS, appStoreUrl, isAppleMobile } from '../../lib/health/apps';
import { SHORTCUT_NAMES, shortcutUrl } from '../../lib/health/shortcuts';
import { ExtLink } from './ExtLink';

/** Tageswerte aus Apple Health (z. B. YAZIO) – getrennt von den eigenen Einträgen, damit nichts doppelt zählt */
export function HealthDayCard({ date, goal }: { date: string; goal: Macro | null }) {
  const s = useSettings();
  const d = useLiveQuery(async () => ({ day: await db.healthDays.get(date), any: await db.healthDays.count() }), [date]);
  if (!d) return null;
  const quick = s.health.setup.import && isAppleMobile();
  if (!d.any) {
    return <ul className="list"><li><LinkRow to="/verbindungen" icon="link" title="YAZIO & Apple Health" sub="Kalorien und Makros aus YAZIO hier anzeigen" /></li></ul>;
  }
  const h = d.day;
  return (
    <section className="card stack" aria-label="Ernährung aus Apple Health">
      <div className="row between"><span className="caps">Aus Apple Health</span><span className="xs muted">{h?.sources?.length ? h.sources.join(', ') : ''}</span></div>
      {h ? (
        <>
          <div className="row between" style={{ alignItems: 'baseline' }}>
            <span className="big">{h.kcal !== null && h.kcal !== undefined ? fmtNum(h.kcal, 0) : '–'}<span className="mid muted">{goal ? ` / ${fmtNum(goal.kcal, 0)}` : ''} kcal</span></span>
          </div>
          {goal && h.kcal ? <Bar value={h.kcal} max={goal.kcal} label="Kalorien aus Apple Health" /> : null}
          <div className="macro-grid">
            {([['Eiweiß', h.protein, goal?.protein], ['Kohlenhydr.', h.carbs, goal?.carbs], ['Fett', h.fat, goal?.fat]] as const).map(([l, v, g]) => (
              <div key={l} className="stack tight" style={{ gap: 4 }}>
                <span className="xs muted">{l}</span>
                <span className="num" style={{ fontWeight: 600 }}>{v !== null && v !== undefined ? fmtNum(v, 0) : '–'}{g ? <span className="muted"> / {fmtNum(g, 0)}</span> : ''} g</span>
                {g && v ? <Bar value={v} max={g} label={`${l} aus Apple Health`} /> : null}
              </div>
            ))}
          </div>
          <p className="xs muted">Übernommen am {new Date(h.importedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}. Zählt nicht zu deinen HormoneX-Einträgen oben.</p>
        </>
      ) : <p className="small muted">Für {fmtWdShort(date)} keine Werte aus Apple Health übernommen.</p>}
      <div className="btn-row">
        {quick ? <ExtLink href={shortcutUrl(SHORTCUT_NAMES.import)} className="btn sm"><Icon name="play" size={18} /> Kurzbefehl ausführen</ExtLink> : null}
        <Link to="/verbindungen?bereich=holen" className="btn sm">{quick ? 'Einfügen' : 'Werte holen'}</Link>
        <ExtLink href={appStoreUrl(APPS.yazio)} newTab className="btn sm ghost">YAZIO öffnen</ExtLink>
      </div>
    </section>
  );
}

export type HealthWeek = Record<keyof Macro, number | null> & { n: number };
/**
 * Mittelwert der Tageswerte aus Apple Health in den 7 Tagen bis einschließlich date.
 * Je Wert zählen nur Tage, an denen er vorliegt – Fehlendes zählt nie als 0.
 */
export function useHealthWeek(date: string): HealthWeek | null {
  const rows = useLiveQuery(() => db.healthDays.where('date').between(addDays(date, -6), date, true, true).toArray(), [date]);
  if (!rows?.length) return null;
  const mean = (k: keyof Macro) => {
    const v = rows.map((r) => r[k]).filter((x): x is number => typeof x === 'number');
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  return { kcal: mean('kcal'), protein: mean('protein'), carbs: mean('carbs'), fat: mean('fat'), n: rows.length };
}

/** Workouts aus Apple Health (z. B. Lyfta) für die Trainingsseite */
export function HealthWorkoutsSection() {
  const list = useLiveQuery(() => db.healthWorkouts.orderBy('date').reverse().limit(10).toArray(), []);
  if (!list) return null;
  return (
    <section className="section" aria-labelledby="tr-hk">
      <SectionHead title={<span id="tr-hk">Aus Apple Health</span>} action={<ExtLink href={appStoreUrl(APPS.lyfta)} newTab className="btn ghost sm">Lyfta öffnen</ExtLink>} />
      {list.length ? (
        <ul className="list">
          {list.map((w) => (
            <li key={w.id} className="li li-static">
              <Icon name="training" className="silver" />
              <div className="li-main"><div className="li-title">{w.label}</div><div className="li-sub">{fmtWdShort(w.date)}{w.time ? ` · ${w.time}` : ''}{w.source ? ` · ${w.source}` : ''}</div></div>
              <div className="li-end num">{w.minutes} min{w.kcal ? <div className="xs muted">{fmtNum(w.kcal, 0)} kcal</div> : null}</div>
            </li>
          ))}
        </ul>
      ) : <p className="small muted">Workouts aus Lyfta landen in Apple Health und lassen sich von dort mit dem Health-Export übernehmen.</p>}
      <ul className="list"><li><LinkRow to="/verbindungen?bereich=holen" icon="link" title="Workouts aus Apple Health holen" sub="Lyfta speichert jedes Workout in Apple Health" /></li></ul>
    </section>
  );
}
