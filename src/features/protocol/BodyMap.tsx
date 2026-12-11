import type { CSSProperties } from 'react';
import type { Site } from '../../data/sites';
import { siteHeat } from '../../lib/protocolView';
import { BodyPictures } from '../../ui/anatomy/BodyPictures';
import { PICTURES, pictureSrc, sitePoint, viewSites } from '../../ui/anatomy/pictures';

type MapProps = { lastUse: Map<string, string>; today: string; selected?: string | null; onSelect: (s: Site) => void };

/**
 * Körperkarte für die Injektionsstellen: Muskelfigur aus Bildern (vorne, hinten, links, rechts), die beim Wählen
 * einer Stelle heranzoomt und die Stelle markiert. Das Leuchten zeigt nur, wie kürzlich eine Stelle dokumentiert
 * wurde – HormoneX schlägt keine Stelle vor.
 */
export function BodyMap(props: MapProps) {
  return <BodyPictures {...props} />;
}

/** Kleine Vorschau (vorne und hinten) für die Protokoll-Seite, nur Anzeige */
export function MiniSites({ lastUse, today }: { lastUse: Map<string, string>; today: string }) {
  return (
    <div className="mini-sites" aria-hidden="true">
      {(['vorne', 'hinten'] as const).map((view) => {
        const p = PICTURES[view];
        return (
          <div key={view} className="mini-fig" style={{ aspectRatio: `${p.full.w} / ${p.full.h}` }}>
            <img src={pictureSrc(view, 'ganz')} alt="" draggable={false} decoding="async" />
            {viewSites(view).map((id) => {
              const heat = siteHeat(lastUse.get(id), today);
              const pt = sitePoint(view, id);
              if (!heat || !pt) return null;
              return <i key={id} style={{ left: `${(pt.x / p.full.w) * 100}%`, top: `${(pt.y / p.full.h) * 100}%`, '--heat': heat.toFixed(3) } as CSSProperties} />;
            })}
          </div>
        );
      })}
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
