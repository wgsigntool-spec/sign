// Users (admins only): invite by email, send a new password link, change role, disable or enable.
import { api } from './api.js?v=e24cfb50';
import { h, clear, spinner, avatar, toast, copyText } from './util.js?v=e24cfb50';
import { icon } from './icons.js?v=e24cfb50';
import { modal, confirmModal } from './modal.js?v=e24cfb50';
import { APP_URL } from './config.js?v=e24cfb50';
import { onError, me } from './admin-common.js?v=e24cfb50';
import { fmtDateTime } from './format.js?v=e24cfb50';

const STATUS = { active: ['פעיל/ה', 'ok'], invited: ['הוזמן/ה, טרם נכנס/ה', 'warn'], disabled: ['מושבת/ת', 'mute'] };
const isEmail = (s) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);

export async function renderUsers(main) {
  clear(main).append(spinner());
  let users = [];
  const load = async () => { users = (await api('admin.users')).users; };
  try { await load(); } catch (e) { clear(main); return onError(e); }
  const list = h('div', { class: 'c-list' });
  const act = async (fn, msg) => { try { await fn(); await load(); draw(); if (msg) toast(msg, 'ok'); } catch (e) { onError(e); } };

  // Shows the link when the email could not go out, so the admin can send it another way.
  const showLink = (title, r) => modal({
    title,
    body: [h('p', { text: r.emailError ? 'המייל לא נשלח. אפשר להעתיק את הקישור ולשלוח אותו בדרך אחרת:' : 'נשלח מייל עם קישור. אם הוא לא מגיע, אפשר להעתיק את הקישור ולשלוח אותו בדרך אחרת:' }),
      h('p', { class: 'ltr small', style: { wordBreak: 'break-all' }, text: r.link })],
    actions: [{ label: 'העתקת הקישור', result: 'copy' }, { label: 'סגירה', kind: 'secondary', result: null }],
  }).then((x) => { if (x === 'copy') copyText(r.link).then(() => toast('הקישור הועתק', 'ok')); });

  function draw() {
    clear(list);
    users.slice().sort((a, b) => (a.status === 'disabled') - (b.status === 'disabled') || (a.name || a.email).localeCompare(b.name || b.email, 'he')).forEach((u) => {
      const [label, kind] = STATUS[u.status] || [u.status, ''];
      const self = u.id === me.user.id;
      const role = h('select', { class: 'input filter-select', 'aria-label': `תפקיד של ${u.name || u.email}`, disabled: self ? true : null },
        h('option', { value: 'user', text: 'משתמש/ת' }), h('option', { value: 'admin', text: 'מנהל/ת מערכת' }));
      role.value = u.role;
      role.addEventListener('change', () => act(() => api('admin.updateUser', { id: u.id, role: role.value }), 'התפקיד עודכן'));
      list.append(h('div', { class: 'c-row' + (u.status === 'disabled' ? ' off' : '') },
        avatar(u.name || u.email, u.role === 'admin' ? '#0b2b45' : '#0f62ae', { small: true }),
        h('div', { class: 'c-main' },
          h('div', { class: 'row', style: { gap: '.5rem' } }, h('strong', { text: (u.name || u.email) + (self ? ' (את/ה)' : '') }), h('span', { class: 'pill ' + kind, text: label })),
          h('span', { class: 'meta' }, h('span', { class: 'ltr', text: u.email }),
            u.lastLoginAt ? h('span', { text: 'כניסה אחרונה ' + fmtDateTime(u.lastLoginAt) }) : null)),
        h('div', { class: 'acts' },
          role,
          u.status !== 'disabled' ? h('button', { class: 'btn ghost sm', type: 'button', 'aria-label': `קישור סיסמה ל${u.name || u.email}`, onclick: () => act(async () => {
            const r = await api('admin.resendInvite', { id: u.id, appUrl: APP_URL });
            showLink(u.status === 'invited' ? 'ההזמנה נשלחה שוב' : 'נשלח קישור לסיסמה חדשה', r);
          }) }, icon('mail'), h('span', { text: u.status === 'invited' ? 'הזמנה שוב' : 'קישור לסיסמה חדשה' })) : null,
          self ? null : h('button', { class: 'btn ghost sm' + (u.status === 'disabled' ? '' : ' danger-text'), type: 'button', onclick: async () => {
            const off = u.status !== 'disabled';
            if (off && !(await confirmModal('השבתת משתמש', `${u.name || u.email} לא יוכל/תוכל להיכנס, ויוצא/תצא מיד מכל המכשירים. המסמכים שלו/ה נשארים, והמנהלים רואים אותם.`, 'השבתה', 'danger'))) return;
            act(() => api('admin.updateUser', { id: u.id, disabled: off }), off ? 'המשתמש הושבת' : 'המשתמש הופעל');
          } }, icon(u.status === 'disabled' ? 'check' : 'ban'), h('span', { text: u.status === 'disabled' ? 'הפעלה' : 'השבתה' })))));
    });
  }

  async function invite() {
    const email = h('input', { type: 'email', class: 'ltr', maxlength: 200, autocomplete: 'off', placeholder: 'name@company.com' });
    const name = h('input', { type: 'text', maxlength: 80 });
    const role = h('select', { class: 'input' }, h('option', { value: 'user', text: 'משתמש/ת: רואה רק את המסמכים שלו/ה ומה ששותף איתו/ה' }), h('option', { value: 'admin', text: 'מנהל/ת מערכת: רואה הכל ומנהל/ת משתמשים' }));
    const err = h('p', { class: 'small', style: { color: 'var(--bad)' }, 'aria-live': 'polite' });
    const ok = await modal({
      title: 'הזמנת משתמש',
      body: [h('label', { class: 'field' }, h('span', { text: 'מייל' }), email), h('label', { class: 'field' }, h('span', { text: 'שם' }), name),
        h('label', { class: 'field' }, h('span', { text: 'הרשאה' }), role),
        h('p', { class: 'small muted', text: 'המשתמש/ת יקבל/תקבל מייל עם קישור לבחירת סיסמה. הקישור בתוקף ל-7 ימים.' }), err],
      actions: [{ label: 'שליחת הזמנה', submit: true, value: () => {
        const v = email.value.trim().toLowerCase();
        if (!isEmail(v)) { err.textContent = 'כתובת המייל לא תקינה'; return undefined; }
        if (users.some((u) => u.email === v)) { err.textContent = 'כבר יש משתמש עם המייל הזה'; return undefined; }
        return true;
      } }, { label: 'ביטול', kind: 'secondary', result: false }],
    });
    if (!ok) return;
    act(async () => {
      const r = await api('admin.inviteUser', { email: email.value.trim(), name: name.value.trim(), role: role.value, appUrl: APP_URL });
      showLink('ההזמנה נשלחה', r);
    });
  }

  clear(main).append(
    h('div', { class: 'page-head' }, h('div', { class: 'stack-sm' }, h('h1', { text: 'משתמשים' }),
      h('p', { class: 'small muted', text: 'כל משתמש/ת נכנס/ת עם המייל והסיסמה שלו/ה, ורואה רק את המסמכים שיצר/ה ואת מה ששיתפו איתו/ה. מנהלי מערכת רואים הכל.' })),
    h('button', { class: 'btn', type: 'button', onclick: invite }, icon('plus'), 'הזמנת משתמש')),
    h('section', { class: 'panel' }, list));
  draw();
}
