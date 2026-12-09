import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon } from '../../ui/Icon';
import markUrl from '../../assets/mark.png';
import { useMenu } from './menuContext';

/** Seitenrahmen: Kopfzeile (Marke oder Zurück + Titel) und Inhalt */
export function Page({ title, back, children, wide, actions, brand }: { title?: string; back?: string | true; children: ReactNode; wide?: boolean; actions?: ReactNode; brand?: boolean }) {
  const nav = useNavigate();
  const { open } = useMenu();
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 4);
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => { document.title = title ? `${title} · HormoneX` : 'HormoneX'; }, [title]);

  return (
    <>
      <header className={'header' + (scrolled ? ' scrolled' : '')}>
        <div className="header-inner">
          {back ? (
            <button className="icon-btn" aria-label="Zurück" onClick={() => (back === true ? nav(-1) : nav(back))}><Icon name="chevL" /></button>
          ) : null}
          {brand ? (
            <Link to="/" className="brand" aria-label="HormoneX – Heute">
              <img src={markUrl} alt="" width={41} height={26} />
              <span className="wordmark">HORMONE<b>X</b></span>
            </Link>
          ) : null}
          {!brand && title ? <div className="header-title ellipsis grow">{title}</div> : <div className="grow" />}
          {actions}
          <button className="icon-btn menu-btn" aria-label="Menü öffnen" onClick={open}><Icon name="menu" /></button>
        </div>
      </header>
      <main className={'main' + (wide ? ' wide' : '')} id="main" tabIndex={-1}>{children}</main>
    </>
  );
}
