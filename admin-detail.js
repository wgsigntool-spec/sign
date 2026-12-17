// One envelope: who signed, links to share, reminders, downloads and history.
import { api } from './api.js?v=e24cfb50';
import { h, clear, spinner, toast, copyText, downloadBytes, b64ToBytes, avatar } from './util.js?v=e24cfb50';
import { fmtDateTime, whatsappLink, errorText } from './format.js?v=e24cfb50';
import { icon } from './icons.js?v=e24cfb50';
import { confirmModal, promptModal, modal } from './modal.js?v=e24cfb50';
import { contactNameField } from './admin-contactfield.js?v=e24cfb50';
import { labelFields } from './admin-labels.js?v=e24cfb50';
import { shareEditor } from './admin-share.js?v=e24cfb50';
import { normName } from './admin-detect.js?v=e24cfb50';
import { APP_URL } from './config.js?v=e24cfb50';
import { STATUS, SIGNER_STATUS, pill, onError, go, onLeave, reminderSelect, can, me, LEVEL_NAME } from './admin-common.js?v=e24cfb50';

const EVENT = {
  created: 'הבקשה נוצרה', emailed: 'נשלח מייל אל', opened: 'נפתח על ידי', signed: 'חתם/ה:', declined: 'סירב/ה:', all_signed: 'כל הצדדים חתמו',
  completed: 'הקובץ החתום מוכן', cancelled: 'הבקשה בוטלה', compose_failed: 'תקלה בהכנת הקובץ', recompose: 'הכנת הקובץ הופעלה מחדש',
  reminded: 'נשלחה תזכורת אוטומטית אל', reminder_set: 'תדירות התזכורות עודכנה',
  final_notice: 'נשלחה הודעה על חתימה סופית אל', final_ready: 'המסמך עבר לחתימה הסופית של', final_waiting: 'החתימה הסופית ממתינה לחותמים החדשים:',
  signer_removed: 'הוסר/ה מהחותמים:', signer_replaced: 'הוחלף/ה חותם/ת:', signer_added: 'נוסף/ה חותם/ת:',
  final_sent: 'המסמך החתום נשלח אל', final_send_failed: 'המסמך החתום לא נשלח אל', shares_set: 'השיתוף עודכן',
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
  const canEdit = can(env.access || 'full', 'edit');
  const canFull = can(env.access || 'full', 'full');
  const active = env.status === 'pending' && canEdit;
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
      h('div', { class: 'row', style: { gap: '.5rem' } },
        h('p', { class: 'small muted', text: `נשלח ב-${fmtDateTime(env.createdAt)} · ${env.pageCount} עמודים` + (env.completedAt ? ` · נחתם ב-${fmtDateTime(env.completedAt)}` : '') }),
        canEdit ? h('button', { class: 'labels-btn', type: 'button', title: 'שינוי פרויקט ותת-נושא', 'aria-label': 'שינוי פרויקט ותת-נושא', onclick: () => editLabels(env, act) },
          h('span', { class: 'chip-tag as-btn prj' }, icon('folder'), env.project || 'הוספת פרויקט'),
          h('span', { class: 'chip-tag as-btn' }, icon('tag'), env.category || 'הוספת תת-נושא'))
          : h('span', { class: 'labels-btn' }, env.project ? h('span', { class: 'chip-tag prj' }, icon('folder'), env.project) : null, env.category ? h('span', { class: 'chip-tag' }, icon('tag'), env.category) : null),
        env.access && env.access !== 'full' ? h('span', { class: 'chip-tag shared' }, icon('users'), `שותף איתך (${LEVEL_NAME[env.access]}) · ${env.owner.name}`) : null)),
    h('span', { class: 'spacer' }),
    h('div', { class: 'row' },
      env.hasFinal ? h('button', { class: 'btn', onclick: () => download('final') }, icon('download'), 'הורדת המסמך החתום') : null,
      env.hasAudit ? h('button', { class: 'btn secondary', onclick: () => download('audit') }, icon('shield'), 'דף אימות החתימות') : null,
      h('button', { class: 'btn secondary', onclick: () => download('original') }, icon('doc'), 'המסמך המקורי')));

  const notices = [];
  if (fresh) notices.push(h('div', { class: 'notice ok', text: 'הבקשה נוצרה. שלחו לכל חותם את הקישור האישי שלו (מי שיש לו מייל כבר קיבל אותו).' }));
  if (env.status === 'completing') notices.push(h('div', { class: 'notice', text: 'כל הצדדים חתמו. הקובץ החתום נבנה עכשיו ויישלח במייל בדקות הקרובות.' }));
  if (env.status === 'failed') notices.push(h('div', { class: 'notice bad row' }, h('span', { text: 'לא הצלחנו להכין את הקובץ החתום. כל החתימות שמורות.' }),
    canEdit ? h('button', { class: 'btn secondary', onclick: () => act(() => api('admin.recompose', { id: env.id }), 'ננסה שוב בעוד רגע') }, icon('refresh'), 'ניסיון נוסף') : null));
  if (env.status === 'declined') notices.push(h('div', { class: 'notice bad', text: 'אחד החותמים סירב לחתום, והבקשה נעצרה. אפשר להחליף אותו במישהו אחר או להסיר אותו, והסבב ימשיך. אפשר גם ליצור בקשה חדשה עם מסמך מתוקן.' }));

  const signersPanel = h('section', { class: 'panel', 'aria-labelledby': 'h-signers' },
    h('div', { class: 'row' }, h('h2', { id: 'h-signers', text: 'מי חתם' }), h('span', { class: 'small muted', text: `${env.signers.filter((s) => s.status === 'signed').length} מתוך ${env.signers.length}` }), h('span', { class: 'spacer' }),
      active && env.signers.some((s) => (s.status === 'pending' || s.status === 'opened') && s.email)
        ? h('button', { class: 'btn secondary sm', onclick: () => act(async () => { const r = await api('admin.remindAll', { id: env.id, appUrl: APP_URL }); toast(`נשלחו ${r.sent} תזכורות`, 'ok'); }) }, icon('bell'), 'תזכורת לכל מי שלא חתם')
        : null,
      active && env.signers.length < 25 ? h('a', { class: 'btn secondary sm', href: `#/env/${env.id}/add` }, icon('plus'), 'הוספת חותמים') : null),
    h('div', {}, env.signers.map((s) => signerCard(env, s, settings, active, act, canEdit))));

  const side = h('div', { class: 'stack' });
  if (active) {
    const sel = reminderSelect(env.reminderDays);
    side.append(h('section', { class: 'panel stack-sm' },
      h('h2', { text: 'תזכורות אוטומטיות' }),
      h('p', { class: 'small muted', text: 'במייל, רק למי שעוד לא חתם ויש לו כתובת. בין 9:00 ל-20:00, עד 5 פעמים לחותם.' }),
      h('div', { class: 'row' }, sel, h('button', { class: 'btn secondary', text: 'שמירה',
        onclick: () => act(() => api('admin.setReminder', { id: env.id, reminderDays: Number(sel.value) }), 'התדירות נשמרה') }))));
  }
  const rp = canEdit ? recipientsPanel(env, settings, act) : null;
  if (rp) side.append(rp);
  side.append(sharesPanel(env, act, canFull));
  side.append(h('section', { class: 'panel stack-sm' },
    h('h2', { text: 'היסטוריה' }),
    h('ol', { class: 'timeline' }, env.events.slice().reverse().map((ev) => h('li', {},
      h('time', { text: fmtDateTime(ev.t) }),
      h('span', { text: (EVENT[ev.type] || ev.type) + (ev.signerId ? ' ' + nameOf(ev.signerId) : '') + (ev.type === 'declined' && ev.info ? ` (${ev.info})` : '') + (['signer_removed', 'signer_replaced', 'final_sent', 'final_send_failed'].includes(ev.type) ? ' ' + (ev.info || '') : '') }))))));
  const danger = h('section', { class: 'row' },
    ['pending', 'declined'].includes(env.status) ? h('button', { class: 'btn danger', onclick: async () => {
      if (await confirmModal('ביטול הבקשה', 'הקישורים יפסיקו לעבוד, ואי אפשר יהיה לחתום. המסמך יישאר ברשימה.', 'ביטול הבקשה', 'danger')) act(() => api('admin.cancel', { id: env.id }), 'הבקשה בוטלה');
    } }, 'ביטול הבקשה') : null,
    h('button', { class: 'btn ghost', style: { color: 'var(--bad)' }, onclick: async () => {
      if (await confirmModal('מחיקת המסמך', 'המסמך, החתימות והקובץ החתום יועברו לאשפה ב-Google Drive, והקישורים יפסיקו לעבוד.', 'מחיקה', 'danger')) {
        try { await api('admin.remove', { id: env.id }); toast('המסמך נמחק', 'ok'); go('#/'); } catch (e) { onError(e); }
      }
    } }, icon('trash'), 'מחיקה'));
  if (canFull) side.append(danger);

  clear(main).append(head, ...notices.map((n) => h('div', { style: { marginBottom: '1rem' } }, n)),
    h('div', { class: 'detail-grid' }, signersPanel, side));
}

