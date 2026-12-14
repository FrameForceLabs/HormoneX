import { motion } from 'motion/react';
import { NavLink, useLocation } from 'react-router-dom';
import { NAV } from './nav';

/** Seitenleiste am Laptop (ab 1024 px) */
export function Sidebar() {
  const { pathname } = useLocation();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line px-4 py-6 lg:flex">
      <div className="mb-8 flex items-center gap-2.5 px-2">
        <img src="./icons/logo.svg" alt="" className="size-9 rounded-xl" />
        <span className="text-lg font-semibold tracking-tight">Kontofluss</span>
      </div>
      <nav aria-label="Hauptnavigation">
        <ul className="grid grid-cols-1 gap-1">
          {NAV.map((n) => {
            const active = n.to === '/' ? pathname === '/' : pathname.startsWith(n.to);
            const Icon = n.icon;
            return (
              <li key={n.to}>
                <NavLink
                  to={n.to}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    active ? 'text-fg' : 'text-muted hover:text-fg'
                  }`}
                >
                  {active && (
                    <motion.span layoutId="side-pill" className="absolute inset-0 rounded-xl bg-surface-2" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />
                  )}
                  <Icon size={19} className={`relative ${active ? 'text-accent' : ''}`} />
                  <span className="relative">{n.label}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>
      <p className="mt-auto px-2 text-xs text-subtle">Demo mit Beispieldaten · Phase 1</p>
    </aside>
  );
}
