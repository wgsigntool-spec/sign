// First-time claim (setup code + new password) or normal sign-in.
import { api, session } from './api.js?v=db1bbd0a';
import { h, clear, spinner } from './util.js?v=db1bbd0a';
import { errorText } from './format.js?v=db1bbd0a';
import { icon } from './icons.js?v=db1bbd0a';

export async function renderLogin(root, done) {
  clear(root).append(h('div', { class: 'auth' }, spinner()));
  let st;
  try { st = await api('admin.status'); } catch (e) {
    clear(root).append(h('div', { class: 'auth' }, h('div', { class: 'panel stack' }, h('h1', { text: 'אין חיבור למערכת' }), h('p', { class: 'muted', text: errorText(e.code) }),
      h('button', { class: 'btn', text: 'ניסיון נוסף', onclick: () => renderLogin(root, done) }))));
    return;
  }
  const err = h('p', { class: 'error-text', role: 'alert' });
  const btn = h('button', { class: 'btn wide', type: 'submit' });
  const fields = [];
  let submit;
  if (!st.configured) {
    const code = h('input', { type: 'text', autocomplete: 'off', required: true, class: 'ltr', maxlength: 12 });
    const p1 = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 8 });
    const p2 = h('input', { type: 'password', autocomplete: 'new-password', required: true, minlength: 8 });
    fields.push(
      h('label', { class: 'field' }, h('span', { text: 'קוד הקמה' }), code, h('span', { class: 'hint', text: 'הקוד מופיע ביומן ההרצה של הפונקציה setup ב-Apps Script.' })),
      h('label', { class: 'field' }, h('span', { text: 'סיסמה חדשה למסך הניהול' }), p1, h('span', { class: 'hint', text: 'לפחות 8 תווים.' })),
      h('label', { class: 'field' }, h('span', { text: 'הסיסמה שוב' }), p2));
    btn.textContent = 'הגדרת סיסמה וכניסה';
    submit = async () => {
      if (p1.value !== p2.value) throw { code: 'MISMATCH' };
      return api('admin.claim', { code: code.value.trim(), password: p1.value });
    };
  } else {
    const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true });
    fields.push(h('label', { class: 'field' }, h('span', { text: 'סיסמה' }), pw));
    btn.textContent = 'כניסה';
    submit = () => api('admin.login', { password: pw.value });
  }
  const form = h('form', { class: 'panel stack', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    btn.disabled = true;
    try {
      const r = await submit();
      session.set(r.session);
      done();
    } catch (x) {
      err.textContent = x.code === 'MISMATCH' ? 'שתי הסיסמאות לא זהות.' : x.code === 'BAD_REQUEST' ? 'הסיסמה צריכה להיות באורך 8 תווים לפחות.' : errorText(x.code);
      btn.disabled = false;
    }
  } },
  h('div', { class: 'mark' }, icon('drop')),
  h('h1', { text: st.configured ? 'כניסה למערכת החתימות' : 'הגדרה ראשונה' }),
  st.configured ? null : h('p', { class: 'muted', text: 'בוחרים סיסמה למסך הניהול. רק מי שיודע אותה יוכל לשלוח מסמכים ולראות אותם.' }),
  ...fields, err, btn);
  clear(root).append(h('div', { class: 'auth' }, form));
  const first = form.querySelector('input');
  if (first) first.focus();
}
