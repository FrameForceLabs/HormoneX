import type { ReactNode } from 'react';

declare global {
  interface Window {
    /** Nur für automatische Tests: fängt das Öffnen fremder Apps ab */
    __hxOpen?: (url: string) => void;
  }
}

/**
 * Link zu einer anderen App (Kurzbefehle, Apple Health, App Store). Ein echter Link, damit iOS ihn als
 * Nutzeraktion öffnet. onOpen läuft zusätzlich (z. B. um danach nach dem Ergebnis zu fragen).
 */
export function ExtLink({ href, className, children, onOpen, newTab, ariaLabel }: {
  href: string; className?: string; children: ReactNode; onOpen?: () => void; newTab?: boolean; ariaLabel?: string;
}) {
  return (
    <a href={href} className={className} target={newTab ? '_blank' : undefined} rel={newTab ? 'noopener noreferrer' : undefined} aria-label={ariaLabel}
      onClick={(e) => {
        if (window.__hxOpen) { e.preventDefault(); window.__hxOpen(href); }
        onOpen?.();
      }}>
      {children}
    </a>
  );
}
