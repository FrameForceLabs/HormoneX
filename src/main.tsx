import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import './styles/app.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

const splash = document.getElementById('splash');
if (splash) {
  window.setTimeout(() => { splash.style.opacity = '0'; window.setTimeout(() => splash.remove(), 300); }, 250);
}