function recipientsPanel(env, settings, act) {
  const editable = ['pending', 'completing', 'failed'].includes(env.status);
  const done = env.status === 'completed';
  if (!editable && !done) return null;
  const r = env.recipients || { owner: true, cc: env.ccEmails || [], signerIds: [] };
  const rows = h('div', { class: 'stack-sm' });
  const items = [];
  const add = (kind, value, label, checked, ltr) => {
    const cb = h('input', { type: 'checkbox' });
    cb.checked = done ? false : checked;
    items.push({ kind, value, cb });
    rows.append(h('label', { class: 'check' }, cb, h('span', { class: 'rcpt' }, label ? h('b', { text: label }) : null, ltr ? h('span', { class: 'ltr muted', text: ltr }) : null)));
  };
  add('owner', true, env.owner && env.owner.id === me.user.id ? 'אליך' : 'בעל/ת הבקשה', r.owner, env.owner ? env.owner.email : settings.notifyEmail);
  (r.cc || []).forEach((e) => add('cc', e, '', true, e));
  env.signers.filter((s) => s.email && !(s.role === 'final' && s.pairedWith)).forEach((s) => add('signer', s.id, s.name, (r.signerIds || []).includes(s.id), s.email));
  const extra = h('input', { class: 'input ltr', type: 'email', placeholder: 'כתובת נוספת', 'aria-label': 'כתובת מייל נוספת' });
  const addBtn = h('button', { class: 'btn secondary sm', type: 'button', text: 'הוספה', onclick: () => {
    const v = extra.value.trim().toLowerCase();
    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(v)) return toast('כתובת המייל לא תקינה', 'error');
    if (items.some((i) => i.kind === 'cc' && i.value === v)) return;
    add('cc', v, '', true, v);
    items[items.length - 1].cb.checked = true;
    extra.value = '';
  } });
  const audit = h('input', { type: 'checkbox' });
  audit.checked = !!env.includeAudit;
  const collect = () => ({
    includeAudit: audit.checked,
    owner: items.some((i) => i.kind === 'owner' && i.cb.checked),
    cc: items.filter((i) => i.kind === 'cc' && i.cb.checked).map((i) => i.value),
    signerIds: items.filter((i) => i.kind === 'signer' && i.cb.checked).map((i) => i.value),
  });
  const save = done
    ? h('button', { class: 'btn sm', type: 'button', onclick: () => {
      const c = collect();
      if (!c.owner && !c.cc.length && !c.signerIds.length) return toast('צריך לסמן לפחות נמען אחד', 'error');
      act(async () => {
        const res = await api('admin.resendFinal', { id: env.id, ...c });
        toast(res.failed && res.failed.length ? `נשלח אל ${res.sent}. לא נשלח אל: ${res.failed.join(', ')}` : `המסמך החתום נשלח (${res.sent})`, res.failed && res.failed.length ? 'error' : 'ok');
      });
    } }, icon('mail'), 'שליחה עכשיו')
    : h('button', { class: 'btn sm', type: 'button', text: 'שמירה', onclick: () => act(() => api('admin.setRecipients', { id: env.id, ...collect() }), 'הנמענים נשמרו') });
  return h('section', { class: 'panel stack-sm' },
    h('h2', { text: done ? 'שליחת המסמך החתום' : 'לאן יישלח המסמך החתום' }),
    h('p', { class: 'small muted', text: done ? 'המסמך כבר נשלח. אפשר לסמן נמענים ולשלוח להם עותק נוסף.' : 'המסמך יישלח לנבחרים אחרי שהאחרון יחתום. אפשר לשנות עד אז.' }),
    rows,
    h('div', { class: 'row', style: { gap: '.5rem' } }, extra, addBtn),
    h('label', { class: 'check', style: { marginTop: '.4rem' } }, audit, h('span', { text: 'לצרף גם את דף אימות החתימות, כקובץ נפרד' })),
    h('div', {}, save));
}

