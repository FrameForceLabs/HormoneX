import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from 'react';
import { SITE_BY_ID, SITE_REGIONS, siteOf, type Site, type SiteSide } from '../../data/sites';
import { relDays } from '../../lib/date';
import { siteHeat } from '../../lib/protocolView';
import { Segmented } from '../fields';
import { Icon } from '../Icon';
import { PICTURES, VIEWS, camera, nearRect, pictureSrc, sitePoint, viewFor, viewSites, zoomFor, type Camera, type ViewKey } from './pictures';

/** Reihenfolge beim seitlichen Wischen (wie eine Drehung um die Figur) */
const TURN: ViewKey[] = ['vorne', 'links', 'hinten', 'rechts'];
/** So lange blendet die vorige Ansicht aus (ms, passend zu screens.css) */
const FADE_MS = 280;

interface State {
  view: ViewKey;
  /** Stelle, auf die vergrößert ist (null = ganze Figur) */
  focus: string | null;
  /** Kamerawechsel animieren (nicht beim ersten Bild und nicht bei Größenänderung) */
  anim: boolean;
  /** Ansicht, die gerade ausblendet, mit ihrer letzten Kamera */
  prev: { view: ViewKey; cam: Camera } | null;
  /** Punkte nach einem Ansichtswechsel erst zeigen, wenn der Zoom steht (ms) */
  marksDelay: number;
}

type Props = { lastUse: Map<string, string>; today: string; selected?: string | null; onSelect: (s: Site) => void };

/**
 * Muskelfigur aus Bildern: vorne, hinten, links und rechts. Wird eine Stelle gewählt, vergrößert die Ansicht auf
 * den Oberkörper (Nahansicht) oder die Oberschenkel und markiert die Stelle. Das Leuchten der Punkte zeigt nur,
 * wie kürzlich eine Stelle dokumentiert wurde; HormoneX schlägt keine Stelle vor.
 */
