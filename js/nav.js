// Remembers the previous screen so "back" links go where the user came from.
const LABELS = { '': 'Start', stroik: 'Stroik', melodie: 'Melodie', melodia: 'Melodia', poradnik: 'Poradnik', ustawienia: 'Ustawienia', echo: 'Powtórz za mną', zagraj: 'Zagraj na ekranie' };
let prev = null, cur = null;

export function trackRoute(hash) {
  if (hash === cur) return;
  prev = cur;
  cur = hash;
}

// { href, label } of the previous screen, or the fallback
export function prevRoute(fallback) {
  const h = prev && prev !== cur ? prev : fallback;
  const name = (h || '').replace(/^#\/?/, '').split('/')[0];
  return { href: h || '#/', label: LABELS[name] || 'Wróć' };
}
