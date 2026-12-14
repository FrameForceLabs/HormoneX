import { ArrowLeftRight, Banknote, Wallet } from 'lucide-react';
import type { Transaction } from '../../lib/types';

/** Gleicher Name → immer dieselbe Farbe */
function hue(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % 360;
}

function initials(name: string): string {
  const clean = name.replace(/[^\p{L}\p{N}& ]/gu, ' ').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) {
    const w = parts[0]!;
    if (w.length <= 2 || w === w.toLowerCase()) return w.slice(0, 2); // „dm“ bleibt „dm“
    if (w === w.toUpperCase()) return w.slice(0, 2); // „REWE“ → „RE“
    return w[0]!.toUpperCase() + w[1]!.toLowerCase(); // „Netflix“ → „Ne“
  }
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
}

interface Props {
  name: string;
  kind?: Transaction['kind'];
  size?: number;
  /** Später: eigenes Logo (z. B. /logos/rewe.svg). Fehlt es, erscheinen Initialen. */
  logoUrl?: string;
  className?: string;
}

/**
 * Rundes Händler-Symbol. Echte Logos werden bewusst NICHT aus dem Internet
 * geladen (Datenschutz) – stattdessen Initialen mit eigener Farbe.
 */
export function MerchantAvatar({ name, kind, size = 44, logoUrl, className = '' }: Props) {
  const style = { width: size, height: size };
  const base = `relative grid shrink-0 place-items-center rounded-full ${className}`;

  if (logoUrl) {
    return <img src={logoUrl} alt="" style={style} className={`${base} bg-white object-contain p-1.5`} />;
  }
  if (kind === 'einnahme' && name === 'Gehalt') {
    return (
      <span style={style} className={`${base} bg-accent/15 text-accent-ink`}>
        <Wallet size={size * 0.42} strokeWidth={2} />
      </span>
    );
  }
  if (kind === 'umbuchung') {
    return (
      <span style={style} className={`${base} bg-surface-3 text-muted`}>
        <ArrowLeftRight size={size * 0.4} strokeWidth={2} />
      </span>
    );
  }
  if (name === 'Bargeld') {
    return (
      <span style={style} className={`${base} bg-surface-3 text-muted`}>
        <Banknote size={size * 0.42} strokeWidth={2} />
      </span>
    );
  }
  const h = hue(name);
  return (
    <span
      style={{
        ...style,
        background: `linear-gradient(135deg, oklch(0.62 0.13 ${h}), oklch(0.45 0.12 ${(h + 30) % 360}))`,
        fontSize: size * 0.34
      }}
      className={`${base} font-semibold tracking-tight text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]`}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
