// "Add to home screen": keeps the browser's install prompt for a button, and knows when to show
// the manual hint for iPhone Safari (which has no prompt).
let deferred = null;
const listeners = new Set();

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferred = e;
  listeners.forEach(fn => fn());
});
window.addEventListener('appinstalled', () => { deferred = null; listeners.forEach(fn => fn()); });

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export const install = {
  available: () => !!deferred && !standalone(),
  iosHint: () => !standalone() && /iPhone|iPad|iPod/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent),
  standalone,
  onChange: fn => listeners.add(fn),
  async prompt() {
    if (!deferred) return false;
    const e = deferred;
    deferred = null;
    try { e.prompt(); const r = await e.userChoice; return r && r.outcome === 'accepted'; } catch (err) { return false; }
  }
};
