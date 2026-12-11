import { lazy, Suspense, useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { Icon, type IconName } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import type { Settings } from '../../db/types';
import { MenuCtx, type DeviceStep } from './menuContext';
import markUrl from '../../assets/mark.png';
import { QuickAdd } from './QuickAdd';
import { useToast } from '../../ui/toast';
import { PULL_AT, usePullToRefresh } from '../../ui/gestures';

const DeviceSheet = lazy(() => import('../data/DeviceSync'));

interface NavItem { to: string; label: string; icon: IconName; on: boolean; end?: boolean }

export function useNavItems(s: Settings) {
  const tabs: NavItem[] = [
    { to: '/', label: 'Heute', icon: 'today', on: true, end: true },
    { to: '/training', label: 'Training', icon: 'training', on: s.modules.training },
    { to: '/ernaehrung', label: 'Ernährung', icon: 'nutrition', on: s.modules.nutrition },
    { to: '/protokoll', label: 'Protokoll', icon: 'syringe', on: s.modules.protocol },
    { to: '/gesundheit', label: 'Gesundheit', icon: 'health', on: s.modules.health }
  ];
  const menu: NavItem[] = [
    { to: '/zeitachse', label: 'Zeitachse', icon: 'timeline', on: s.modules.timeline },
    { to: '/kalender', label: 'Kalender', icon: 'calendar', on: s.modules.calendar },
    { to: '/notizen', label: 'Notizen', icon: 'note', on: s.modules.notes },
    { to: '/rechner', label: 'Rechner', icon: 'calc', on: true },
    { to: '/verbindungen', label: 'Apple Health & Apps', icon: 'link', on: true },
    { to: '/daten', label: 'Berichte und Backup', icon: 'file', on: true },
    { to: '/einstellungen', label: 'Einstellungen', icon: 'settings', on: true }
  ];
  return { tabs: tabs.filter((t) => t.on), menu: menu.filter((m) => m.on) };
}

export function Shell({ settings, children }: { settings: Settings; children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [device, setDevice] = useState<DeviceStep | null>(null);
  const nav = useNavigate();
  const { pathname } = useLocation();
  const navType = useNavigationType();
  const { tabs, menu } = useNavItems(settings);
  // Eine neu geöffnete Seite beginnt oben; „Zurück“ und Wechsel innerhalb einer Seite lassen die Position
  useLayoutEffect(() => {
    if (navType === 'PUSH') window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  // Nach unten ziehen am Seitenanfang: nach einer neuen App-Version suchen. Daten liegen auf dem Gerät und sind nie veraltet.
  const toast = useToast();
  const { pull, busy } = usePullToRefresh(async () => {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (!reg) { toast.show('Nach Updates suchen ist in diesem Browser gerade nicht möglich.'); return; }
    try {
      await reg.update();
      toast.show(reg.installing || reg.waiting ? 'Neue Version gefunden – sie wird vorbereitet.' : 'HormoneX ist aktuell.');
    } catch {
      toast.show('Keine Verbindung – später noch einmal versuchen.');
    }
  }, true);
  // aktiver Tab für die gleitende Markierung (−1 = Seite aus dem Menü)
  const active = tabs.findIndex((t) => (t.to === '/' ? pathname === '/' : pathname === t.to || pathname.startsWith(t.to + '/')));

  return (
    <MenuCtx.Provider value={{ open: () => setMenuOpen(true), openDevice: (step = 'home') => { setMenuOpen(false); setDevice(step); } }}>
      <a href="#main" className="skip-link" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Zum Inhalt springen</a>
      <nav className="sidebar" aria-label="Hauptnavigation">
        <NavLink to="/" className="brand" aria-label="HormoneX – Heute" style={{ background: 'none' }}>
          <img src={markUrl} alt="" width={41} height={26} />
          <span className="wordmark">HORMONE<b>X</b></span>
        </NavLink>
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.end}>
            <Icon name={t.icon} />{t.label}
          </NavLink>
        ))}
        <div className="side-sep" />
        {menu.map((m) => <NavLink key={m.to} to={m.to}><Icon name={m.icon} />{m.label}</NavLink>)}
      </nav>

      <div className="shell">{children}</div>

      <div className="ptr" aria-hidden="true" data-ready={pull >= PULL_AT || busy ? '' : undefined} data-busy={busy ? '' : undefined}
        style={{
          opacity: Math.min(1, pull / 36),
          transform: `translate(-50%, ${Math.round(pull * 0.55 - 30)}px) scale(${(0.55 + 0.45 * Math.min(1, pull / PULL_AT)).toFixed(3)})`,
          transition: pull === 0 || busy ? 'transform 420ms var(--spring-soft), opacity 220ms var(--ease-out)' : 'none'
        }}>
        <span className="ptr-pill"><span style={{ display: 'grid', transform: busy ? undefined : `rotate(${Math.round(pull * 3.4)}deg)` }}><Icon name="rotate" size={20} stroke={2.2} /></span></span>
      </div>

      <button className="fab" aria-label="Erfassen" onClick={() => setAddOpen(true)}><Icon name="plus" size={28} stroke={2.2} /></button>

      <nav className="tabbar" aria-label="Tabs">
        <ul style={{ '--n': tabs.length, '--i': Math.max(0, active) } as CSSProperties} data-none={active < 0 ? '' : undefined}>
          {tabs.map((t) => (
            <li key={t.to}>
              <NavLink to={t.to} end={t.end}>
                <Icon name={t.icon} size={24} /><span>{t.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      {menuOpen ? (
        <Sheet title="Menü" onClose={() => setMenuOpen(false)}>
          <ul className="list menu-list">
            {menu.map((m) => (
              <li key={m.to}>
                <button className="li" onClick={() => { setMenuOpen(false); nav(m.to); }}>
                  <Icon name={m.icon} className="silver" /><span className="li-main li-title">{m.label}</span><Icon name="chevR" size={18} className="muted" />
                </button>
              </li>
            ))}
          </ul>
          <div className="menu-foot">
            <span className="menu-brand" aria-hidden="true"><img src={markUrl} alt="" width={41} height={26} /><span className="wordmark">HORMONE<b>X</b></span></span>
            <p className="xs muted">HormoneX ist ein Logbuch und ersetzt keine ärztliche Beratung.</p>
          </div>
        </Sheet>
      ) : null}

      {addOpen ? <QuickAdd settings={settings} onClose={() => setAddOpen(false)} /> : null}
      {device ? <Suspense fallback={null}><DeviceSheet start={device} onClose={() => setDevice(null)} /></Suspense> : null}
    </MenuCtx.Provider>
  );
}
