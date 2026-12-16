// One envelope: who signed, links to share, reminders, downloads and history.
import { api } from './api.js?v=6e388364';
import { h, clear, spinner, toast, copyText, downloadBytes, b64ToBytes, avatar } from './util.js?v=6e388364';
import { fmtDateTime, whatsappLink, errorText } from './format.js?v=6e388364';
import { icon } from './icons.js?v=6e388364';
import { confirmModal } from './modal.js?v=6e388364';
import { APP_URL } from './config.js?v=6e388364';
import { STATUS, SIGNER_STATUS, pill, onError, go, onLeave, reminderSelect } from './admin-common.js?v=6e388364';

const EVENT = {
  created: 'הבקשה נוצרה', emailed: 'נשלח מייל אל', opened: 'נפתח על ידי', signed: 'חתם/ה:', declined: 'סירב/ה:', all_signed: 'כל הצדדים חתמו',
  completed: 'הקובץ החתום מוכן', cancelled: 'הבקשה בוטלה', compose_failed: 'תקלה בהכנת הקובץ', recompose: 'הכנת הקובץ הופעלה מחדש',
  reminded: 'נשלחה תזכורת אוטומטית אל', reminder_set: 'תדירות התזכורות עודכנה',
};

export async function renderDetail(main, id) {
  clear(main).append(spinner());
  let env, settings;
  try {
    [env, settings] = await Promise.all([api('admin.get', { id }).then((r) => r.envelope), api('admin.getSettings').then((r) => r.settings)]);
  } catch (e) { clear(main); return onError(e); }
  const fresh = sessionStorage.getItem('esign.created') === id;
  sessionStorage.removeItem('esign.created');
  const draw = () => paint(main, env, settings, fresh, async () => { env = (await api('admin.get', { id })).envelope; draw(); });
  draw();
  const t = setInterval(async () => {
    if (document.hidden || !['pending', 'completing'].includes(env.status)) return;
    try { const n = (await api('admin.get', { id })).envelope; if (JSON.stringify(n.events) !== JSON.stringify(env.events) || n.status !== env.status) { env = n; draw(); } } catch {}
  }, 15000);
  onLeave(() => clearInterval(t));
}

function paint(main, env, settings, fresh, reload) {
  const active = env.status === 'pending';
  const nameOf = (sid) => (env.signers.find((s) => s.id === sid) || {}).name || '';
  const act = async (fn, okMsg) => { try { await fn(); if (okMsg) toast(okMsg, 'ok'); await reload(); } catch (e) { onError(e); } };

  const download = async (which) => {
    try {
      const r = await api('admin.getPdf', { id: env.id, which });
      downloadBytes(b64ToBytes(r.pdfB64), r.name);
    } catch (e) { onError(e); }
  };

  const head = h('div', { class: 'page-head' },
    h('div', { class: 'stack-sm' },
      h('a', { href: '#/', class: 'small', text: 'כל המסמכים' }),
      h('div', { class: 'row' }, h('h1', { text: env.title }), pill(STATUS, env.status)),
      h('p', { class: 'small muted', text: `נשלח ב-${fmtDateTime(env.createdAt)} · ${env.pageCount} עמודים` + (env.completedAt ? ` · נחתם ב-${fmtDateTime(env.completedAt)}` : '') })),
    h('span', { class: 'spacer' }),
    h('div', { class: 'row' },
      env.hasFinal ? h('button', { class: 'btn', onclick: () => download('final') }, icon('download'), 'הורדת המסמך החתום') : null,
      h('button', { class: 'btn secondary', onclick: () => download('original') }, icon('doc'), 'המסמך המקורי')));

  const notices = [];
  if (fresh) notices.push(h('div', { class: 'notice ok', text: 'הבקשה נוצרה. שלחו לכל חותם את הקישור האישי שלו (מי שיש לו מייל כבר קיבל אותו).' }));
  if (env.status === 'completing') notices.push(h('div', { class: 'notice', text: 'כל הצדדים חתמו. הקובץ החתום נבנה עכשיו ויישלח במייל בדקות הקרובות.' }));
  if (env.status === 'failed') notices.push(h('div', { class: 'notice bad row' }, h('span', { text: 'לא הצלחנו להכין את הקובץ החתום. כל החתימות שמורות.' }),
    h('button', { class: 'btn secondary', onclick: () => act(() => api('admin.recompose', { id: env.id }), 'ננסה שוב בעוד רגע') }, icon('refresh'), 'ניסיון נוסף')));
  if (env.status === 'declined') notices.push(h('div', { class: 'notice bad', text: 'אחד החותמים סירב לחתום, והבקשה נעצרה. אפשר ליצור בקשה חדשה עם מסמך מתוקן.' }));

  const signersPanel = h('section', { class: 'panel', 'aria-labelledby': 'h-signers' },
    h('div', { class: 'row' }, h('h2', { id: 'h-signers', text: 'מי חתם' }), h('span', { class: 'spacer' }),
      h('span', { class: 'small muted', text: `${env.signers.filter((s) => s.status === 'signed').length} מתוך ${env.signers.length}` })),
    h('div', {}, env.signers.map((s) => signerCard(env, s, settings, active, act))));

  const side = h('div', { class: 'stack' });
  if (active) {
    const sel = reminderSelect(env.reminderDays);
    side.append(h('section', { class: 'panel stack-sm' },
      h('h2', { text: 'תזכורות אוטומטיות' }),
      h('p', { class: 'small muted', text: 'במייל, רק למי שעוד לא חתם ויש לו כתובת. בין 9:00 ל-20:00, עד 5 פעמים לחותם.' }),
      h('div', { class: 'row' }, sel, h('button', { class: 'btn secondary', text: 'שמירה',
        onclick: () => act(() => api('admin.setReminder', { id: env.id, reminderDays: Number(sel.value) }), 'התדירות נשמרה') }))));
  }
  side.append(h('section', { class: 'panel stack-sm' },
    h('h2', { text: 'לאן יישלח המסמך החתום' }),
    h('ul', { class: 'small', style: { margin: 0, paddingInlineStart: '1.2rem' } },
      h('li', { text: 'אליך: ' }, h('span', { class: 'ltr', text: settings.notifyEmail })),
      ...(env.ccEmails || []).map((e) => h('li', {}, h('span', { class: 'ltr', text: e }))),
      settings.copyToSigners ? h('li', { text: 'לכל חותם שיש לו מייל' }) : null)));
  side.append(h('section', { class: 'panel stack-sm' },
    h('h2', { text: 'היסטוריה' }),
    h('ol', { class: 'timeline' }, env.events.slice().reverse().map((ev) => h('li', {},
      h('time', { text: fmtDateTime(ev.t) }),
      h('span', { text: (EVENT[ev.type] || ev.type) + (ev.signerId ? ' ' + nameOf(ev.signerId) : '') + (ev.type === 'declined' && ev.info ? ` (${ev.info})` : '') }))))));
  const danger = h('section', { class: 'row' },
    ['pending', 'declined'].includes(env.status) ? h('button', { class: 'btn danger', onclick: async () => {
      if (await confirmModal('ביטול הבקשה', 'הקישורים יפסיקו לעבוד, ואי אפשר יהיה לחתום. המסמך יישאר ברשימה.', 'ביטול הבקשה', 'danger')) act(() => api('admin.cancel', { id: env.id }), 'הבקשה בוטלה');
    } }, 'ביטול הבקשה') : null,
    h('button', { class: 'btn ghost', style: { color: 'var(--bad)' }, onclick: async () => {
      if (await confirmModal('מחיקת המסמך', 'המסמך, החתימות והקובץ החתום יועברו לאשפה ב-Google Drive, והקישורים יפסיקו לעבוד.', 'מחיקה', 'danger')) {
        try { await api('admin.remove', { id: env.id }); toast('המסמך נמחק', 'ok'); go('#/'); } catch (e) { onError(e); }
      }
    } }, icon('trash'), 'מחיקה'));
  side.append(danger);

  clear(main).append(head, ...notices.map((n) => h('div', { style: { marginBottom: '1rem' } }, n)),
    h('div', { class: 'detail-grid' }, signersPanel, side));
}

