import { useEffect } from 'react';
import { useStore } from '../data/store';

/**
 * Setzt data-theme am <html>-Element. Bei „System“ folgt die App automatisch
 * der Einstellung des iPhones/Laptops (auch wenn sie sich ändert).
 */
export function useApplyTheme() {
  const pref = useStore((s) => s.theme);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = pref === 'dark' || (pref === 'system' && mq.matches);
      const root = document.documentElement;
      root.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0A0E17' : '#F3F5F9');
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [pref]);
}
