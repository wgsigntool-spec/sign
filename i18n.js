// Interface language. Hebrew is the source language: every UI string is written in Hebrew
// and t() looks it up in the English or Spanish (Chile) dictionary, falling back to Hebrew.
import { STRINGS } from './i18n-strings.js?v=bf5b4f53';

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

// A small select for switching the interface language.
export function langSelect(onPick) {
  const sel = document.createElement('select');
  sel.className = 'lang-select';
  sel.setAttribute('aria-label', 'Language / שפה / Idioma');
  for (const l of LANGS) {
    const o = document.createElement('option');
    o.value = l.code; o.textContent = l.name; o.selected = l.code === lang;
    sel.append(o);
  }
  sel.addEventListener('change', () => (onPick ? onPick(sel.value) : setLang(sel.value)));
  return sel;
}

if (typeof document !== 'undefined') applyDir();