function sharesPanel(env, act, canFull) {
  const shares = (env.shares || []).map((x) => ({ userId: x.userId, level: x.level }));
  const panel = h('section', { class: 'panel stack-sm' },
    h('h2', { text: 'מי עוד רואה את הבקשה' }),
    h('p', { class: 'small muted' }, 'בעלים: ', h('strong', { text: env.owner.name || env.owner.email }), ' ', h('span', { class: 'ltr', text: env.owner.email || '' }), '. מנהלי המערכת רואים את כל הבקשות.'));
  const slot = h('div', {}, spinner());
  panel.append(slot);
  const save = h('button', { class: 'btn sm', type: 'button', hidden: true, text: 'שמירת השיתוף', onclick: () => act(() => api('admin.setShares', { id: env.id, shares }), 'השיתוף נשמר') });
  api('user.directory').then((r) => {
    const users = r.users.concat((env.shares || []).filter((x) => !r.users.some((u) => u.id === x.userId)).map((x) => ({ id: x.userId, name: x.name, email: x.email })));
    clear(slot).append(shareEditor({ users, ownerId: env.ownerId, shares, editable: canFull, onChange: () => { save.hidden = false; } }));
  }).catch(() => {
    clear(slot).append(shareEditor({ users: (env.shares || []).map((x) => ({ id: x.userId, name: x.name, email: x.email })), ownerId: env.ownerId, shares, editable: false, onChange: () => {} }));
  });
  if (canFull) panel.append(h('div', {}, save));
  return panel;
}

