import { t, setLang, langSelect } from './i18n.js?v=fa046c71';
// Sign-in with email and password, first-time setup with the setup code, "forgot password",
// and the page an invite or reset link opens (#/invite/<token>) to choose a password.
import { api, session } from './api.js?v=fa046c71';
import { h, clear, spinner } from './util.js?v=fa046c71';
import { errorText } from './format.js?v=fa046c71';
import { icon } from './icons.js?v=fa046c71';

const EMAIL_KEY = 'esign.email';
const lastEmail = () => { try { return localStorage.getItem(EMAIL_KEY) || ''; } catch { return ''; } };
const rememberEmail = (v) => { try { localStorage.setItem(EMAIL_KEY, v); } catch {} };
const msg = (x) => (x.code === 'MISMATCH' ? t("שתי הסיסמאות לא זהות.") : x.code === 'LINK' ? t("הקישור כבר שומש או שפג תוקפו. בקשו קישור חדש ממנהל המערכת, או השתמשו ב\"שכחתי סיסמה\".") : x.code === 'BAD_REQUEST' ? t("בדקו את הפרטים: מייל תקין, וסיסמה באורך 8 תווים לפחות.") : errorText(x.code));

function authForm(root, { title, intro, fields, button, submit, footer }) {
  const err = h('p', { class: 'error-text', role: 'alert' });
  const btn = h('button', { class: 'btn wide', type: 'submit', text: button });
  const form = h('form', { class: 'panel stack', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    btn.disabled = true;
    try { await submit(); } catch (x) { err.textContent = msg(x); btn.disabled = false; }
  } },
  h('div', { class: 'auth-top' }, h('div', { class: 'brand' }, h('img', { class: 'logo', src: 'ide-logo.png', alt: 'IDE Technologies' }), h('span', { class: 'prod', text: t('חתימה דיגיטלית') })), langSelect((c) => setLang(c, { pending: true }))),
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
    clear(root).append(h('div', { class: 'auth' }, h('div', { class: 'panel stack' }, h('h1', { text: t("אין חיבור למערכת") }), h('p', { class: 'muted', text: errorText(e.code) }),
      h('button', { class: 'btn', text: t("ניסיון נוסף"), onclick: () => renderLogin(root, done) }))));
    return;
  }
  if (!st.configured) return renderClaim(root, done);
  const email = emailInput(lastEmail());
  const pw = passInput('current-password');
  authForm(root, {
    title: t("כניסה למערכת החתימות"),
    fields: [field(t("מייל"), email), field(t("סיסמה"), pw)],
    button: t("כניסה"),
    submit: async () => {
      const r = await api('admin.login', { email: email.value.trim(), password: pw.value });
      rememberEmail(email.value.trim());
      session.set(r.session);
      done();
    },
    footer: h('div', { class: 'row', style: { justifyContent: 'space-between' } },
      h('button', { class: 'linkbtn', type: 'button', text: t("שכחתי סיסמה"), onclick: () => renderForgot(root, done, email.value.trim()) }),
      h('button', { class: 'linkbtn', type: 'button', text: t("יש לי קוד הקמה"), onclick: () => renderClaim(root, done) })),
  });
}

function renderClaim(root, done) {
  const code = h('input', { type: 'text', autocomplete: 'off', required: true, class: 'ltr', maxlength: 12 });
  const email = emailInput(lastEmail());
  const name = h('input', { type: 'text', maxlength: 80, autocomplete: 'name' });
  const p1 = passInput('new-password');
  const p2 = passInput('new-password');
  authForm(root, {
    title: t("הגדרת מנהל המערכת"),
    intro: t("עם קוד ההקמה מגדירים את המייל והסיסמה של מנהל המערכת. אחר כך המנהל מזמין משתמשים נוספים."),
    fields: [
      field(t("קוד הקמה"), code, t("הקוד מופיע ביומן ההרצה של הפונקציה setup או resetPassword ב-Apps Script.")),
      field(t("המייל שלך"), email, t("איתו נכנסים למערכת, ואליו יגיעו ההתראות על המסמכים שלך.")),
      field(t("השם שלך (לא חובה)"), name),
      field(t("סיסמה חדשה למסך הניהול"), p1, t("לפחות 8 תווים.")),
      field(t("הסיסמה שוב"), p2)],
    button: t("הגדרת סיסמה וכניסה"),
    submit: async () => {
      if (p1.value !== p2.value) throw { code: 'MISMATCH' };
      const r = await api('admin.claim', { code: code.value.trim(), email: email.value.trim(), name: name.value.trim(), password: p1.value });
      rememberEmail(email.value.trim());
      session.set(r.session);
      done();
    },
    footer: h('button', { class: 'linkbtn', type: 'button', text: t("חזרה לכניסה"), onclick: () => renderLogin(root, done) }),
  });
}

function renderForgot(root, done, value) {
  const email = emailInput(value);
  const form = authForm(root, {
    title: t("שכחתי סיסמה"),
    intro: t("נשלח קישור לבחירת סיסמה חדשה למייל שאיתו נכנסים למערכת."),
    fields: [field(t("מייל"), email)],
    button: t("שליחת קישור"),
    submit: async () => {
      await api('user.requestReset', { email: email.value.trim(), appUrl: new URL('.', location.href).href });
      clear(form).append(h('div', { class: 'mark' }, icon('mail')), h('h1', { text: t("בדקו את תיבת המייל") }),
        h('p', { class: 'muted', text: t("אם הכתובת רשומה במערכת, נשלח אליה עכשיו קישור לבחירת סיסמה חדשה. הקישור בתוקף ל-24 שעות.") }),
        h('button', { class: 'btn secondary wide', type: 'button', text: t("חזרה לכניסה"), onclick: () => renderLogin(root, done) }));
    },
    footer: h('button', { class: 'linkbtn', type: 'button', text: t("חזרה לכניסה"), onclick: () => renderLogin(root, done) }),
  });
}

export function renderInvite(root, token, done) {
  const p1 = passInput('new-password');
  const p2 = passInput('new-password');
  authForm(root, {
    title: t("בחירת סיסמה"),
    intro: t("בוחרים סיסמה לכניסה למערכת החתימות. מעכשיו נכנסים עם המייל שאליו קיבלת את הקישור והסיסמה הזו."),
    fields: [field(t("סיסמה"), p1, t("לפחות 8 תווים.")), field(t("הסיסמה שוב"), p2)],
    button: t("שמירה וכניסה"),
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
    footer: h('button', { class: 'linkbtn', type: 'button', text: t("כבר יש לי סיסמה"), onclick: () => { location.hash = '#/login'; } }),
  });
}
