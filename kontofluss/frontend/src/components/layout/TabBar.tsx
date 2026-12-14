import { motion } from 'motion/react';
import { NavLink, useLocation } from 'react-router-dom';
import { NAV } from './nav';

/** Untere Navigationsleiste (iPhone) mit gleitender Markierung */
export function TabBar() {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Hauptnavigation" className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[max(env(safe-area-inset-bottom),10px)] lg:hidden">
      <ul className="glass mx-auto flex max-w-md items-stretch justify-between rounded-[26px] p-1.5 shadow-[0_10px_40px_-12px_rgb(0_0_0/0.55)]">
        {NAV.filter((n) => n.tab).map((n) => {
          const active = n.to === '/' ? pathname === '/' : pathname.startsWith(n.to);
          const Icon = n.icon;
          return (
            <li key={n.to} className="flex-1">
              <NavLink
                to={n.to}
                className={`relative flex flex-col items-center gap-0.5 rounded-[20px] py-2 text-[10.5px] font-medium transition-colors ${
                  active ? 'text-fg' : 'text-muted'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                {active && (
                  <motion.span
                    layoutId="tab-pill"
                    className="absolute inset-0 rounded-[20px] bg-surface-3/80"
                    transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                  />
                )}
                <Icon size={21} strokeWidth={active ? 2.3 : 1.9} className={`relative ${active ? 'text-accent' : ''}`} />
                <span className="relative">{n.label}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