export function BodyPictures({ lastUse, today, selected, onSelect }: Props) {
  const sel = (selected && SITE_BY_ID.get(selected)) || null;
  const stageRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [st, setSt] = useState<State>(() => ({ view: sel ? viewFor(sel.id, 'vorne') : 'vorne', focus: sel?.id ?? null, anim: false, prev: null, marksDelay: 0 }));
  // Seite für die Auswahl per Bereich: folgt der gewählten Stelle, sonst bleibt die zuletzt hier eingestellte
  const [side, setSide] = useState<SiteSide>(sel?.side ?? 'l');
  const [seen, setSeen] = useState<string | null>(sel?.id ?? null);
  const swipe = useRef<{ id: number; x: number; y: number; done: boolean } | null>(null);
  const suppressClick = useRef(false);

  const camOf = (s: Pick<State, 'view' | 'focus'>) => camera(s.view, s.focus, size.w, size.h);
  const cam = camOf(st);
  /** Neue Ansicht zeigen; die bisherige blendet mit ihrer Kamera aus */
  const turn = (s: State, view: ViewKey, focus: string | null): State =>
    view === s.view
      ? { ...s, focus, anim: true }
      : { view, focus, anim: true, prev: { view: s.view, cam: camOf(s) }, marksDelay: focus && zoomFor(view, focus) ? 380 : 0 };

  // Auswahl von außen (Tippen hier, Liste, gespeicherter Wert): passende Ansicht zeigen und hineinzoomen
  if ((sel?.id ?? null) !== seen) {
    setSeen(sel?.id ?? null);
    if (sel) {
      setSide(sel.side);
      setSt(turn(st, viewFor(sel.id, st.view), sel.id));
    } else if (st.focus) setSt({ ...st, focus: null, anim: true });
  }

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight;
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
      // Größenänderung ohne Animation
      setSt((s) => (s.anim ? { ...s, anim: false } : s));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!st.prev) return;
    const t = window.setTimeout(() => setSt((s) => (s.prev ? { ...s, prev: null } : s)), FADE_MS + 40);
    return () => window.clearTimeout(t);
  }, [st.prev]);

  const showView = (view: ViewKey) => {
    if (view === st.view) return;
    setSt(turn(st, view, st.focus && sitePoint(view, st.focus) ? st.focus : null));
  };

  /** Stelle antippen: neue Stelle wählen; die gewählte erst heranholen, beim zweiten Tippen weitergeben */
  const pick = (s: Site) => {
    if (suppressClick.current) return;
    if (s.id === sel?.id && cam.zoom === 'ganz') {
      setSt(turn(st, viewFor(s.id, st.view), s.id));
      return;
    }
    onSelect(s);
  };
  /** Bei der Auswahl unter der Figur die Figur ins Bild holen, damit Zoom und Markierung zu sehen sind */
  const reveal = () => {
    const el = stageRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top >= 56 && r.bottom <= window.innerHeight - 88) return;
    const smooth = !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    el.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
  };
  const pickRegion = (region: string) => {
    const s = siteOf(region, side);
    if (!s) return;
    reveal();
    pick(s);
  };
  const changeSide = (v: SiteSide) => {
    setSide(v);
    if (sel && sel.side !== v) {
      const s = siteOf(sel.region, v);
      if (!s) return;
      reveal();
      onSelect(s);
    }
  };

  // Seitlich wischen dreht die Figur um eine Ansicht weiter; senkrecht bleibt Scrollen der Seite
  const onPointerDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false };
    suppressClick.current = false;
  };
  const onPointerMove = (e: RPointerEvent<HTMLDivElement>) => {
    const g = swipe.current;
    if (!g || g.id !== e.pointerId || g.done) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    g.done = true;
    suppressClick.current = true;
    const i = TURN.indexOf(st.view);
    showView(TURN[(i + (dx < 0 ? 1 : -1) + TURN.length) % TURN.length] ?? 'vorne');
  };
  const onPointerEnd = (e: RPointerEvent<HTMLDivElement>) => {
    if (swipe.current?.id !== e.pointerId) return;
    swipe.current = null;
    // Ein Tippen nach dem Wischen nicht als Auswahl werten
    window.setTimeout(() => { suppressClick.current = false; }, 60);
  };

  const viewLabel = VIEWS.find((v) => v.key === st.view)?.label ?? '';
  const ready = size.w > 0 && size.h > 0;
  const selLast = sel ? lastUse.get(sel.id) : undefined;
  const zoomed = ready && cam.zoom !== 'ganz';

  return (
    <div className="bp">
      {/* Ansichtswahl über der Figur: unten läge sie unter dem schwebenden Plus-Knopf */}
      <Segmented label="Ansicht der Figur" value={st.view} onChange={showView} options={VIEWS.map((v) => ({ value: v.key, label: v.label }))} />
      <div ref={stageRef} className={'bp-stage' + (st.anim ? ' anim' : '')} role="group"
        aria-label={`Muskelfigur, Ansicht ${viewLabel.toLowerCase()}. Zum Drehen seitlich wischen.`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
        {ready ? VIEWS.map(({ key }) => {
          const on = key === st.view;
          const leaving = !on && st.prev?.view === key;
          const c = on ? cam : leaving && st.prev ? st.prev.cam : camOf({ view: key, focus: null });
          const p = PICTURES[key];
          const n = nearRect(key);
          return (
            <div key={key} className={'bp-layer' + (on ? ' on' : '') + (c.zoom === 'oben' ? ' near' : '')} aria-hidden="true"
              style={{ width: p.full.w, height: p.full.h, transform: `translate(${c.tx.toFixed(2)}px, ${c.ty.toFixed(2)}px) scale(${c.k.toFixed(4)})` }}>
              <img className="bp-full" src={pictureSrc(key, 'ganz')} width={p.full.w} height={p.full.h} alt="" draggable={false} decoding="async" />
              <img className="bp-near" src={pictureSrc(key, 'nah')} alt="" draggable={false} decoding="async"
                style={{ left: n.x, top: n.y, width: n.w, height: n.h }} />
            </div>
          );
        }) : null}
        {ready ? (
          // Bei einem Ansichtswechsel neu aufbauen; die Punkte erscheinen, wenn die Ansicht steht
          <div key={st.view} className="bp-marks" style={{ '--marks-delay': `${st.marksDelay}ms` } as CSSProperties}>
            {viewSites(st.view).map((id) => {
              const s = SITE_BY_ID.get(id);
              const pt = sitePoint(st.view, id);
              if (!s || !pt) return null;
              const x = cam.tx + cam.k * pt.x, y = cam.ty + cam.k * pt.y;
              const out = x < 4 || y < 4 || x > size.w - 4 || y > size.h - 4;
              const last = lastUse.get(id);
              const isSel = sel?.id === id;
              return (
                <button key={id} type="button"
                  className={'bp-dot' + (isSel ? ' sel' : '') + (last ? ' used' : '') + (out ? ' out' : '')}
                  style={{ transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`, '--heat': siteHeat(last, today).toFixed(3) } as CSSProperties}
                  aria-pressed={isSel}
                  aria-label={`${s.label}${last ? ', zuletzt ' + relDays(last, today) : ', noch nicht genutzt'}`}
                  onClick={() => pick(s)}>
                  <span aria-hidden="true" />
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
      {/* Unter dem Bild, damit der Knopf keine Stelle verdeckt */}
      <div className={'bp-under' + (zoomed ? ' zoomed' : '')}>
        <p className="xs subtle bp-hint" aria-live="polite">
          {sel ? <>Gewählt: <b>{sel.label}</b> · {selLast ? `zuletzt ${relDays(selLast, today)}` : 'noch nicht genutzt'}</> : 'Tippe auf einen Punkt oder wähle unten Seite und Stelle.'}
        </p>
        {zoomed ? (
          <button type="button" className="chip bp-zoomout" onClick={() => setSt({ ...st, focus: null, anim: true })}>
            <Icon name="zoomOut" size={17} /> Ganzer Körper
          </button>
        ) : null}
      </div>
      <div className="bp-pick">
        <Segmented label="Körperseite" value={side} onChange={changeSide}
          options={[{ value: 'l' as SiteSide, label: 'Linke Körperseite' }, { value: 'r' as SiteSide, label: 'Rechte Körperseite' }]} />
        <div className="chips bp-chips" role="group" aria-label="Stelle">
          {SITE_REGIONS.map((r) => (
            <button key={r.id} type="button" className="chip" aria-pressed={sel?.region === r.id}
              aria-label={`${r.label}, ${side === 'l' ? 'linke' : 'rechte'} Körperseite`} onClick={() => pickRegion(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
