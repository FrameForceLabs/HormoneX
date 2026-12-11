import { useState, type CSSProperties } from 'react';
import { Page } from '../shell/Page';
import { useProtocol } from './data';
import { useToday } from '../../lib/hooks';
import { BodyMap, lastUseBySite } from './BodyMap';
import { SITES, SITE_BY_ID, type Site } from '../../data/sites';
import { fmtWdShort, relDays } from '../../lib/date';
import { fmtNum } from '../../lib/num';
import { Empty, PageTitle } from '../../ui/common';
import { Icon } from '../../ui/Icon';
import { entryHue } from '../../ui/tokens';

/** Injektionsstellen: reine Dokumentation ("zuletzt vor X Tagen"), keine automatische Empfehlung */
export default function Sites() {
  const today = useToday();
  const { doses, entries } = useProtocol();
  const [sel, setSel] = useState<Site | null>(null);
  const last = lastUseBySite(doses);
  const name = (id: string) => entries.find((e) => e.id === id)?.name ?? 'Gelöschter Eintrag';
  const withSite = doses.filter((d) => d.site && d.status === 'taken').sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? ''));
  const history = sel ? withSite.filter((d) => d.site === sel.id) : [];
  // Reihenfolge bleibt die feste Liste – keine Sortierung, die wie ein Vorschlag wirken könnte
  const used = SITES.filter((x) => last.has(x.id));
  const unused = SITES.filter((x) => !last.has(x.id));
  const siteRow = (x: Site) => {
    const l = last.get(x.id);
    return (
      <li key={x.id}>
        <button className="li" onClick={() => setSel(x)} aria-pressed={sel?.id === x.id}>
          <span className={'site-pip' + (l ? ' on' : '')} aria-hidden="true" />
          <div className="li-main"><div className="li-title">{x.label}</div><div className="li-sub">{l ? `zuletzt ${relDays(l, today)}` : 'noch nicht genutzt'}</div></div>
          <Icon name="chevR" size={18} className="muted" />
        </button>
      </li>
    );
  };

  return (
    <Page title="Injektionsstellen" back="/protokoll">
      <div className="stack loose">
        <PageTitle sub="Nur Dokumentation – HormoneX empfiehlt keine Stelle.">Injektionsstellen</PageTitle>
        <div className="card sites-card">
          <BodyMap lastUse={last} today={today} selected={sel?.id} onSelect={(s) => setSel(sel?.id === s.id ? null : s)} />
          <div className="heat-legend xs subtle" aria-hidden="true"><span className="heat-scale" /> Leuchten = wie kürzlich dokumentiert (28 Tage). Keine Empfehlung.</div>
        </div>
        {sel ? (
          <section className="section" aria-live="polite">
            <h2>{sel.label}</h2>
            {history.length ? (
              <ul className="list">
                {history.slice(0, 30).map((d) => (
                  <li key={d.id} className="li li-static">
                    <i className="hue-bar" style={{ background: entryHue(d.entryId) }} aria-hidden="true" />
                    <div className="li-main"><div className="li-title">{name(d.entryId)}</div><div className="li-sub">{fmtWdShort(d.date)}{d.time ? ` · ${d.time}` : ''} · {relDays(d.date, today)}</div></div>
                    <div className="li-end num">{fmtNum(d.amount, 3)} {d.unit}</div>
                  </li>
                ))}
              </ul>
            ) : <p className="small muted">Für diese Stelle ist noch nichts dokumentiert.</p>}
          </section>
        ) : null}

        <section className="section" aria-labelledby="rot">
          <div className="section-head"><h2 id="rot">Verlauf der Stellen</h2></div>
          {withSite.length ? (
            <div className="card rotation">
              <Icon name="rotate" size={120} stroke={1} className="rotation-mark" />
              <ol className="rot-list">
                {withSite.slice(0, 8).map((d, i) => (
                  <li key={d.id} style={{ '--k': i } as CSSProperties}>
                    <span className="rot-n num">{i + 1}</span>
                    <span className="rot-site">{SITE_BY_ID.get(d.site!)?.label ?? d.site}</span>
                    <span className="rot-meta">{name(d.entryId)} · {fmtWdShort(d.date)} · {relDays(d.date, today)}</span>
                  </li>
                ))}
              </ol>
              <p className="xs subtle">Neueste zuerst – nur Rückblick, kein Plan.</p>
            </div>
          ) : <Empty art="syringe" text="Noch keine Stelle dokumentiert. Tippe bei einer Injektion auf „Injektionsstelle“, um sie festzuhalten." />}
        </section>

        <section className="section">
          <h2>Übersicht</h2>
          {used.length ? <ul className="list">{used.map(siteRow)}</ul> : null}
          {unused.length ? (
            used.length ? (
              <details className="more">
                <summary>Noch nicht genutzt ({unused.length})</summary>
                <ul className="list mt1">{unused.map(siteRow)}</ul>
              </details>
            ) : <ul className="list">{unused.map(siteRow)}</ul>
          ) : null}
        </section>
      </div>
    </Page>
  );
}
