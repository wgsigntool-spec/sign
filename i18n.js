// Interface language. Hebrew is the source language: every UI string is written in Hebrew
// and t() looks it up in the English or Spanish (Chile) dictionary, falling back to Hebrew.
import { STRINGS } from './i18n-strings.js?v=b890d5f6';

export const LANGS = [
  { code: 'he', name: 'עברית', dir: 'rtl', locale: 'he-IL' },
  { code: 'en', name: 'English', dir: 'ltr', locale: 'en-GB' },
  { code: 'es', name: 'Español', dir: 'ltr', locale: 'es-CL' },
];
const DICTS = { en: {}, es: {} };
for (const [he, en, es] of STRINGS) { DICTS.en[he] = en; DICTS.es[he] = es; }
const KEY = 'esign.lang';

export const isLang = (c) => LANGS.some((l) => l.code === c);

function initial() {
  try {
    if (typeof location === 'undefined') return 'he';
    const q = new URLSearchParams(location.search).get('l');
    if (q && isLang(q)) return q;
    const saved = localStorage.getItem(KEY);
    if (saved && isLang(saved)) return saved;
  } catch {}
  return 'he';
}

export let lang = initial();
export const langInfo = (c = lang) => LANGS.find((l) => l.code === c) || LANGS[0];

export function t(he, ...args) {
  const d = DICTS[lang];
  let s = (d && d[he]) || he;
  if (args.length) s = s.replace(/\{(\d+)\}/g, (m, i) => (args[i] == null ? '' : String(args[i])));
  return s;
}

// Text in a given language rather than the interface language: for messages that go to a signer.
export function tIn(code, he, ...args) {
  const d = DICTS[code];
  let s = (d && d[he]) || he;
  if (args.length) s = s.replace(/\{(\d+)\}/g, (m, i) => (args[i] == null ? '' : String(args[i])));
  return s;
}

export function applyDir() {
  const info = langInfo();
  document.documentElement.lang = info.code;
  document.documentElement.dir = info.dir;
}

// Saves the choice on this device and reloads, so every screen is drawn again in the new language.
export function setLang(code, opts = {}) {
  const reload = opts.reload !== false;
  if (!isLang(code)) return;
  try { localStorage.setItem(KEY, code); } catch {}
  try {
    const u = new URL(location.href);
    if (u.searchParams.has('l')) { u.searchParams.set('l', code); history.replaceState(null, '', u.href); }
  } catch {}
  if (code === lang) return;
  if (opts.pending) { lang = code; markPending(); } else lang = code;
  if (reload) location.reload(); else applyDir();
}

// A language picked before signing in (on the sign-in screen) is remembered once, so it can be saved to the user.
const PENDING = 'esign.lang.pending';
export function markPending() { try { sessionStorage.setItem(PENDING, lang); } catch {} }
export function pendingLang() {
  try { const v = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING); return isLang(v) ? v : null; } catch { return null; }
}

// A select for the language a person gets their emails and signing page in. Changing it updates person.lang.
export function personLangSelect(person, label) {
  const sel = document.createElement('select');
  sel.className = 'input lang-pick';
  sel.setAttribute('aria-label', label);
  for (const l of LANGS) {
    const o = document.createElement('option');
    o.value = l.code; o.textContent = l.name; o.selected = l.code === (person.lang || 'he');
    sel.append(o);
  }
  sel.addEventListener('change', () => { person.lang = sel.value; });
  return sel;
}

// The language switch, as language-selector guidance recommends: a globe as the visual cue, the ISO 639-1 codes
// (HE · EN · ES) as short buttons, no flags, and each language's own name on hover and for screen readers.
const SHORT = { he: 'HE', en: 'EN', es: 'ES' };
export function langSelect(onPick) {
  const box = document.createElement('div');
  box.className = 'lang-switch';
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'שפה · Language · Idioma');
  box.title = 'שפה · Language · Idioma';
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.8'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z', 'M3 12h18', 'M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z']) {
    const path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); svg.append(path);
  }
  box.append(svg);
  for (const l of LANGS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = SHORT[l.code];
    b.title = l.name;
    b.lang = l.code;
    b.dataset.lang = l.code;
    b.setAttribute('aria-label', l.name);
    b.setAttribute('aria-pressed', String(l.code === lang));
    b.addEventListener('click', () => { if (l.code !== lang) (onPick ? onPick(l.code) : setLang(l.code)); });
    box.append(b);
  }
  return box;
}

if (typeof document !== 'undefined') applyDir();
