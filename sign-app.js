// Signer page: opened from a personal link (s.html#<token>), works on a phone without any account.
import { api } from './api.js?v=6e388364';
import { h, $, clear, toast, b64ToBytes, downloadBytes, clientInfo, fetchIp, spinner, avatar } from './util.js?v=6e388364';
import { errorText } from './format.js?v=6e388364';
import { openPdf, layoutPages, renderInto } from './pdfview.js?v=6e388364';
import { ensureFonts, textPng, checkPng, fitPng } from './render-values.js?v=6e388364';
import { promptModal, modal } from './modal.js?v=6e388364';
import { openPad } from './sign-pad.js?v=6e388364';
import { icon } from './icons.js?v=6e388364';
import { isValidIsraeliId } from './format.js?v=6e388364';

const root = $('#app');
const token = decodeURIComponent(location.hash.slice(1)).trim();
const state = { d: null, pdfBytes: null, values: {}, adopted: null, client: clientInfo(), boxes: {} };
const subKey = 'esign.sub.' + token;
const FLAG = { signature: 'חתמו כאן', name: 'שם מלא', date: 'תאריך', idnum: 'מספר ת״ז', text: 'מלאו כאן', checkbox: 'סמנו' };
const EMPTY = { signature: 'לחצו לחתימה', name: 'לחצו להוספת שם', date: 'תאריך', idnum: 'לחצו להזנה', text: 'לחצו לכתיבה', checkbox: '' };

const show = (...nodes) => { clear(root); root.append(...nodes); window.scrollTo(0, 0); };
const bizName = () => (state.d && state.d.business.name) || '';

function brand() {
  const b = state.d && state.d.business;
  const logo = b && typeof b.logo === 'string' && /^data:image\/(png|jpeg);base64,/.test(b.logo) ? h('img', { src: b.logo, alt: '' }) : null;
  return h('div', { class: 's-brand' }, logo, b && b.name ? h('b', { text: b.name }) : null);
}

function message(kind, title, text, extra = []) {
  const ic = kind === 'ok' ? icon('checkDraw', 'icon check-anim') : kind === 'bad' ? icon('xCircle', 'icon') : icon('clock', 'icon');
  ic.style.color = kind === 'ok' ? 'var(--ok)' : kind === 'bad' ? 'var(--bad)' : 'var(--ink)';
  show(h('div', { class: 's-wrap' }, brand(), h('div', { class: 's-center' }, h('div', { class: 'card stack' }, ic, h('h1', { text: title }), text ? h('p', { class: 'muted', text }) : null, ...extra))));
}

function waves() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'waves');
  svg.setAttribute('viewBox', '0 0 400 70');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (const [y, a] of [[30, 9], [44, 7], [57, 5]]) {
    const p = document.createElementNS(NS, 'path');
    let d = `M0 ${y}`;
    for (let x = 0; x <= 400; x += 50) d += ` Q ${x + 25} ${y + (x / 50 % 2 ? a : -a)} ${x + 50} ${y}`;
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}

function showError(e) {
  const code = e && e.code;
  const titles = { NOT_FOUND: 'הקישור לא נמצא', CANCELLED: 'הבקשה בוטלה', DECLINED: 'הבקשה נעצרה', NETWORK: 'אין חיבור', ALREADY_DONE: 'הבקשה הסתיימה' };
  message('bad', titles[code] || 'משהו השתבש', errorText(code),
    code === 'NETWORK' || code === 'SERVER' ? [h('button', { class: 'btn', onclick: () => location.reload(), text: 'ניסיון נוסף' })] : []);
}

async function boot() {
  if (!/^[a-z0-9]{10}\.[0-9a-f]{32}$/.test(token)) return message('bad', 'הקישור לא שלם', 'פתחו את הקישור המלא שקיבלתם בהודעה או במייל.');
  show(h('div', { class: 's-wrap' }, spinner('טוען את המסמך…')));
  fetchIp().then((ip) => { if (ip) state.client.ip = ip; });
  try {
    const d = await api('signer.open', { token, client: state.client, withPdf: true });
    state.d = d;
    state.pdfBytes = b64ToBytes(d.pdfB64);
    document.title = d.envelope.title + ' – חתימה';
    if (d.signer.status === 'signed') return showSigned();
    showIntro();
  } catch (e) { showError(e); }
}

