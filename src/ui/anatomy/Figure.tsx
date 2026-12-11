import { BODY, CONTOURS, HEAD, type Sex, type View } from './paths';
import { C } from '../tokens';

/** Stilisierte Figur als SVG-Gruppe: Glasfüllung, feine Konturen, Leuchtkante. id: eindeutiger Präfix für Verläufe. */
export function Figure({ sex, view, id }: { sex: Sex; view: View; id: string }) {
  const d = BODY[sex];
  const h = HEAD[sex];
  const lines = CONTOURS[`${sex}-${view}`];
  const head = <ellipse cx={h.cx} cy={h.cy} rx={h.rx} ry={h.ry} />;
  return (
    <g aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2B2F37" /><stop offset="0.45" stopColor="#1A1C21" /><stop offset="1" stopColor="#0E0F12" />
        </linearGradient>
        <radialGradient id={`${id}-hl`} cx="0.5" cy="0.26" r="0.42">
          <stop offset="0" style={{ stopColor: C.accent }} stopOpacity="0.12" /><stop offset="1" style={{ stopColor: C.accent }} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="0.25">
          <stop offset="0" style={{ stopColor: C.accent }} stopOpacity="0.9" /><stop offset="0.5" style={{ stopColor: 'var(--accent-hi)' }} stopOpacity="0.22" /><stop offset="1" style={{ stopColor: C.accent2 }} stopOpacity="0.6" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-20%" y="-10%" width="140%" height="120%"><feGaussianBlur stdDeviation="6" /></filter>
      </defs>
      <g opacity="0.3" filter={`url(#${id}-glow)`} style={{ stroke: C.accent }} strokeWidth="3" fill="none"><path d={d} />{head}</g>
      <g fill={`url(#${id}-fill)`}><path d={d} />{head}</g>
      <path d={d} fill={`url(#${id}-hl)`} />
      <g fill="none" stroke="rgba(255,255,255,0.085)" strokeWidth="1" strokeLinecap="round">
        {lines.map((c) => <path key={c} d={c} />)}
        <g transform="matrix(-1 0 0 1 200 0)">{lines.map((c) => <path key={c} d={c} />)}</g>
      </g>
      <g fill="none" stroke={`url(#${id}-rim)`} strokeWidth="1.2"><path d={d} />{head}</g>
    </g>
  );
}

export type { Sex, View };
