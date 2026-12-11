import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/app.css';
import './styles/screens.css';
import './styles/calm.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

const splash = document.getElementById('splash');
if (splash) {
  window.setTimeout(() => { splash.style.opacity = '0'; window.setTimeout(() => splash.remove(), 300); }, 250);
}
