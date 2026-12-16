import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Core styles load first so surface styles can refine them.
import './core/styles.css';
import { App } from './App';
import { LangProvider } from './core/lang';

// Inside the iPhone/Android app (Capacitor) the merchant app is the start screen.
if ((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() && !location.hash.startsWith('#/m')) location.replace('#/m');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LangProvider>
      <App />
    </LangProvider>
  </StrictMode>,
);
