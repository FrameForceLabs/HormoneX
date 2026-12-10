import { useId, useState, type CSSProperties } from 'react';
import { Figure } from '../../ui/anatomy/Figure';
import { TAPES, type Sex, type Tape } from '../../ui/anatomy/paths';
import { BODY_LABEL, type BodyType, type BodyValue, type Settings } from '../../db/types';
import { fmtBody } from '../../lib/body';
import { relDays } from '../../lib/date';
import { svgId } from '../../ui/tokens';
import { unitFor } from './forms';

type Key = keyof (typeof TAPES)['m'];
const LEFT: Key[] = ['neck', 'chest', 'waist', 'hips'];
const RIGHT: Key[] = ['shoulders', 'arm', 'thigh', 'calf'];
/** Höhe der Beschriftung (viewBox-Einheiten); feste Plätze, damit nichts überlappt */
const SLOT: Record<Key, number> = { neck: 46, chest: 116, waist: 186, hips: 256, shoulders: 80, arm: 150, thigh: 250, calf: 344 };
const VB = { x: -100, w: 400, h: 420 };

/**
 * Umfänge an einer stilisierten Figur: Messband-Ellipse an der Stelle, leuchtend wenn erfasst,
 * Beschriftung mit letztem Wert. Antippen öffnet Verlauf und Eintragen.
 */
export function BodyFigure({ sex, last, today, s, onOpen }: { sex: Sex; last: Map<BodyType, BodyValue>; today: string; s: Settings; onOpen: (t: BodyType) => void }) {
  const id = svgId(useId());
  const [hot, setHot] = useState<Key | null>(null);
  const tapes = TAPES[sex];
  const end = (t: Tape) => ({ x: t.side === 'l' ? t.cx - t.rx : t.cx + t.rx, y: t.cy });
  const colX = (side: 'l' | 'r') => (side === 'l' ? 0 : 200);
  const keys = [...LEFT, ...RIGHT];
  return (
    <div className="mfig">
      <svg className="mfig-svg" viewBox={`${VB.x} 0 ${VB.w} ${VB.h}`} aria-hidden="true">
        <defs>
          <filter id={`${id}-tg`} x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="1.6" /></filter>
        </defs>
        <Figure sex={sex} view="vorne" id={`${id}-f`} />
        {keys.map((k, i) => {
          const t = tapes[k];
          const has = last.has(k as BodyType);
          const e = end(t);
          const y = SLOT[k];
          const cx = colX(t.side);
          const front = `M${t.cx - t.rx},${t.cy}A${t.rx},${t.ry} 0 0 0 ${t.cx + t.rx},${t.cy}`;
          const back = `M${t.cx - t.rx},${t.cy}A${t.rx},${t.ry} 0 0 1 ${t.cx + t.rx},${t.cy}`;
          const mid = t.side === 'l' ? Math.min(e.x - 6, cx + 26) : Math.max(e.x + 6, cx - 26);
          return (
            <g key={k} className={'tape' + (has ? ' has' : '') + (hot === k ? ' hot' : '')} style={{ '--k': i } as CSSProperties}>
              <path className="tape-back" d={back} />
              {has ? <path className="tape-glow" d={front} filter={`url(#${id}-tg)`} /> : null}
              <path className="tape-front" d={front} pathLength={1} />
              <path className="tape-lead" d={`M${e.x},${e.y}L${mid},${y}L${cx},${y}`} />
              <circle className="tape-pin" cx={e.x} cy={e.y} r={2.2} />
            </g>
          );
        })}
      </svg>
      {keys.map((k) => {
        const t = tapes[k];
        const v = last.get(k as BodyType);
        const unit = unitFor(k as BodyType, s.units);
        return (
          <button key={k} className={'mcall ' + t.side + (v ? ' has' : '')} style={{ top: `${(SLOT[k] / VB.h) * 100}%` }}
            onClick={() => onOpen(k as BodyType)} onPointerEnter={() => setHot(k)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(k)} onBlur={() => setHot(null)}
            aria-label={`${BODY_LABEL[k as BodyType]}: ${v ? `${fmtBody(k as BodyType, v.value, v.value2, s, false)} ${unit}, ${relDays(v.date, today)}` : 'noch nicht erfasst'}`}>
            <span className="mcall-l">{BODY_LABEL[k as BodyType]}</span>
            <span className="mcall-v num">{v ? <>{fmtBody(k as BodyType, v.value, v.value2, s, false)}<small> {unit}</small></> : '–'}</span>
          </button>
        );
      })}
    </div>
  );
}
