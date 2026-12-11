import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../ui/Icon';
import { useMenu } from './menuContext';
import { useSettings } from '../../lib/hooks';
import { hasUnsaved, useLastChange } from '../../lib/changes';

/**
 * Seitenrahmen: Kopfzeile und Inhalt.
 * Die Kopfzeile zeigt links Zurück, einen kurzen Untertitel (caption, z. B. das Datum) oder den kleinen Titel,
 * rechts die Knöpfe „Anderes Gerät“ und Menü. Der kleine Titel erscheint erst, wenn der große Titel aus dem Bild gescrollt ist.
 */
export function Page({ title, back, children, wide, actions, caption }: { title?: string; back?: string | true; children: ReactNode; wide?: boolean; actions?: ReactNode; caption?: ReactNode }) {
  const nav = useNavigate();
  const { open, openDevice } = useMenu();
  const [scrolled, setScrolled] = useState(false);
  const [past, setPast] = useState(false);
  useEffect(() => {
    const on = () => { setScrolled(window.scrollY > 4); setPast(window.scrollY > 44); };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => { document.title = title ? `${title} · HormoneX` : 'HormoneX'; }, [title]);

  return (
    <>
      <header className={'header' + (scrolled ? ' scrolled' : '') + (past ? ' past' : '')}>
        <div className="header-inner">
          {back ? (
            <button className="icon-btn" aria-label="Zurück" onClick={() => (back === true ? nav(-1) : nav(back))}><Icon name="chevL" /></button>
          ) : null}
          {caption ? (
            <div className="header-lead grow">
              <p className="header-caption ellipsis">{caption}</p>
              {title ? <div className="header-title ellipsis">{title}</div> : null}
            </div>
          ) : title ? <div className="header-title ellipsis grow">{title}</div> : <div className="grow" />}
          {actions}
          {openDevice ? <DeviceButton onOpen={() => openDevice('home')} /> : null}
          <button className="icon-btn menu-btn" aria-label="Menü öffnen" onClick={open}><Icon name="menu" /></button>
        </div>
      </header>
      <main className={'main' + (wide ? ' wide' : '')} id="main" tabIndex={-1}>{children}</main>
    </>
  );
}

/** Kleiner Knopf neben dem Menü. Der Punkt zeigt neue Einträge seit der letzten Sicherung für das andere Gerät. */
function DeviceButton({ onOpen }: { onOpen: () => void }) {
  const s = useSettings();
  const last = useLastChange();
  const dot = hasUnsaved(s.deviceSync, last);
  return (
    <button className="icon-btn dev-btn" aria-label={dot ? 'Anderes Gerät – Änderungen noch nicht gesichert' : 'Anderes Gerät'} onClick={onOpen}>
      <Icon name="devices" />
      {dot ? <span className="dev-dot" aria-hidden="true" /> : null}
    </button>
  );
}
