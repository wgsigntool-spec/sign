import { t, lang as uiLang, personLangSelect } from './i18n.js?v=b890d5f6';
// Users (admins only): invite by email, send a new password link, change role, disable or enable.
import { api } from './api.js?v=b890d5f6';
import { h, clear, spinner, avatar, toast, copyText } from './util.js?v=b890d5f6';
import { icon } from './icons.js?v=b890d5f6';
import { modal, confirmModal } from './modal.js?v=b890d5f6';
import { APP_URL } from './config.js?v=b890d5f6';
import { onError, me } from './admin-common.js?v=b890d5f6';
import { fmtDateTime } from './format.js?v=b890d5f6';

const STATUS = { active: [t("פעיל/ה"), 'ok'], invited: [t("הוזמן/ה, טרם נכנס/ה"), 'warn'], disabled: [t("מושבת/ת"), 'mute'] };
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
    body: [h('p', { text: r.emailError ? t("המייל לא נשלח. אפשר להעתיק את הקישור ולשלוח אותו בדרך אחרת:") : t("נשלח מייל עם קישור. אם הוא לא מגיע, אפשר להעתיק את הקישור ולשלוח אותו בדרך אחרת:") }),
      h('p', { class: 'ltr small', style: { wordBreak: 'break-all' }, text: r.link })],
    actions: [{ label: t("העתקת הקישור"), result: 'copy' }, { label: t("סגירה"), kind: 'secondary', result: null }],
  }).then((x) => { if (x === 'copy') copyText(r.link).then(() => toast(t("הקישור הועתק"), 'ok')); });

  function draw() {
    clear(list);
    users.slice().sort((a, b) => (a.status === 'disabled') - (b.status === 'disabled') || (a.name || a.email).localeCompare(b.name || b.email, 'he')).forEach((u) => {
      const [label, kind] = STATUS[u.status] || [u.status, ''];
      const self = u.id === me.user.id;
      const role = h('select', { class: 'input filter-select', 'aria-label': t("תפקיד של {0}", u.name || u.email), disabled: self ? true : null },
        h('option', { value: 'user', text: t("משתמש/ת") }), h('option', { value: 'admin', text: t("מנהל/ת מערכת") }));
      role.value = u.role;
      role.addEventListener('change', () => act(() => api('admin.updateUser', { id: u.id, role: role.value }), t("התפקיד עודכן")));
      list.append(h('div', { class: 'c-row' + (u.status === 'disabled' ? ' off' : '') },
        avatar(u.name || u.email, u.role === 'admin' ? '#00487d' : '#0072b5', { small: true }),
        h('div', { class: 'c-main' },
          h('div', { class: 'row', style: { gap: '.5rem' } }, h('strong', { text: (u.name || u.email) + (self ? t(" (את/ה)") : '') }), h('span', { class: 'pill ' + kind, text: label })),
          h('span', { class: 'meta' }, h('span', { class: 'ltr', text: u.email }),
            u.lastLoginAt ? h('span', { text: t("כניסה אחרונה ") + fmtDateTime(u.lastLoginAt) }) : null)),
        h('div', { class: 'acts' },
          role,
          u.status !== 'disabled' ? h('button', { class: 'btn ghost sm', type: 'button', 'aria-label': t("קישור סיסמה ל{0}", u.name || u.email), onclick: () => act(async () => {
            const r = await api('admin.resendInvite', { id: u.id, appUrl: APP_URL });
            showLink(u.status === 'invited' ? t("ההזמנה נשלחה שוב") : t("נשלח קישור לסיסמה חדשה"), r);
          }) }, icon('mail'), h('span', { text: u.status === 'invited' ? t("הזמנה שוב") : t("קישור לסיסמה חדשה") })) : null,
          self ? null : h('button', { class: 'btn ghost sm' + (u.status === 'disabled' ? '' : ' danger-text'), type: 'button', onclick: async () => {
            const off = u.status !== 'disabled';
            if (off && !(await confirmModal(t("השבתת משתמש"), t("{0} לא יוכל/תוכל להיכנס, ויוצא/תצא מיד מכל המכשירים. המסמכים שלו/ה נשארים, והמנהלים רואים אותם.", u.name || u.email), t("השבתה"), 'danger'))) return;
            act(() => api('admin.updateUser', { id: u.id, disabled: off }), off ? t("המשתמש הושבת") : t("המשתמש הופעל"));
          } }, icon(u.status === 'disabled' ? 'check' : 'ban'), h('span', { text: u.status === 'disabled' ? t("הפעלה") : t("השבתה") })))));
    });
  }

  async function invite() {
    const email = h('input', { type: 'email', class: 'ltr', maxlength: 200, autocomplete: 'off', placeholder: 'name@company.com' });
    const name = h('input', { type: 'text', maxlength: 80 });
    const role = h('select', { class: 'input' }, h('option', { value: 'user', text: t("משתמש/ת: רואה רק את המסמכים שלו/ה ומה ששותף איתו/ה") }), h('option', { value: 'admin', text: t("מנהל/ת מערכת: רואה הכל ומנהל/ת משתמשים") }));
    const err = h('p', { class: 'small', style: { color: 'var(--bad)' }, 'aria-live': 'polite' });
    const who = { lang: uiLang };
    const ok = await modal({
      title: t("הזמנת משתמש"),
      body: [h('label', { class: 'field' }, h('span', { text: t("מייל") }), email), h('label', { class: 'field' }, h('span', { text: t("שם") }), name),
        h('label', { class: 'field' }, h('span', { text: t("הרשאה") }), role),
        h('label', { class: 'field' }, h('span', { text: t("שפת המערכת והמיילים") }), personLangSelect(who, t("שפה"))),
        h('p', { class: 'small muted', text: t("המשתמש/ת יקבל/תקבל מייל עם קישור לבחירת סיסמה. הקישור בתוקף ל-7 ימים.") }), err],
      actions: [{ label: t("שליחת הזמנה"), submit: true, value: () => {
        const v = email.value.trim().toLowerCase();
        if (!isEmail(v)) { err.textContent = t("כתובת המייל לא תקינה"); return undefined; }
        if (users.some((u) => u.email === v)) { err.textContent = t("כבר יש משתמש עם המייל הזה"); return undefined; }
        return true;
      } }, { label: t("ביטול"), kind: 'secondary', result: false }],
    });
    if (!ok) return;
    act(async () => {
      const r = await api('admin.inviteUser', { email: email.value.trim(), name: name.value.trim(), role: role.value, lang: who.lang, appUrl: APP_URL });
      showLink(t("ההזמנה נשלחה"), r);
    });
  }

  clear(main).append(
    h('div', { class: 'page-head' }, h('div', { class: 'stack-sm' }, h('h1', { text: t("משתמשים") }),
      h('p', { class: 'small muted', text: t("כל משתמש/ת נכנס/ת עם המייל והסיסמה שלו/ה, ורואה רק את המסמכים שיצר/ה ואת מה ששיתפו איתו/ה. מנהלי מערכת רואים הכל.") })),
    h('button', { class: 'btn', type: 'button', onclick: invite }, icon('plus'), t("הזמנת משתמש"))),
    h('section', { class: 'panel' }, list));
  draw();
}
