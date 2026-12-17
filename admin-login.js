// Sign-in with email and password, first-time setup with the setup code, "forgot password",
// and the page an invite or reset link opens (#/invite/<token>) to choose a password.
import { api, session } from './api.js?v=e24cfb50';
import { h, clear, spinner } from './util.js?v=e24cfb50';
import { errorText } from './format.js?v=e24cfb50';
import { icon } from './icons.js?v=e24cfb50';

const EMAIL_KEY = 'esign.email';
const lastEmail = () => { try { return localStorage.getItem(EMAIL_KEY) || ''; } catch { return ''; } };
const rememberEmail = (v) => { try { localStorage.setItem(EMAIL_KEY, v); } catch {} };
const msg = (x) => (x.code === 'MISMATCH' ? 'שתי הסיסמאות לא זהות.' : x.code === 'LINK' ? 'הקישור כבר שומש או שפג תוקפו. בקשו קישור חדש ממנהל המערכת, או השתמשו ב"שכחתי סיסמה".' : x.code === 'BAD_REQUEST' ? 'בדקו את הפרטים: מייל תקין, וסיסמה באורך 8 תווים לפחות.' : errorText(x.code));

function authForm(root, { title, intro, fields, button, submit, footer }) {
  const err = h('p', { class: 'error-text', role: 'alert' });
  const btn = h('button', { class: 'btn wide', type: 'submit', text: button });
  const form = h('form', { class: 'panel stack', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    btn.disabled = true;
    try { await submit(); } catch (x) { err.textContent = msg(x); btn.disabled = false; }
  } },
  h('div', { class: 'mark' }, icon('drop')),
  h('h1', { text: title }),
  intro ? h('p', { class: 'muted', text: intro }) : null,
  ...fields, err, btn, footer || null);
  clear(root).append(h('div', { class: 'auth' }, form));
  const first = form.querySelector('input');
  if (first) first.focus();
  return form;
}

const field = (label, input, hint) => h('label', { class: 'field' }, h('span', { text: label }), input, hint ? h('span', { class: 'hint', text: hint }) : null);
const emailInput = (value = '') => { const i = h('input', { type: 'email', autocomplete: 'username', required: true, class: 'ltr', maxlength: 200 }); i.value = value; return i; };
const passInput = (auto) => h('input', { type: 'password', autocomplete: auto, required: true, minlength: auto === 'new-password' ? 8 : null });

export async function renderLogin(root, done) {
  clear(root).append(h('div', { class: 'auth' }, spinner()));
  let st;
  try { st = await api('admin.status'); } catch (e) {
    clear(root).append(h('div', { class: 'auth' }, h('div', { class: 'panel stack' }, h('h1', { text: 'אין חיבור למערכת' }), h('p', { class: 'muted', text: errorText(e.code) }),
      h('button', { class: 'btn', text: 'ניסיון נוסף', onclick: () => renderLogin(root, done) }))));
    return;
  }
  if (!st.configured) return renderClaim(root, done);
  const email = emailInput(lastEmail());
  const pw = passInput('current-password');
  authForm(root, {
    title: 'כניסה למערכת החתימות',
    fields: [field('מייל', email), field('סיסמה', pw)],
    button: 'כניסה',
    submit: async () => {
      const r = await api('admin.login', { email: email.value.trim(), password: pw.value });
      rememberEmail(email.value.trim());
      session.set(r.session);
      done();
    },
    footer: h('div', { class: 'row', style: { justifyContent: 'space-between' } },
      h('button', { class: 'linkbtn', type: 'button', text: 'שכחתי סיסמה', onclick: () => renderForgot(root, done, email.value.trim()) }),
      h('button', { class: 'linkbtn', type: 'button', text: 'יש לי קוד הקמה', onclick: () => renderClaim(root, done) })),
  });
}

function renderClaim(root, done) {
  const code = h('input', { type: 'text', autocomplete: 'off', required: true, class: 'ltr', maxlength: 12 });
  const email = emailInput(lastEmail());
  const name = h('input', { type: 'text', maxlength: 80, autocomplete: 'name' });
  const p1 = passInput('new-password');
  const p2 = passInput('new-password');
  authForm(root, {
    title: 'הגדרת מנהל המערכת',
    intro: 'עם קוד ההקמה מגדירים את המייל והסיסמה של מנהל המערכת. אחר כך המנהל מזמין משתמשים נוספים.',
    fields: [
      field('קוד הקמה', code, 'הקוד מופיע ביומן ההרצה של הפונקציה setup או resetPassword ב-Apps Script.'),
      field('המייל שלך', email, 'איתו נכנסים למערכת, ואליו יגיעו ההתראות על המסמכים שלך.'),
      field('השם שלך (לא חובה)', name),
      field('סיסמה חדשה למסך הניהול', p1, 'לפחות 8 תווים.'),
      field('הסיסמה שוב', p2)],
    button: 'הגדרת סיסמה וכניסה',
    submit: async () => {
      if (p1.value !== p2.value) throw { code: 'MISMATCH' };
      const r = await api('admin.claim', { code: code.value.trim(), email: email.value.trim(), name: name.value.trim(), password: p1.value });
      rememberEmail(email.value.trim());
      session.set(r.session);
      done();
    },
    footer: h('button', { class: 'linkbtn', type: 'button', text: 'חזרה לכניסה', onclick: () => renderLogin(root, done) }),
  });
}

function renderForgot(root, done, value) {
  const email = emailInput(value);
  const form = authForm(root, {
    title: 'שכחתי סיסמה',
    intro: 'נשלח קישור לבחירת סיסמה חדשה למייל שאיתו נכנסים למערכת.',
    fields: [field('מייל', email)],
    button: 'שליחת קישור',
    submit: async () => {
      await api('user.requestReset', { email: email.value.trim(), appUrl: new URL('.', location.href).href });
      clear(form).append(h('div', { class: 'mark' }, icon('mail')), h('h1', { text: 'בדקו את תיבת המייל' }),
        h('p', { class: 'muted', text: 'אם הכתובת רשומה במערכת, נשלח אליה עכשיו קישור לבחירת סיסמה חדשה. הקישור בתוקף ל-24 שעות.' }),
        h('button', { class: 'btn secondary wide', type: 'button', text: 'חזרה לכניסה', onclick: () => renderLogin(root, done) }));
    },
    footer: h('button', { class: 'linkbtn', type: 'button', text: 'חזרה לכניסה', onclick: () => renderLogin(root, done) }),
  });
}

export function renderInvite(root, token, done) {
  const p1 = passInput('new-password');
  const p2 = passInput('new-password');
  authForm(root, {
    title: 'בחירת סיסמה',
    intro: 'בוחרים סיסמה לכניסה למערכת החתימות. מעכשיו נכנסים עם המייל שאליו קיבלת את הקישור והסיסמה הזו.',
    fields: [field('סיסמה', p1, 'לפחות 8 תווים.'), field('הסיסמה שוב', p2)],
    button: 'שמירה וכניסה',
    submit: async () => {
      if (p1.value !== p2.value) throw { code: 'MISMATCH' };
      try {
        const r = await api('user.accept', { token, password: p1.value });
        if (r.user && r.user.email) rememberEmail(r.user.email);
        session.set(r.session);
        done();
      } catch (x) {
        if (x.code === 'UNAUTHORIZED') throw { code: 'LINK' };
        throw x;
      }
    },
    footer: h('button', { class: 'linkbtn', type: 'button', text: 'כבר יש לי סיסמה', onclick: () => { location.hash = '#/login'; } }),
  });
}