async function editLabels(env, act) {
  let dir = { projects: [], categories: [], topics: [] };
  try { dir = await api('admin.directory'); } catch {}
  const st = { project: env.project || '', category: env.category || '' };
  const f = labelFields(st, dir);
  const ok = await modal({ title: 'פרויקט ותת-נושא', body: [f.project, f.category],
    actions: [{ label: 'שמירה', submit: true, result: true }, { label: 'ביטול', kind: 'secondary', result: false }] });
  if (ok) act(() => api('admin.setCategory', { id: env.id, project: st.project.trim(), category: st.category.trim() }), 'הפרויקט ותת-הנושא נשמרו');
}

async function replaceSigner(env, s, act) {
  let contacts = [];
  try { contacts = (await api('admin.directory')).contacts; } catch {}
  const p = { name: '', email: '', phone: '' };
  const email = h('input', { type: 'email', maxlength: 200, class: 'ltr', autocomplete: 'off', placeholder: 'name@example.com' });
  const phone = h('input', { type: 'tel', maxlength: 20, class: 'ltr', autocomplete: 'off', placeholder: '050-0000000' });
  const name = contactNameField({ person: p, label: 'שם מלא', contacts: () => contacts,
    isTaken: (c) => env.signers.some((x) => normName(x.name) === normName(c.name)),
    onPick: () => { email.value = p.email; phone.value = p.phone; } });
  const send = h('input', { type: 'checkbox' });
  send.checked = true;
  const notify = h('input', { type: 'checkbox' });
  notify.checked = true;
  const told = s.email && (s.emailedAt || s.role === 'final');
  const err = h('p', { class: 'small', style: { color: 'var(--bad)' }, 'aria-live': 'polite' });
  const res = await modal({
    title: `החלפת ${s.name}`,
    body: [
      h('p', { class: 'small muted', text: s.status === 'waiting' ? 'החותם/ת החדש/ה יקבל/תקבל את המסמך לחתימה סופית אחרי שכל השאר יחתמו.' : 'החותם/ת החדש/ה יחתום/תחתום באותן משבצות ויקבל/תקבל קישור חדש. הקישור הישן יפסיק לעבוד.' }),
      name,
      h('label', { class: 'field' }, h('span', { text: 'מייל' }), email),
      h('label', { class: 'field' }, h('span', { text: 'טלפון (לוואטסאפ)' }), phone),
      h('label', { class: 'check' }, send, h('span', { text: s.status === 'waiting' ? 'לשלוח לו/לה הודעה במייל' : 'לשלוח לו/לה את הקישור במייל' })),
      told ? h('label', { class: 'check' }, notify, h('span', { text: `להודיע ל${s.name} במייל שהחתימה כבר לא נדרשת` })) : null,
      err],
    actions: [{ label: 'החלפה', submit: true, value: () => {
      p.name = p.name.trim().replace(/\s+/g, ' ');
      p.email = email.value.trim();
      p.phone = phone.value.trim();
      if (!p.name) { err.textContent = 'צריך למלא שם'; return undefined; }
      if (p.email && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(p.email)) { err.textContent = 'כתובת המייל לא תקינה'; return undefined; }
      return true;
    } }, { label: 'ביטול', kind: 'secondary', result: false }],
  });
  if (!res) return;
  act(() => api('admin.replaceSigner', { id: env.id, signerId: s.id, signer: p, sendEmail: send.checked && !!p.email, notify: !!told && notify.checked, appUrl: APP_URL }),
    `${s.name} הוחלף/ה ב${p.name}`);
}