function signerCard(env, s, settings, active, act) {
  const open = active && (s.status === 'pending' || s.status === 'opened');
  const whenText = s.status === 'signed' ? `חתם/ה ב-${fmtDateTime(s.signedAt)}`
    : s.status === 'declined' ? `סירב/ה ב-${fmtDateTime(s.declinedAt)}` + (s.declineReason ? `: ${s.declineReason}` : '')
    : s.openedAt ? `פתח/ה ב-${fmtDateTime(s.openedAt)}` : 'עוד לא פתח/ה את הקישור';
  const meta = [];
  if (s.email) meta.push(h('span', { class: 'ltr', text: s.email }));
  if (s.phone) meta.push(h('span', { class: 'ltr', text: s.phone }));
  const mailInfo = s.emailedAt ? `מייל אחרון נשלח ${fmtDateTime(Math.max(s.emailedAt, s.remindedAt || 0))}` + (s.reminderCount ? ` · ${s.reminderCount} תזכורות אוטומטיות` : '') : '';
  const biz = settings.businessName;
  const waText = `שלום ${s.name}, ${biz ? biz + ' מבקש/ת' : 'מבקשים'} את חתימתך על המסמך "${env.title}". לצפייה ולחתימה: ${s.link}`;
  const sent = !!(s.emailedAt || s.openedAt || s.status !== 'pending');
  const stepCls = (done, on) => (done ? 'done' : on ? 'on' : '');
  const track = h('div', { class: 'track', 'aria-label': 'מצב החותם' },
    h('span', { class: stepCls(sent, false) }, h('i'), s.emailedAt ? 'נשלח במייל' : 'נוצר קישור'), h('b', { class: s.openedAt ? 'on' : '' }),
    h('span', { class: stepCls(!!s.openedAt, false) }, h('i'), 'נפתח'), h('b', { class: s.status === 'signed' ? 'on' : '' }),
    h('span', { class: s.status === 'declined' ? 'no on' : stepCls(s.status === 'signed', false) }, h('i'), s.status === 'declined' ? 'סירב/ה' : 'נחתם'));
  return h('div', { class: 'signer-card' },
    avatar(s.name, s.color, { status: s.status }),
    h('div', { class: 'stack-sm' },
      h('div', { class: 'row' }, h('strong', { text: s.name }), pill(SIGNER_STATUS, s.status)),
      h('div', { class: 'meta row' }, ...meta),
      track,
      h('div', { class: 'meta', text: whenText }),
      mailInfo && open ? h('div', { class: 'meta', text: mailInfo }) : null),
    open ? h('div', { class: 'acts' },
      h('button', { class: 'btn secondary', onclick: async () => toast((await copyText(s.link)) ? 'הקישור הועתק' : 'לא הצלחנו להעתיק') }, icon('copy'), 'העתקת קישור'),
      h('a', { class: 'btn secondary', href: whatsappLink(s.phone, waText), target: '_blank', rel: 'noopener' }, icon('chat'), 'וואטסאפ'),
      s.email ? h('button', { class: 'btn secondary', onclick: () => act(() => api('admin.sendInvite', { id: env.id, signerId: s.id, appUrl: APP_URL }), 'המייל נשלח') },
        icon('mail'), s.emailedAt ? 'תזכורת במייל' : 'שליחה במייל') : null) : null);
}
