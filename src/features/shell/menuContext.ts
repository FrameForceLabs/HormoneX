import { createContext, useContext } from 'react';

/** Wohin das Blatt „Anderes Gerät“ springt: Übersicht, Sichern oder Laden */
export type DeviceStep = 'home' | 'save' | 'load';
/** openDevice ist null außerhalb der App-Hülle (z. B. Hilfe vor dem Einrichten): dann kein Knopf */
export const MenuCtx = createContext<{ open: () => void; openDevice: ((step?: DeviceStep) => void) | null }>({ open: () => {}, openDevice: null });
export const useMenu = () => useContext(MenuCtx);