function showIntro() {
  const { envelope: env, signer } = state.d;
  const who = bizName() || 'השולח';
  const mine = myFields();
  const thumb = h('canvas', { 'aria-hidden': 'true' });
  show(h('div', { class: 's-wrap' },
    brand(),
    h('section', { class: 's-hero' },
      h('p', { class: 'ask' }, icon('shield'), `${who} מבקש/ת את חתימתך`),
      h('h1', { text: env.title }),
      waves()),
    h('div', { class: 's-preview' },
      h('div', { class: 'thumb' }, thumb),
      h('div', { class: 'facts' },
        h('span', {}, icon('pages'), h('b', { text: `${env.pages.length} ${env.pages.length === 1 ? 'עמוד' : 'עמודים'}` })),
        h('span', {}, icon('pen'), `${mine.length} ${mine.length === 1 ? 'שדה' : 'שדות'} למילוי שלך`),
        h('span', {}, icon('clock'), 'פחות מדקה, בלי הרשמה'))),
    env.message ? h('div', { class: 's-msg' }, avatar(who, '#14a3b8'), h('p', { class: 'bubble', text: env.message })) : null,
    h('p', { class: 's-for' }, icon('pen'), h('span', { text: `החתימה עבור ${signer.name}` + (env.signerCount > 1 ? ` · ${env.signerCount} חותמים במסמך, כל אחד בקישור שלו` : '') })),
    h('div', { class: 's-cta' }, h('div', { class: 'in' },
      h('button', { class: 'btn big wide', onclick: showDoc }, icon('doc'), 'פתיחת המסמך'),
      h('button', { class: 'linkbtn', text: 'אני לא מעוניין/ת לחתום', onclick: decline })))));
  getPdf().then((pdf) => renderInto(pdf, 0, thumb, 76)).catch(() => {});
}

function getPdf() {
  if (!state.pdfPromise) state.pdfPromise = openPdf(state.pdfBytes);
  return state.pdfPromise;
}

// ---------- Document ----------
const myFields = () => state.d.envelope.fields.filter((f) => f.mine);
const required = () => myFields().filter((f) => f.required);
const isFilled = (f) => f.type === 'checkbox' ? !!state.values[f.id] : !!(state.values[f.id] && state.values[f.id].png);
const ptSize = (f) => { const p = state.d.envelope.pages[f.page]; return { w: f.w * p.w, h: f.h * p.h }; };
const order = (a, b) => a.page - b.page || a.y - b.y || b.x - a.x;

async function showDoc() {
  const env = state.d.envelope;
  const counter = h('span', { class: 'count', 'aria-live': 'polite' });
  const mainBtn = h('button', { class: 'btn big', onclick: onMain });
  const fill = h('i');
  const sheets = h('div', { class: 'sheets', 'aria-label': 'דפי המסמך' });
  show(
    h('div', { class: 's-doc-top' }, h('div', { class: 'in' }, h('span', { class: 'ttl', text: env.title }), h('button', { class: 'btn ghost', onclick: decline, text: 'סירוב' })), h('div', { class: 'bar', 'aria-hidden': 'true' }, fill)),
    h('div', { class: 's-doc' }, sheets),
    h('div', { class: 's-bar' }, h('div', { class: 'in' }, counter, mainBtn)));
  state.ui = { counter, mainBtn, fill };
  await ensureFonts();
  for (const f of myFields()) if (f.type === 'date' && !state.values[f.id]) setText(f, state.d.serverDate);
  let pdf;
  try { pdf = await getPdf(); } catch (e) { return message('bad', 'לא הצלחנו להציג את המסמך', 'נסו לפתוח את הקישור שוב, או מדפדפן אחר.'); }
  layoutPages(pdf, env.pages, sheets, (i, s) => {
    const canvas = h('canvas');
    const el = h('div', { class: 'sheet', 'data-page': i, style: { aspectRatio: `${s.w} / ${s.h}`, maxWidth: '820px' } }, canvas, h('span', { class: 'pno', text: `עמוד ${i + 1} מתוך ${env.pages.length}` }));
    env.fields.filter((f) => f.page === i).forEach((f) => el.append(fieldBox(f)));
    return { el, canvas, index: i };
  });
  updateBar();
  setTimeout(() => { const first = required().sort(order).find((f) => !isFilled(f)); if (first) toast('השדות הצהובים מחכים לך. אפשר ללחוץ "לשדה הבא".'); }, 600);
}

