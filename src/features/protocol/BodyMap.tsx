import { SITES, type Site } from '../../data/sites';
import { relDays } from '../../lib/date';

/** Stilisierte Silhouette, eigene Zeichnung */
function Silhouette() {
  return (
    <g fill="#171C24" stroke="#3A4352" strokeWidth="1.5">
      <ellipse cx="100" cy="38" rx="22" ry="26" />
      <path d="M88 62h24l2 12c14 2 30 8 36 16l10 70-6 54-12 2-4-52-6-24v60l6 30-8 120-6 22h-22l2-24-6-112-2-6-2 6-6 112 2 24H64l-6-22-8-120 6-30v-60l-6 24-4 52-12-2-6-54 10-70c6-8 22-14 36-16z" />
    </g>
  );
}

export function BodyMap({ lastUse, today, selected, onSelect }: { lastUse: Map<string, string>; today: string; selected?: string | null; onSelect: (s: Site) => void }) {
  return (
    <div className="bodymap">
      {(['vorne', 'hinten'] as const).map((view) => (
        <figure key={view} style={{ margin: 0 }}>
          <svg viewBox="0 0 200 420" role="group" aria-label={`Körperkarte ${view}`}>
            <Silhouette />
            {SITES.filter((s) => s.view === view).map((s) => {
              const last = lastUse.get(s.id);
              const isSel = selected === s.id;
              return (
                <g key={s.id} className="site-dot" role="button" tabIndex={0} aria-label={`${s.label}${last ? ', zuletzt ' + relDays(last, today) : ', noch nicht genutzt'}`}
                  onClick={() => onSelect(s)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(s); } }}>
                  <circle className="hit" cx={s.x} cy={s.y} r={16} />
                  <circle cx={s.x} cy={s.y} r={isSel ? 9 : 7} fill={isSel ? '#1F6BFF' : last ? '#5CA8FF' : '#000'} stroke={isSel ? '#fff' : '#5CA8FF'} strokeWidth={2} />
                </g>
              );
            })}
          </svg>
          <figcaption className="xs muted" style={{ textAlign: 'center' }}>{view === 'vorne' ? 'Vorne (deine linke Seite rechts im Bild)' : 'Hinten'}</figcaption>
        </figure>
      ))}
    </div>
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
