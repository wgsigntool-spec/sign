import { t } from './i18n.js?v=b890d5f6';
// Business details, where signed documents go, reminder default, notifications, password.
import { api, session } from './api.js?v=b890d5f6';
import { h, clear, toast, spinner } from './util.js?v=b890d5f6';
import { errorText } from './format.js?v=b890d5f6';
import { APP_URL } from './config.js?v=b890d5f6';
import { onError, reminderSelect, me, isAdmin } from './admin-common.js?v=b890d5f6';

function shrinkLogo(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 360 / img.width, 140 / img.height);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export async function renderSettings(main) {
  clear(main).append(spinner());
  let data;
  try { data = await api('admin.getSettings'); } catch (e) { clear(main); return onError(e); }
  // Only admins change the system settings; everyone manages their own password.
  const s = data.settings;
  let logo;
  const mk = (type, value, attrs = {}) => { const el = h('input', { type, ...attrs }); el.value = value || ''; return el; };
  const biz = mk('text', s.businessName, { maxlength: 100 });
  const reply = mk('email', s.replyTo, { class: 'ltr', maxlength: 200, placeholder: t("לא חובה") });
  const rem = reminderSelect(s.defaultReminderDays ?? 2);
  const each = h('input', { type: 'checkbox' }); each.checked = !!s.notifyEachSign;
  const copy = h('input', { type: 'checkbox' }); copy.checked = !!s.copyToSigners;
  const prev = h('img', { class: 'logo-prev', alt: t("הלוגו הנוכחי"), hidden: !data.logo });
  if (data.logo && /^data:image\/(png|jpeg);base64,/.test(data.logo)) prev.src = data.logo;
  const logoInput = h('input', { type: 'file', accept: 'image/png,image/jpeg' });
  logoInput.addEventListener('change', async () => {
    const f = logoInput.files[0];
    if (!f) return;
    try { logo = await shrinkLogo(f); prev.src = logo; prev.hidden = false; } catch { toast(t("לא הצלחנו לקרוא את התמונה"), 'error'); }
  });
  const removeLogo = h('button', { class: 'btn ghost', type: 'button', text: t("הסרת הלוגו"), onclick: () => { logo = null; prev.hidden = true; } });
  const saveBtn = h('button', { class: 'btn', type: 'submit', text: t("שמירת ההגדרות") });
  const form = h('form', { class: 'panel stack', onsubmit: async (e) => {
    e.preventDefault();
    saveBtn.disabled = true;
    try {
      const payload = { businessName: biz.value, notifyEmail: s.notifyEmail, replyTo: reply.value, defaultReminderDays: Number(rem.value), notifyEachSign: each.checked, copyToSigners: copy.checked, appUrl: APP_URL };
      if (logo !== undefined) payload.logo = logo;
      await api('admin.saveSettings', payload);
      logo = undefined;
      toast(t("ההגדרות נשמרו"), 'ok');
    } catch (x) { toast(x.code === 'BAD_REQUEST' ? t("אחת מכתובות המייל לא תקינה.") : errorText(x.code), 'error'); }
    saveBtn.disabled = false;
  } },
  h('h2', { text: t("פרטי העסק") }),
  h('label', { class: 'field' }, h('span', { text: t("שם העסק") }), biz, h('span', { class: 'hint', text: t("מופיע לחותמים (\"… מבקש/ת את חתימתך\") ובשם השולח של המיילים.") })),
  h('div', { class: 'field' }, h('span', { text: t("לוגו") }), h('div', { class: 'row' }, prev, logoInput, removeLogo), h('span', { class: 'hint', text: t("PNG או JPG. מוקטן אוטומטית.") })),
  h('h2', { text: t("מיילים") }),
  h('p', { class: 'small muted', text: t("ההתראות והמסמך החתום נשלחים למייל של מי שיצר/ה את הבקשה.") }),
  h('label', { class: 'field' }, h('span', { text: t("כתובת לתשובות של החותמים") }), reply, h('span', { class: 'hint', text: t("אם חותם עונה למייל, התשובה תגיע לכתובת הזו.") })),
  h('p', { class: 'small muted' }, t("המיילים יוצאים מהחשבון "), h('span', { class: 'ltr', text: data.owner }), '.'),
  h('label', { class: 'field' }, h('span', { text: t("ברירת מחדל לתזכורות אוטומטיות") }), rem),
  h('label', { class: 'check' }, each, h('span', { text: t("לשלוח לבעל/ת הבקשה מייל בכל פעם שמישהו חותם") })),
  h('label', { class: 'check' }, copy, h('span', { text: t("בבקשה חדשה, לסמן כברירת מחדל גם את החותמים כמקבלי המסמך החתום") })),
  h('div', {}, saveBtn));

  const cur = h('input', { type: 'password', autocomplete: 'current-password' });
  const n1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8 });
  const n2 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8 });
  const pwForm = h('form', { class: 'panel stack', onsubmit: async (e) => {
    e.preventDefault();
    if (n1.value !== n2.value) return toast(t("שתי הסיסמאות החדשות לא זהות"), 'error');
    try {
      const r = await api('admin.changePassword', { current: cur.value, next: n1.value });
      session.set(r.session);
      cur.value = n1.value = n2.value = '';
      toast(t("הסיסמה הוחלפה. מכשירים אחרים יצטרכו להתחבר מחדש."), 'ok');
    } catch (x) { toast(x.code === 'UNAUTHORIZED' ? t("הסיסמה הנוכחית שגויה.") : x.code === 'BAD_REQUEST' ? t("הסיסמה החדשה צריכה להיות באורך 8 תווים לפחות.") : errorText(x.code), 'error'); }
  } },
  h('h2', { text: t("החלפת סיסמה") }),
  h('label', { class: 'field' }, h('span', { text: t("הסיסמה הנוכחית") }), cur),
  h('label', { class: 'field' }, h('span', { text: t("סיסמה חדשה") }), n1),
  h('label', { class: 'field' }, h('span', { text: t("הסיסמה החדשה שוב") }), n2),
  h('div', {}, h('button', { class: 'btn secondary', type: 'submit', text: t("החלפת סיסמה") })));

  const mine = h('section', { class: 'panel stack-sm' }, h('h2', { text: t("החשבון שלי") }),
    h('p', {}, h('strong', { text: me.user.name || '' }), ' ', h('span', { class: 'ltr muted', text: me.user.email })),
    h('p', { class: 'small muted', text: isAdmin() ? t("מנהל/ת מערכת: רואה את כל המסמכים ומנהל/ת משתמשים.") : t("רואה את המסמכים שיצרת ואת מה ששיתפו איתך.") }));
  clear(main).append(h('div', { class: 'page-head' }, h('h1', { text: t("הגדרות") })),
    h('div', { class: 'stack', style: { maxWidth: '720px' } }, mine, isAdmin() ? form : null, pwForm));
}