function fieldBox(f) {
  const style = { left: f.x * 100 + '%', top: f.y * 100 + '%', width: f.w * 100 + '%', height: f.h * 100 + '%' };
  if (!f.mine) return h('div', { class: 'fbox other', style, 'aria-hidden': 'true' }, h('span', { class: 'in', text: 'חותם אחר' }));
  const box = h('button', { class: 'fbox mine', type: 'button', style, 'aria-label': FLAG[f.type] + (f.required ? '' : ' (רשות)') });
  box.addEventListener('click', () => onField(f));
  state.boxes[f.id] = box;
  paintBox(f);
  return box;
}

function paintBox(f) {
  const box = state.boxes[f.id];
  if (!box) return;
  clear(box);
  const v = state.values[f.id];
  box.classList.toggle('filled', isFilled(f));
  box.append(h('span', { class: 'flag', text: FLAG[f.type] + (f.required ? '' : ' · רשות') }));
  if (v && v.png) box.append(h('img', { src: v.png, alt: v.text || 'חתימה' }));
  else box.append(h('span', { class: 'in', text: EMPTY[f.type] }));
}

function setText(f, text) {
  const s = ptSize(f);
  state.values[f.id] = text ? { png: textPng(text, s.w, s.h), text } : null;
  paintBox(f);
}

function setSignature(f, canvas) {
  const s = ptSize(f);
  state.values[f.id] = { png: fitPng(canvas, s.w, s.h), text: '' };
  paintBox(f);
}

async function onField(f) {
  if (f.type === 'signature') {
    if (!isFilled(f) && state.adopted) { setSignature(f, state.adopted); toast('החתימה שלך נוספה. לחיצה נוספת תאפשר לחתום מחדש.'); }
    else {
      const c = await openPad({ name: state.d.signer.name });
      if (c) {
        state.adopted = c;
        setSignature(f, c);
        const others = myFields().filter((x) => x.type === 'signature' && x.id !== f.id && !isFilled(x));
        if (others.length) toast(`יש עוד ${others.length} מקומות לחתימה. לחיצה עליהם תוסיף את אותה חתימה.`);
      }
    }
  } else if (f.type === 'checkbox') {
    const s = ptSize(f);
    state.values[f.id] = isFilled(f) ? null : { png: checkPng(s.w, s.h), text: 'V' };
    paintBox(f);
  } else if (f.type === 'date') {
    const v = await promptModal({ title: 'תאריך', label: 'התאריך שיופיע במסמך', value: (state.values[f.id] && state.values[f.id].text) || state.d.serverDate, maxlength: 20, validate: (x) => (x ? '' : 'צריך למלא תאריך') });
    if (v != null) setText(f, v);
  } else {
    const cur = state.values[f.id] && state.values[f.id].text;
    const cfg = {
      name: { title: 'שם מלא', label: 'השם כפי שיופיע במסמך', value: cur || state.d.signer.name, maxlength: 80 },
      idnum: { title: 'מספר תעודת זהות', label: '9 ספרות, כולל ספרת ביקורת', value: cur || '', inputmode: 'numeric', maxlength: 9,
        validate: (x) => (isValidIsraeliId(x) ? '' : 'מספר תעודת הזהות לא תקין. בדקו את הספרות.') },
      text: { title: f.label || 'מילוי שדה', label: f.label || 'הטקסט שיופיע במסמך', value: cur || '', maxlength: 200 },
    }[f.type];
    const v = await promptModal({ ...cfg, validate: cfg.validate || ((x) => (x || !f.required ? '' : 'צריך למלא את השדה')) });
    if (v != null) setText(f, f.type === 'idnum' ? v.padStart(9, '0') : v);
  }
  updateBar();
}

