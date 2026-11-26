import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { start } from './ui/router';
import { home } from './screens/home';

registerSW({ immediate: true });

// Kein Kontextmenü / Doppeltipp-Zoom beim Schreiben
document.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

start(home);

if (import.meta.env.DEV) void import('./glyphs/glyphs').then((m) => { (window as unknown as { __glyphs: unknown }).__glyphs = m.GLYPH_MAP; }); // für automatische Tests
