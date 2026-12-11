import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Page } from '../shell/Page';
import { db } from '../../db/db';
import { useProtocol } from '../protocol/data';
import { useGuard, useSettings, useToday } from '../../lib/hooks';
import { addDays, addMonths, fmtMonthYear, fmtWdShort, ISO_WD_SHORT, startOfMonth, startOfWeek, daysInRange, parseDate } from '../../lib/date';
import { adherence, buildRange, groupVersions, plannedFor } from '../../lib/schedule';
import { Icon } from '../../ui/Icon';
import { Segmented, Switch } from '../../ui/fields';
import { DaySheet } from '../timeline/DaySheet';
import { Sheet } from '../../ui/Sheet';
import { buildIcs, type IcsEvent } from '../../lib/ics';
import { download } from '../../lib/csv';
import { useToast } from '../../ui/toast';
import { SLOT_LABEL } from '../../db/types';
import { fmtNum } from '../../lib/num';
import { useHSwipe } from '../../ui/gestures';

export default function CalendarView() {
  const today = useToday();
  const proto = useProtocol();
  const [mode, setMode] = useState<'monat' | 'woche'>('monat');
  const [anchor, setAnchor] = useState(today);
  const [day, setDay] = useState<string | null>(null);
  const [ics, setIcs] = useState(false);
  const from = mode === 'monat' ? startOfWeek(startOfMonth(anchor)) : startOfWeek(anchor);
  const to = mode === 'monat' ? addDays(from, 41) : addDays(from, 6);
  const d = useLiveQuery(async () => ({
    workouts: await db.workouts.where('date').between(from, to, true, true).toArray(),
    panels: await db.labPanels.where('date').between(from, to, true, true).toArray()
  }), [from, to]);
  const items = useMemo(() => buildRange(from, to, today, proto), [from, to, today, proto]);
  const month = anchor.slice(0, 7);
  const step = (dir: 1 | -1) => setAnchor((a) => (mode === 'monat' ? addMonths(a, dir) : addDays(a, dir * 7)));
  // seitlich wischen: vorheriger / nächster Monat bzw. Woche
  const pager = useHSwipe<HTMLDivElement>(step);

  const cell = (date: string) => {
    const its = items.get(date) ?? [];
    const a = adherence(its);
    const w = d?.workouts.filter((x) => x.date === date) ?? [];
    const p = d?.panels.filter((x) => x.date === date) ?? [];
    const label = [`${fmtWdShort(date)}`, a.total ? `${a.taken} von ${a.total} Einnahmen genommen${a.unconfirmed ? `, ${a.unconfirmed} unbestätigt` : ''}` : null, w.length ? 'Training' : null, p.length ? 'Bluttest' : null].filter(Boolean).join(', ');
    return { a, w, p, label };
  };

  return (
    <Page title="Kalender" wide>
      <div className="stack loose">
        <div className="row between">
          <h1>Kalender</h1>
          <button className="btn" onClick={() => setIcs(true)}><Icon name="share" size={18} /> .ics-Export</button>
        </div>
        <Segmented label="Ansicht" value={mode} onChange={setMode} options={[{ value: 'monat', label: 'Monat' }, { value: 'woche', label: 'Woche' }]} />
        <div className="row between">
          <button className="icon-btn bordered" aria-label="Zurück" onClick={() => step(-1)}><Icon name="chevL" /></button>
          <button className="btn ghost" onClick={() => setAnchor(today)}>{mode === 'monat' ? fmtMonthYear(anchor) : `${fmtWdShort(from)} – ${fmtWdShort(to)}`}</button>
          <button className="icon-btn bordered" aria-label="Weiter" onClick={() => step(1)}><Icon name="chevR" /></button>
        </div>
        <div ref={pager.ref} className="hswipe" {...pager.swipe}>
        {mode === 'monat' ? (
          <div>
            <div className="cal-grid">{ISO_WD_SHORT.map((w) => <div key={w} className="cal-wd">{w}</div>)}</div>
            <div className="cal-grid">
              {daysInRange(from, to).map((date) => {
                const c = cell(date);
                const st = c.a.total === 0 ? null : c.a.unconfirmed ? 'unconfirmed' : c.a.taken === c.a.total ? 'taken' : 'open';
                return (
                  <button key={date} className={'cal-day' + (date.slice(0, 7) !== month ? ' out' : '') + (date === today ? ' today' : '')} aria-label={c.label} onClick={() => setDay(date)}>
                    <span className="d">{parseDate(date).getDate()}</span>
                    <span className="cal-dots">
                      {st === 'taken' ? <Icon name="check" className="ok" stroke={3} /> : st === 'unconfirmed' ? <Icon name="question" className="warn" stroke={2.4} /> : st === 'open' ? <Icon name="clock" className="muted" /> : null}
                      {c.w.length ? <Icon name="training" className="accent" stroke={2.4} /> : null}
                      {c.p.length ? <Icon name="flask" className="silver" stroke={2.2} /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="chart-legend mt2">
              <span><Icon name="check" size={14} className="ok" /> alle genommen</span><span><Icon name="question" size={14} className="warn" /> unbestätigt</span>
              <span><Icon name="clock" size={14} className="muted" /> offen</span><span><Icon name="training" size={14} className="accent" /> Training</span><span><Icon name="flask" size={14} className="silver" /> Bluttest</span>
            </div>
          </div>
        ) : (
          <ul className="list">
            {daysInRange(from, to).map((date) => {
              const c = cell(date);
              return (
                <li key={date}>
                  <button className="li" onClick={() => setDay(date)} style={{ alignItems: 'flex-start' }}>
                    <div className="li-main">
                      <div className="li-title">{fmtWdShort(date)}{date === today ? <span className="badge" style={{ marginLeft: 8 }}>heute</span> : null}</div>
                      <div className="li-sub">{[c.a.total ? `${c.a.taken}/${c.a.total} Einnahmen${c.a.unconfirmed ? ` · ${c.a.unconfirmed} unbestätigt` : ''}` : null, ...c.w.map((w) => w.name), ...c.p.map((p) => (p.status === 'geplant' ? 'Bluttest geplant' : 'Bluttest'))].filter(Boolean).join(' · ') || 'nichts erfasst'}</div>
                    </div>
                    <Icon name="chevR" size={18} className="muted" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        </div>
      </div>
      {day ? <DaySheet date={day} onClose={() => setDay(null)} /> : null}
      {ics ? <IcsSheet onClose={() => setIcs(false)} /> : null}
    </Page>
  );
}

/** Kalenderdatei für die Kalender-App des Geräts. Erinnerungen kommen dort zuverlässig an, ganz ohne Server. */
function IcsSheet({ onClose }: { onClose: () => void }) {
  const today = useToday();
  const s = useSettings();
  const toast = useToast();
  const proto = useProtocol();
  const [weeks, setWeeks] = useState<'4' | '8' | '12'>('4');
  const [doses, setDoses] = useState(true);
  const [labs, setLabs] = useState(true);
  const [alarm, setAlarm] = useState(true);
  const [neutral, setNeutral] = useState(true);
  const [go, busy] = useGuard(async () => {
    const events: IcsEvent[] = [];
    if (doses) {
      const byEntry = groupVersions(proto.versions);
      for (const date of daysInRange(today, addDays(today, Number(weeks) * 7 - 1))) {
        const planned = plannedFor(date, proto.entries, byEntry);
        const bySlot = new Map<string, typeof planned>();
        for (const p of planned) { const a = bySlot.get(p.slot); if (a) a.push(p); else bySlot.set(p.slot, [p]); }
        for (const [slot, its] of bySlot) {
          const title = neutral ? 'HormoneX: Erinnerung' : `HormoneX: ${its.map((i) => `${i.name} ${fmtNum(i.amount, 3)} ${i.unit}`).join(', ')}`;
          events.push({ uid: `dose-${date}-${slot}`, date, time: s.slotTimes[slot as keyof typeof s.slotTimes], durationMin: 10, title, description: neutral ? `${SLOT_LABEL[slot as keyof typeof SLOT_LABEL]} – Details in der App` : undefined, alarmMin: alarm ? 0 : null });
        }
      }
    }
    if (labs) {
      for (const p of await db.labPanels.where('status').equals('geplant').toArray()) {
        if (p.date < today) continue;
        events.push({ uid: `lab-${p.id}`, date: p.date, time: p.time ?? null, durationMin: 30, title: neutral ? 'HormoneX: Termin' : `Bluttest${p.lab ? ` (${p.lab})` : ''}`, alarmMin: alarm ? 60 : null });
      }
    }
    if (!events.length) { toast.show('Im gewählten Zeitraum gibt es nichts zu exportieren.', { error: true }); return; }
    download(`hormonex-${today}.ics`, buildIcs(events), 'text/calendar;charset=utf-8');
    toast.show(`${events.length} Termine exportiert`);
    onClose();
  });
  return (
    <Sheet title="Kalender-Export (.ics)" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Abbrechen</button><button className="btn primary" disabled={busy} onClick={() => void go()}>Exportieren</button></>}>
      <div className="stack">
        <p className="small muted">Öffne die Datei auf deinem Gerät, um die Termine in deine Kalender-App zu übernehmen. Erinnerungen kommen dann über den Kalender – zuverlässig und ohne Server. Spätere Planänderungen erfordern einen neuen Export.</p>
        <Switch label="Geplante Einnahmen" checked={doses} onChange={setDoses} />
        {doses ? <Segmented label="Zeitraum" value={weeks} onChange={setWeeks} options={[{ value: '4', label: '4 Wochen' }, { value: '8', label: '8 Wochen' }, { value: '12', label: '12 Wochen' }]} /> : null}
        <Switch label="Geplante Bluttests" checked={labs} onChange={setLabs} />
        <Switch label="Mit Erinnerung" checked={alarm} onChange={setAlarm} />
        <Switch label="Neutrale Texte" hint="Ohne Substanznamen und Mengen – empfohlen, weil Kalender oft synchronisiert und auf dem Sperrbildschirm angezeigt werden." checked={neutral} onChange={setNeutral} />
      </div>
    </Sheet>
  );
}
