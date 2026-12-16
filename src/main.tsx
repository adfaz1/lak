import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Core styles load first so surface styles can refine them.
import './core/styles.css';
import { App } from './App';
import { LangProvider } from './core/lang';

// Inside the iPhone/Android app (Capacitor) the merchant app is the start screen.
if ((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) {
  if (!location.hash.startsWith('#/m')) location.replace('#/m');
  // Draw behind the status and navigation bars (Android 15+ edge-to-edge, iPhone notch); screens pad with the safe area.
  // Must be in place before DOMContentLoaded: that is when the Android shell reads it.
  document.querySelector('meta[name=viewport]')?.setAttribute('content', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LangProvider>
      <App />
    </LangProvider>
  </StrictMode>,
);
