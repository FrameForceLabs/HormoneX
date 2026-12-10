/**
 * Apps, die über Apple Health mit HormoneX zusammenarbeiten.
 * Websites können fremde Apps nur über Links öffnen. Für YAZIO, Lyfta und StepsApp gibt es keine
 * dokumentierten Direktlinks; der App-Store-Link öffnet auf dem iPhone die App-Seite mit „Öffnen“.
 * Apple Health selbst lässt sich über x-apple-health:// direkt öffnen.
 */
export type AppId = 'yazio' | 'lyfta' | 'stepsapp' | 'health';
export interface ExtApp { id: AppId; name: string; area: string; appStoreId: string; role: string }

export const APPS: Record<AppId, ExtApp> = {
  yazio: { id: 'yazio', name: 'YAZIO', area: 'Ernährung', appStoreId: '946099227', role: 'trägt Nahrungsenergie, Eiweiß, Kohlenhydrate und Fett in Apple Health ein, wenn die Verbindung in YAZIO eingeschaltet ist' },
  lyfta: { id: 'lyfta', name: 'Lyfta', area: 'Training', appStoreId: '6443740936', role: 'speichert abgeschlossene Workouts in Apple Health' },
  stepsapp: { id: 'stepsapp', name: 'StepsApp', area: 'Schritte', appStoreId: '1037595083', role: 'gleicht Schritte mit Apple Health ab' },
  health: { id: 'health', name: 'Apple Health', area: 'Gesundheit', appStoreId: '1242545199', role: 'sammelt die Daten aller Apps an einem Ort' }
};

export const HEALTH_APP_URL = 'x-apple-health://';

export function appStoreUrl(app: ExtApp): string {
  return `https://apps.apple.com/de/app/id${app.appStoreId}`;
}

/** iPhone, iPad oder iPod (iPadOS meldet sich als Mac mit Touch) */
export function isAppleMobile(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> & { platform?: string } = navigator): boolean {
  if (/iPhone|iPad|iPod/.test(nav.userAgent)) return true;
  return /Macintosh/.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1;
}
