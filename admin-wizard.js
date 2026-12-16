// New signing request in four steps: document, signers, fields, sending.
import { api } from './api.js?v=6e388364';
import { h, clear, toast, bytesToB64, spinner, avatar } from './util.js?v=6e388364';
import { errorText } from './format.js?v=6e388364';
import { icon } from './icons.js?v=6e388364';
import { confirmModal } from './modal.js?v=6e388364';
import { openPdf, pageSizes } from './pdfview.js?v=6e388364';
import { APP_URL } from './config.js?v=6e388364';
import { SIGNER_COLORS, FIELD_LABEL, onError, go, onLeave, reminderSelect } from './admin-common.js?v=6e388364';
import { renderEditor, newLid } from './admin-editor.js?v=6e388364';
import { appendSignaturePages } from './admin-sigpage.js?v=6e388364';

const MAX_BYTES = 15 * 1024 * 1024;
const STEPS = ['המסמך', 'החותמים', 'מיקום החתימות', 'שליחה'];
const isEmail = (s) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);

export async function renderWizard(main) {
  let settings = { defaultReminderDays: 2 };
  try { settings = (await api('admin.getSettings')).settings; } catch (e) { return onError(e); }
  const st = {
    step: 0, file: null, bytes: null, pdf: null, pages: [], title: '', message: '',
    signers: [{ name: '', email: '', phone: '' }], fields: [], currentSigner: 0,
    sendEmails: true, reminderDays: settings.defaultReminderDays ?? 2, ccEmails: '',
  };
  let editor = null;
  onLeave(() => editor && editor.destroy());
  const body = h('div');
  const stepsEl = h('ol', { class: 'steps' });
  clear(main).append(h('div', { class: 'page-head' }, h('h1', { text: 'מסמך חדש לחתימה' })), stepsEl, body);

  function render() {
    if (editor) { editor.destroy(); editor = null; }
    clear(stepsEl);
    STEPS.forEach((s, i) => stepsEl.append(h('li', { class: i < st.step ? 'done' : '', 'aria-current': i === st.step ? 'step' : null }, h('b', { text: String(i + 1) }), s)));
    [stepDoc, stepSigners, stepFields, stepSend][st.step]();
    window.scrollTo(0, 0);
  }
  const nav = (back, next, nextLabel = 'המשך') => h('div', { class: 'row', style: { marginTop: '1.25rem' } },
    next ? h('button', { class: 'btn', type: 'button', onclick: next, text: nextLabel }) : null,
    back ? h('button', { class: 'btn secondary', type: 'button', onclick: back, text: 'חזרה' }) : null);

  // ---- 1. Document ----
  function stepDoc() {
    const input = h('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true });
    const info = h('p', { class: 'small', 'aria-live': 'polite' });
    const drop = h('div', { class: 'drop stack-sm', role: 'button', tabindex: 0, onclick: () => input.click(), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
      icon('upload'), h('p', {}, h('strong', { text: st.file ? 'החלפת הקובץ' : 'בחירת קובץ PDF' })), h('p', { class: 'small muted', text: 'או גרירה של הקובץ לכאן · עד 15MB' }));
    const title = h('input', { type: 'text', maxlength: 200, required: true });
    title.value = st.title;
    title.addEventListener('input', () => { st.title = title.value; });
    const msg = h('textarea', { maxlength: 2000, placeholder: 'למשל: שלום, מצורף ההסכם לחתימה. תודה!' });
    msg.value = st.message;
    msg.addEventListener('input', () => { st.message = msg.value; });
    const showInfo = () => { info.textContent = st.file ? `${st.file.name} · ${st.pages.length} עמודים` : ''; };
    async function take(file) {
      if (!file) return;
      if (file.size > MAX_BYTES) return toast(errorText('TOO_LARGE'), 'error');
      info.textContent = 'בודק את הקובץ…';
      const bytes = new Uint8Array(await file.arrayBuffer());
      try {
        await window.PDFLib.PDFDocument.load(bytes);
        const pdf = await openPdf(bytes);
        const pages = await pageSizes(pdf);
        Object.assign(st, { file, bytes, pdf, pages, fields: [] });
        if (!st.title) { st.title = file.name.replace(/\.pdf$/i, ''); title.value = st.title; }
        showInfo();
        toast('הקובץ נטען', 'ok');
      } catch (e) {
        info.textContent = '';
        const encrypted = /encrypt|password/i.test(String(e && (e.name + e.message)));
        toast(encrypted ? 'הקובץ מוגן או מוצפן. שמרו אותו מחדש כ-PDF רגיל (למשל דרך "הדפסה ל-PDF") ונסו שוב.' : 'לא הצלחנו לקרוא את הקובץ. ודאו שזה PDF תקין.', 'error');
      }
    }
    input.addEventListener('change', () => take(input.files[0]));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); });
    showInfo();
    clear(body).append(h('div', { class: 'panel stack', style: { maxWidth: '720px' } },
      drop, input, info,
      h('label', { class: 'field' }, h('span', { text: 'שם המסמך' }), title, h('span', { class: 'hint', text: 'כך יופיע לחותמים ובמיילים.' })),
      h('label', { class: 'field' }, h('span', { text: 'הודעה לחותמים (לא חובה)' }), msg),
      nav(null, () => {
        if (!st.bytes) return toast('צריך לבחור קובץ PDF', 'error');
        if (!st.title.trim()) { title.focus(); return toast('צריך לתת שם למסמך', 'error'); }
        st.step = 1; render();
      })));
  }

  // ---- 2. Signers ----
  function stepSigners() {
    const list = h('div');
    const draw = () => {
      clear(list);
      st.signers.forEach((s, i) => {
        const inp = (key, attrs) => { const el = h('input', attrs); el.value = s[key]; el.addEventListener('input', () => { s[key] = el.value; }); return el; };
        list.append(h('div', { class: 'signer-row' },
          avatar('', SIGNER_COLORS[i % SIGNER_COLORS.length], { label: String(i + 1) }),
          h('label', { class: 'field' }, h('span', { text: `חותם/ת ${i + 1}: שם מלא` }), inp('name', { type: 'text', maxlength: 100, autocomplete: 'off' })),
          h('label', { class: 'field em' }, h('span', { text: 'מייל' }), inp('email', { type: 'email', maxlength: 200, class: 'ltr', autocomplete: 'off', placeholder: 'name@example.com' })),
          h('label', { class: 'field ph' }, h('span', { text: 'טלפון (לוואטסאפ)' }), inp('phone', { type: 'tel', maxlength: 20, class: 'ltr', autocomplete: 'off', placeholder: '050-0000000' })),
          st.signers.length > 1 ? h('button', { class: 'btn ghost', type: 'button', 'aria-label': `הסרת ${s.name || 'החותם'}`, onclick: () => {
            st.signers.splice(i, 1);
            st.fields = st.fields.filter((f) => f.signer !== i).map((f) => ({ ...f, signer: f.signer > i ? f.signer - 1 : f.signer }));
            st.currentSigner = 0;
            draw();
          } }, icon('trash')) : h('span')));
      });
    };
    draw();
    clear(body).append(h('div', { class: 'panel stack', style: { maxWidth: '980px' } },
      h('p', { class: 'muted small', text: 'כל חותם יקבל קישור אישי משלו. מי שיש לו מייל יכול לקבל את הקישור ותזכורות אוטומטית; לטלפון שולחים בוואטסאפ בלחיצה.' }),
      list,
      st.signers.length < 25 ? h('button', { class: 'btn secondary', type: 'button', onclick: () => { st.signers.push({ name: '', email: '', phone: '' }); draw(); } }, icon('plus'), 'הוספת חותם') : null,
      nav(() => { st.step = 0; render(); }, () => {
        for (const s of st.signers) { s.name = s.name.trim(); s.email = s.email.trim(); s.phone = s.phone.trim(); }
        if (st.signers.some((s) => !s.name)) return toast('צריך למלא שם לכל חותם', 'error');
        const badMail = st.signers.find((s) => s.email && !isEmail(s.email));
        if (badMail) return toast(`כתובת המייל של ${badMail.name} לא תקינה`, 'error');
        st.step = 2; render();
      })));
  }

  // ---- 3. Fields ----
  function stepFields() {
    const holder = h('div');
    const addPage = async () => {
      const need = st.signers.map((s, i) => ({ index: i, name: s.name })).filter((s) => !st.fields.some((f) => f.signer === s.index));
      const who = need.length ? need : st.signers.map((s, i) => ({ index: i, name: s.name }));
      await appendPages(who);
      mount();
    };
    const mount = () => { if (editor) editor.destroy(); editor = renderEditor(holder, st, { onAddSignaturePage: addPage }); };
    clear(body).append(
      h('p', { class: 'muted small', style: { marginBottom: '1rem' }, text: 'בוחרים חותם, בוחרים סוג שדה, ולוחצים במקום המתאים במסמך. מי שלא יסומנו לו שדות יקבל אוטומטית מקום בדף חתימות בסוף המסמך.' }),
      holder,
      nav(() => { st.step = 1; render(); }, () => { st.step = 3; render(); }));
    mount();
  }

  async function appendPages(who) {
    try {
      const r = await appendSignaturePages(st.bytes, st.title, who);
      st.bytes = r.bytes;
      st.pdf = await openPdf(st.bytes);
      st.pages = await pageSizes(st.pdf);
      st.fields.push(...r.fields.map((f) => ({ ...f, lid: newLid() })));
      toast('נוסף דף חתימות בסוף המסמך', 'ok');
    } catch (e) { toast('לא הצלחנו להוסיף דף חתימות לקובץ הזה.', 'error'); throw e; }
  }

  // ---- 4. Send ----
  function stepSend() {
    const send = h('input', { type: 'checkbox' });
    send.checked = st.sendEmails;
    send.addEventListener('change', () => { st.sendEmails = send.checked; });
    const rem = reminderSelect(st.reminderDays);
    rem.addEventListener('change', () => { st.reminderDays = Number(rem.value); });
    const cc = h('input', { type: 'text', class: 'ltr', placeholder: 'accounting@example.com, partner@example.com', maxlength: 600 });
    cc.value = st.ccEmails;
    cc.addEventListener('input', () => { st.ccEmails = cc.value; });
    const withEmail = st.signers.filter((s) => s.email).length;
    const missing = st.signers.filter((_, i) => !st.fields.some((f) => f.signer === i));
    const summary = h('ul', { class: 'stack-sm', style: { margin: 0, padding: 0, listStyle: 'none' } },
      st.signers.map((s, i) => {
        const fs = st.fields.filter((f) => f.signer === i);
        const kinds = [...new Set(fs.map((f) => FIELD_LABEL[f.type]))].join(', ');
        return h('li', { class: 'row', style: { gap: '.5rem' } }, avatar(s.name, SIGNER_COLORS[i % SIGNER_COLORS.length], { small: true }), h('strong', { text: s.name }),
          h('span', { class: 'muted', text: fs.length ? ` · ${fs.length} שדות (${kinds})` : ' · יקבל/תקבל מקום בדף חתימות אוטומטי' }));
      }));
    const btn = h('button', { class: 'btn big', type: 'button' }, icon('pen'), 'שליחה לחתימה');
    btn.addEventListener('click', async () => {
      const ccList = st.ccEmails.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
      const badCc = ccList.find((x) => !isEmail(x));
      if (badCc) return toast(`הכתובת ${badCc} לא תקינה`, 'error');
      if (ccList.length > 5) return toast('אפשר עד 5 כתובות נוספות', 'error');
      btn.disabled = true;
      try {
        if (missing.length) await appendPages(missing.map((s) => ({ index: st.signers.indexOf(s), name: s.name })));
        clear(body).append(h('div', { class: 'panel' }, spinner('מעלה את המסמך ושולח…')));
        const r = await api('admin.createEnvelope', {
          title: st.title.trim(), message: st.message.trim(), pdfB64: bytesToB64(st.bytes), pages: st.pages,
          signers: st.signers.map(({ name, email, phone }) => ({ name, email, phone })),
          fields: st.fields.map(({ signer, type, page, x, y, w, h: hh, required }) => ({ signer, type, page, x, y, w, h: hh, required })),
          sendEmails: st.sendEmails, reminderDays: st.reminderDays, ccEmails: ccList, appUrl: APP_URL,
        });
        const failed = r.envelope.signers.filter((s) => s.emailError);
        if (failed.length) toast(failed.some((s) => s.emailError === 'QUOTA') ? errorText('QUOTA') : 'חלק מהמיילים לא נשלחו. אפשר לשלוח שוב ממסך המסמך.', 'error');
        sessionStorage.setItem('esign.created', r.envelope.id);
        go('#/env/' + r.envelope.id);
      } catch (e) {
        onError(e);
        render();
      }
    });
    clear(body).append(h('div', { class: 'panel stack', style: { maxWidth: '760px' } },
      h('h2', { text: st.title }),
      h('p', { class: 'small muted', text: `${st.pages.length} עמודים · ${st.signers.length} חותמים` }),
      summary,
      h('hr', { style: { border: 0, borderTop: '1px solid var(--line)', width: '100%' } }),
      h('label', { class: 'check' }, send, h('span', { text: withEmail > 1 ? `לשלוח את הקישור במייל ל-${withEmail} החותמים שיש להם כתובת` : withEmail === 1 ? 'לשלוח את הקישור במייל לחותם שיש לו כתובת' : 'לשלוח במייל (לאף חותם אין כתובת מייל)' })),
      h('label', { class: 'field' }, h('span', { text: 'תזכורות אוטומטיות במייל למי שלא חתם' }), rem),
      h('label', { class: 'field' }, h('span', { text: 'לשלוח את המסמך החתום גם אל (לא חובה)' }), cc,
        h('span', { class: 'hint' }, 'המסמך החתום נשלח תמיד אל ', h('span', { class: 'ltr', text: settings.notifyEmail }), '. אפשר להוסיף עד 5 כתובות, מופרדות בפסיק.')),
      h('div', { class: 'row', style: { marginTop: '.5rem' } }, btn, h('button', { class: 'btn secondary', type: 'button', text: 'חזרה', onclick: () => { st.step = 2; render(); } }))));
  }

  render();
}
