import { useState } from 'react';
import { Page } from '../shell/Page';
import { useProtocol } from './data';
import { useToday } from '../../lib/hooks';
import { BodyMap, lastUseBySite } from './BodyMap';
import { SITES, type Site } from '../../data/sites';
import { fmtWdShort, relDays } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { PageTitle } from '../../ui/common';

/** Injektionsstellen: reine Dokumentation ("zuletzt vor X Tagen"), keine automatische Empfehlung */
export default function Sites() {
  const today = useToday();
  const { doses, entries } = useProtocol();
  const [sel, setSel] = useState<Site | null>(null);
  const last = lastUseBySite(doses);
  const name = (id: string) => entries.find((e) => e.id === id)?.name ?? 'Gelöschter Eintrag';
  const history = sel ? doses.filter((d) => d.site === sel.id && d.status === 'taken').sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? '')) : [];

  return (
    <Page title="Injektionsstellen" back="/protokoll">
      <div className="stack loose">
        <PageTitle sub="Nur Dokumentation. Stellen setzt du in der jeweiligen Einnahme. HormoneX empfiehlt keine Stelle.">Injektionsstellen</PageTitle>
        <BodyMap lastUse={last} today={today} selected={sel?.id} onSelect={setSel} />
        {sel ? (
          <section className="section">
            <h2>{sel.label}</h2>
            {history.length ? (
              <ul className="list">
                {history.slice(0, 30).map((d) => (
                  <li key={d.id} className="li li-static">
                    <div className="li-main"><div className="li-title">{name(d.entryId)}</div><div className="li-sub">{fmtWdShort(d.date)}{d.time ? ` · ${d.time}` : ''} · {relDays(d.date, today)}</div></div>
                    <div className="li-end num">{fmtNum(d.amount, 3)} {d.unit}</div>
                  </li>
                ))}
              </ul>
            ) : <p className="small muted">Für diese Stelle ist noch nichts dokumentiert.</p>}
          </section>
        ) : null}
        <section className="section">
          <h2>Übersicht</h2>
          <ul className="list">
            {SITES.map((s) => {
              const l = last.get(s.id);
              return (
                <li key={s.id}>
                  <button className="li" onClick={() => setSel(s)} aria-pressed={sel?.id === s.id}>
                    <div className="li-main"><div className="li-title">{s.label}</div></div>
                    <div className="li-end small silver">{l ? `zuletzt ${relDays(l, today)}` : 'noch nicht genutzt'}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </Page>
  );
}
