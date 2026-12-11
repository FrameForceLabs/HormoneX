import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { EmptyArt } from './viz';
import type { DayStatus } from '../lib/schedule';
import { STATUS_LABEL } from '../lib/schedule';

/** Leerer Zustand: kleine Illustration, kurzer Titel, Erklärung, eine Aktion */
export function Empty({ text, action, art, title }: { text: ReactNode; action?: ReactNode; art?: IconName; title?: ReactNode }) {
  return (
    <div className="empty">
      {art ? <EmptyArt icon={art} /> : null}
      {title ? <div className="empty-title">{title}</div> : null}
      <p>{text}</p>
      {action}
    </div>
  );
}

/** Lade-Schimmer statt leerer Fläche */
export function Skeleton({ lines = 0, card = 1 }: { lines?: number; card?: number }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Wird geladen">
      {Array.from({ length: card }, (_, i) => <div key={'c' + i} className="skel skel-card" />)}
      {Array.from({ length: lines }, (_, i) => <div key={'l' + i} className="skel skel-line" style={{ width: `${88 - i * 14}%` }} />)}
    </div>
  );
}

const STATUS_ICON: Record<DayStatus, IconName> = { taken: 'check', skipped: 'skip', open: 'clock', unconfirmed: 'question' };
/** Status immer als Symbol plus Wort */
export function StatusTag({ s }: { s: DayStatus }) {
  return <span className={'status ' + s}><Icon name={STATUS_ICON[s]} size={15} stroke={2.2} />{STATUS_LABEL[s]}</span>;
}

export function SectionHead({ title, action, level = 2 }: { title: ReactNode; action?: ReactNode; level?: 2 | 3 }) {
  const H = level === 2 ? 'h2' : 'h3';
  return <div className="section-head"><H>{title}</H>{action}</div>;
}

export function LinkRow({ to, icon, title, sub, end }: { to: string; icon?: IconName; title: ReactNode; sub?: ReactNode; end?: ReactNode }) {
  return (
    <Link to={to} className="li">
      {icon ? <Icon name={icon} className="silver" /> : null}
      <div className="li-main"><div className="li-title">{title}</div>{sub ? <div className="li-sub">{sub}</div> : null}</div>
      {end ? <div className="li-end">{end}</div> : null}
      <Icon name="chevR" size={18} className="muted" />
    </Link>
  );
}

/** Seitentitel. „large“: großer Titel der Hauptseiten (wie auf „Heute“). */
export function PageTitle({ children, sub, action, large }: { children: ReactNode; sub?: ReactNode; action?: ReactNode; large?: boolean }) {
  return (
    <div className={'row between' + (sub ? ' top' : '') + (large ? ' big-title' : '')} style={{ marginBottom: 4 }}>
      <div className="grow"><h1>{children}</h1>{sub ? <p className="muted small mt1">{sub}</p> : null}</div>
      {action}
    </div>
  );
}

export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return <div className={'bar' + (max > 0 && value > max ? ' over' : '')} role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={Math.round(max)}><i style={{ width: pct + '%' }} /></div>;
}
