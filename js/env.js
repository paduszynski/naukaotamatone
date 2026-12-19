// App version (bump with every change, together with sw.js CACHE) and theme switching.
import { state } from './store.js';

export const VERSION = '1.1.0';

// Dark (warm evening) is the default look; light is an option. The instrument colour is drawn
// from --oto variables picked by data-oto.
export function applyTheme() {
  const root = document.documentElement;
  const light = state.prefs.theme === 'light';
  root.dataset.theme = light ? 'light' : 'dark';
  root.dataset.oto = state.prefs.color || 'pink';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = light ? '#f6f1e9' : '#0d1020';
}