function updateBar() {
  if (!state.ui) return;
  const req = required();
  const done = req.filter(isFilled).length;
  clear(state.ui.counter).append(h('b', { text: String(done) }), ` מתוך ${req.length}`);
  state.ui.fill.style.width = (req.length ? (done / req.length) * 100 : 100) + '%';
  const all = done === req.length;
  state.ui.mainBtn.textContent = all ? 'סיום ושליחה' : 'לשדה הבא';
  state.ui.mainBtn.dataset.mode = all ? 'finish' : 'next';
  const next = req.slice().sort(order).find((f) => !isFilled(f));
  for (const [id, box] of Object.entries(state.boxes)) box.classList.toggle('active', !!next && next.id === id);
}

function onMain() {
  if (state.ui.mainBtn.dataset.mode === 'finish') return finish();
  const next = required().sort(order).find((f) => !isFilled(f));
  const box = next && state.boxes[next.id];
  if (!box) return;
  box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  box.classList.remove('attention');
  void box.offsetWidth;
  box.classList.add('attention');
  box.focus({ preventScroll: true });
}

// ---------- Finish ----------
async function finish() {
  const consent = h('input', { type: 'checkbox' });
  const err = h('p', { class: 'error-text', role: 'alert' });
  const ok = await modal({
    title: 'שליחת החתימה',
    body: [
      h('p', { text: `מילאת את כל השדות במסמך "${state.d.envelope.title}".` }),
      h('label', { class: 'check' }, consent, h('span', { text: 'קראתי את המסמך ואני מסכים/ה לחתום עליו באופן אלקטרוני.' })),
      err,
    ],
    actions: [
      { label: 'שליחת החתימה', submit: true, value: () => (consent.checked ? true : (err.textContent = 'כדי לשלוח צריך לסמן את האישור.', undefined)) },
      { label: 'חזרה למסמך', kind: 'secondary', result: false },
    ],
  });
  if (!ok) return;
  let sub = sessionStorage.getItem(subKey);
  if (!sub) { sub = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random(); try { sessionStorage.setItem(subKey, sub); } catch {} }
  const values = myFields().filter(isFilled).map((f) => ({ fieldId: f.id, png: state.values[f.id].png, text: state.values[f.id].text || '' }));
  show(h('div', { class: 's-wrap' }, brand(), spinner('שולח את החתימה…')));
  try {
    const r = await api('signer.submit', { token, submissionId: sub, consent: true, values, client: state.client });
    showDone(r.status);
  } catch (e) {
    if (e.code === 'ALREADY_SIGNED') return message('ok', 'כבר חתמת על המסמך', errorText(e.code));
    if (['CANCELLED', 'DECLINED', 'ALREADY_DONE', 'NOT_FOUND'].includes(e.code)) return showError(e);
    toast(errorText(e.code), 'error');
    showDoc();
  }
}

function showDone(status) {
  const who = bizName() || 'השולח';
  const text = status === 'completing'
    ? 'כל הצדדים חתמו. המסמך החתום יוכן בדקות הקרובות, ויהיה אפשר להוריד אותו מהקישור הזה.'
    : `${who} יקבל/תקבל עדכון. כשכל הצדדים יחתמו, המסמך החתום יהיה זמין להורדה בקישור הזה.`;
  message('ok', 'החתימה נשלחה', text);
}

function showSigned() {
  const final = state.d.final;
  const extra = final
    ? [h('button', { class: 'btn big', onclick: () => downloadBytes(state.pdfBytes, state.d.envelope.title + ' - חתום.pdf') }, icon('download'), 'הורדת המסמך החתום')]
    : [];
  message('ok', final ? 'המסמך נחתם על ידי כל הצדדים' : 'כבר חתמת על המסמך',
    final ? 'אפשר להוריד עותק של המסמך החתום.' : 'כשכל הצדדים יחתמו, המסמך החתום יהיה זמין להורדה בקישור הזה.', extra);
}

async function decline() {
  const reason = await promptModal({ title: 'סירוב לחתום', label: 'מה הסיבה? (לא חובה, תישלח לשולח)', multiline: true, maxlength: 500, okLabel: 'שליחת הסירוב' });
  if (reason == null) return;
  show(h('div', { class: 's-wrap' }, brand(), spinner('שולח…')));
  try {
    await api('signer.decline', { token, reason });
    message('info', 'הסירוב נשלח', `${bizName() || 'השולח'} יקבל/תקבל הודעה. אם זו טעות, אפשר לפנות אליו/ה ישירות.`);
  } catch (e) { showError(e); }
}

window.addEventListener('hashchange', () => location.reload());
boot();