async function removeSigner(env, s, act) {
  const notify = h('input', { type: 'checkbox' });
  notify.checked = true;
  const told = s.email && (s.emailedAt || s.role === 'final');
  const others = env.signers.filter((x) => x.id !== s.id);
  const willFinish = others.length && others.every((x) => x.status === 'signed' || x.status === 'waiting');
  const res = await modal({
    title: `הסרת ${s.name}`,
    body: [
      h('p', { text: 'הקישור שלו/ה יפסיק לעבוד, והמשבצות שלו/ה יוסרו מהמסמך.' + (willFinish ? ' כל השאר כבר חתמו, ולכן המסמך ימשיך מיד לשלב הבא.' : '') }),
      told ? h('label', { class: 'check' }, notify, h('span', { text: 'להודיע לו/לה במייל שהחתימה כבר לא נדרשת' })) : null],
    actions: [{ label: 'הסרה', kind: 'danger', result: true }, { label: 'ביטול', kind: 'secondary', result: false }],
  });
  if (!res) return;
  act(() => api('admin.removeSigner', { id: env.id, signerId: s.id, notify: !!told && notify.checked }), `${s.name} הוסר/ה מהבקשה`);
}

function signerCard(env, s, settings, active, act, canEdit) {
  const open = active && (s.status === 'pending' || s.status === 'opened');
  const changeable = (active && s.status !== 'signed') || (canEdit && env.status === 'declined' && s.status === 'declined');
  const canRemove = changeable && env.signers.length > 1 && (s.role === 'final' || env.signers.some((x) => x.id !== s.id && x.role !== 'final'));
  const whenText = s.status === 'signed' ? `חתם/ה ב-${fmtDateTime(s.signedAt)}`
    : s.status === 'declined' ? `סירב/ה ב-${fmtDateTime(s.declinedAt)}` + (s.declineReason ? `: ${s.declineReason}` : '')
    : s.status === 'waiting' ? 'יקבל/תקבל את המסמך לחתימה סופית אחרי שכל השאר יחתמו'
    : s.openedAt ? `פתח/ה ב-${fmtDateTime(s.openedAt)}` : 'עוד לא פתח/ה את הקישור';
  const meta = [];
  if (s.email) meta.push(h('span', { class: 'ltr', text: s.email }));
  if (s.phone) meta.push(h('span', { class: 'ltr', text: s.phone }));
  const mailInfo = s.emailedAt ? `מייל אחרון נשלח ${fmtDateTime(Math.max(s.emailedAt, s.remindedAt || 0))}` + (s.reminderCount ? ` · ${s.reminderCount} תזכורות אוטומטיות` : '') : '';
  const biz = settings.businessName;
  const isFinal = s.role === 'final';
  const waText = isFinal ? `שלום ${s.name}, כל הצדדים חתמו על "${env.title}" והמסמך ממתין לחתימתך הסופית לשחרור: ${s.link}`
    : `שלום ${s.name}, ${biz ? biz + ' מבקש/ת' : 'מבקשים'} את חתימתך על המסמך "${env.title}". לצפייה ולחתימה: ${s.link}`;
  const sent = !!(s.emailedAt || s.openedAt || s.status !== 'pending');
  const stepCls = (done, on) => (done ? 'done' : on ? 'on' : '');
  const track = h('div', { class: 'track', 'aria-label': 'מצב החותם' },
    h('span', { class: stepCls(sent, false) }, h('i'), s.emailedAt ? 'נשלח במייל' : 'נוצר קישור'), h('b', { class: s.openedAt ? 'on' : '' }),
    h('span', { class: stepCls(!!s.openedAt, false) }, h('i'), 'נפתח'), h('b', { class: s.status === 'signed' ? 'on' : '' }),
    h('span', { class: s.status === 'declined' ? 'no on' : stepCls(s.status === 'signed', false) }, h('i'), s.status === 'declined' ? 'סירב/ה' : 'נחתם'));
  return h('div', { class: 'signer-card' },
    avatar(s.name, s.color, { status: s.status }),
    h('div', { class: 'stack-sm' },
      h('div', { class: 'row' }, h('strong', { text: s.name }), isFinal ? h('span', { class: 'badge-final', text: 'חתימה סופית' }) : null, pill(SIGNER_STATUS, s.status)),
      h('div', { class: 'meta row' }, ...meta),
      track,
      h('div', { class: 'meta', text: whenText }),
      mailInfo && open ? h('div', { class: 'meta', text: mailInfo }) : null),
    open ? h('div', { class: 'acts' },
      h('button', { class: 'btn secondary', onclick: async () => toast((await copyText(s.link)) ? 'הקישור הועתק' : 'לא הצלחנו להעתיק') }, icon('copy'), 'העתקת קישור'),
      h('a', { class: 'btn secondary', href: whatsappLink(s.phone, waText), target: '_blank', rel: 'noopener' }, icon('chat'), 'וואטסאפ'),
      s.email ? h('button', { class: 'btn secondary', onclick: () => act(() => api('admin.sendInvite', { id: env.id, signerId: s.id, appUrl: APP_URL }), 'המייל נשלח') },
        icon('mail'), s.emailedAt ? 'תזכורת במייל' : 'שליחה במייל') : null) : null,
    changeable ? h('div', { class: 'acts change' },
      h('button', { class: 'btn ghost sm', type: 'button', onclick: () => replaceSigner(env, s, act) }, icon('refresh'), 'החלפה'),
      canRemove ? h('button', { class: 'btn ghost sm danger-text', type: 'button', onclick: () => removeSigner(env, s, act) }, icon('trash'), 'הסרה') : null) : null);
}
