import { createContext, useContext } from 'react';
export const MenuCtx = createContext<{ open: () => void }>({ open: () => {} });
export const useMenu = () => useContext(MenuCtx);
