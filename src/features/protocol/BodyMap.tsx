import { useId } from 'react';
import { SITES, sitePos, type Site } from '../../data/sites';
import { relDays } from '../../lib/date';
import { useSettings } from '../../lib/hooks';
import { siteHeat } from '../../lib/protocolView';
import { Figure } from '../../ui/anatomy/Figure';
import { C, svgId } from '../../ui/tokens';

/** Figur passend zum Profil (ohne Angabe: männliche Figur) */
export function useFigureSex(): 'm' | 'w' {
  const s = useSettings();
  return s.profile.sex === 'w' ? 'w' : 'm';
}

/**
 * Körperkarte vorne und hinten. Das Leuchten zeigt nur, wie kürzlich eine Stelle dokumentiert wurde –
 * HormoneX schlägt keine Stelle vor.
 */
export function BodyMap({ lastUse, today, selected, onSelect }: { lastUse: Map<string, string>; today: string; selected?: string | null; onSelect: (s: Site) => void }) {
  const sex = useFigureSex();
  const id = svgId(useId());
  return (
    <div className="bodymap">
      {(['vorne', 'hinten'] as const).map((view) => (
        <figure key={view} style={{ margin: 0 }}>
          <svg viewBox="0 0 200 420" role="group" aria-label={`Körperkarte ${view}`}>
            <defs>
              <radialGradient id={`${id}-heat`}><stop offset="0" stopColor={C.accent} stopOpacity="0.8" /><stop offset="1" stopColor={C.accent} stopOpacity="0" /></radialGradient>
            </defs>
            <Figure sex={sex} view={view} id={`${id}-${view}`} />
            {SITES.filter((s) => s.view === view).map((s) => {
              const last = lastUse.get(s.id);
              const heat = siteHeat(last, today);
              const isSel = selected === s.id;
              const { x, y } = sitePos(s, sex);
              return (
                <g key={s.id} className={'site-dot' + (isSel ? ' sel' : '') + (last ? ' used' : '')} role="button" tabIndex={0} aria-pressed={isSel}
                  aria-label={`${s.label}${last ? ', zuletzt ' + relDays(last, today) : ', noch nicht genutzt'}`}
                  onClick={() => onSelect(s)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(s); } }}>
                  <circle className="hit" cx={x} cy={y} r={16} />
                  {heat > 0 ? <circle cx={x} cy={y} r={8 + 10 * heat} fill={`url(#${id}-heat)`} opacity={0.3 + 0.7 * heat} /> : null}
                  <circle className="ring" cx={x} cy={y} r={isSel ? 8 : 6} />
                  {isSel ? <circle className="sel-pulse" cx={x} cy={y} r={8} /> : null}
                </g>
              );
            })}
          </svg>
          <figcaption className="xs subtle" style={{ textAlign: 'center' }}>{view === 'vorne' ? 'Vorne (deine linke Seite rechts im Bild)' : 'Hinten'}</figcaption>
        </figure>
      ))}
    </div>
  );
}

/** Kleine Vorschau (vorne und hinten) für die Protokoll-Seite, nur Anzeige */
export function MiniSites({ lastUse, today }: { lastUse: Map<string, string>; today: string }) {
  const sex = useFigureSex();
  const id = svgId(useId());
  return (
    <svg className="mini-sites" viewBox="0 0 420 420" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-heat`}><stop offset="0" stopColor={C.accent} stopOpacity="0.9" /><stop offset="1" stopColor={C.accent} stopOpacity="0" /></radialGradient>
      </defs>
      {(['vorne', 'hinten'] as const).map((view, i) => (
        <g key={view} transform={`translate(${i * 220} 0)`}>
          <Figure sex={sex} view={view} id={`${id}-${view}`} />
          {SITES.filter((s) => s.view === view).map((s) => {
            const heat = siteHeat(lastUse.get(s.id), today);
            const { x, y } = sitePos(s, sex);
            return heat > 0 ? <circle key={s.id} cx={x} cy={y} r={10 + 14 * heat} fill={`url(#${id}-heat)`} opacity={0.35 + 0.65 * heat} /> : <circle key={s.id} cx={x} cy={y} r={4} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" />;
          })}
        </g>
      ))}
    </svg>
  );
}

export function lastUseBySite(doses: { site?: string | null; status: string; date: string }[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const d of doses) {
    if (!d.site || d.status !== 'taken') continue;
    const cur = m.get(d.site);
    if (!cur || d.date > cur) m.set(d.site, d.date);
  }
  return m;
}
