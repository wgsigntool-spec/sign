import { t, lang as uiLang, personLangSelect } from './i18n.js?v=b890d5f6';
// New signing request in four steps: document, signers, fields, sending.
// Signers have a stable local key and a role: regular, also (regular + final release signature) or only (final only).
// Fields point at a person by key + fin (final signature or not); the editor gets a flat "people" list and indexes.
import { api } from './api.js?v=b890d5f6';
import { h, clear, toast, bytesToB64, spinner, avatar } from './util.js?v=b890d5f6';
import { errorText } from './format.js?v=b890d5f6';
import { icon } from './icons.js?v=b890d5f6';
import { promptModal, modal } from './modal.js?v=b890d5f6';
import { openPdf, pageSizes } from './pdfview.js?v=b890d5f6';
import { APP_URL } from './config.js?v=b890d5f6';
import { SIGNER_COLORS, FIELD_LABEL, onError, go, onLeave, reminderSelect, me } from './admin-common.js?v=b890d5f6';
import { renderEditor, newLid } from './admin-editor.js?v=b890d5f6';
import { appendSignaturePages } from './admin-sigpage.js?v=b890d5f6';
import { detectSignatureBoxes, normName } from './admin-detect.js?v=b890d5f6';
import { contactNameField } from './admin-contactfield.js?v=b890d5f6';
import { labelFields } from './admin-labels.js?v=b890d5f6';
import { shareEditor } from './admin-share.js?v=b890d5f6';

const MAX_BYTES = 15 * 1024 * 1024;
const MAX_PEOPLE = 25;
const STEPS = [t("המסמך"), t("החותמים"), t("מיקום החתימות"), t("שליחה")];
const ROLES = [['regular', t("חותם/ת")], ['also', t("חותם/ת + חתימה סופית")], ['only', t("רק חתימה סופית")]];
const isEmail = (s) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);
let keySeq = 0;
const newKey = () => 'k' + (++keySeq);
const person = (o = {}) => ({ key: newKey(), name: '', email: '', phone: '', role: 'regular', lang: uiLang, ...o });

export async function renderWizard(main) {
  let settings = { defaultReminderDays: 2 };
  let dir = { contacts: [], groups: [], categories: [] };
  let colleagues = [];
  try {
    const [a, b, c] = await Promise.all([api('admin.getSettings'), api('admin.directory'), api('user.directory').catch(() => ({ users: [] }))]);
    settings = a.settings;
    dir = b;
    colleagues = c.users;
  } catch (e) { return onError(e); }
  const st = {
    step: 0, file: null, bytes: null, pdf: null, pages: [], title: '', message: '', category: '', project: '',
    signers: [person()], fields: [], currentSigner: 0,
    sendEmails: true, reminderDays: settings.defaultReminderDays ?? 2, ccEmails: '',
    groupId: null, templateApplied: false, placement: 'free', shares: [],
  };
  const keyByName = (name) => { const sg = st.signers.find((x) => normName(x.name) && normName(x.name) === normName(name)); return sg ? sg.key : null; };
  const byKey = (k) => st.signers.find((x) => x.key === k);
  const contactByName = (name) => dir.contacts.find((c) => normName(c.name) === normName(name));
  const peopleCount = () => st.signers.reduce((n, x) => n + (x.role === 'also' ? 2 : 1), 0);
  // Flat list for the editor and for sending: one entry per signature round a person takes part in.
  const people = () => st.signers.flatMap((x) => {
    const reg = { key: x.key, fin: false, name: x.name, label: x.name };
    const fin = { key: x.key, fin: true, name: x.name, label: t("{0} · חתימה סופית", x.name) };
    return x.role === 'only' ? [fin] : x.role === 'also' ? [reg, fin] : [reg];
  });
  const setRole = (sg, role) => {
    if (role !== 'regular') st.signers.forEach((x) => { if (x !== sg && x.role !== 'regular') setRole(x, 'regular'); });
    sg.role = role;
    for (const f of st.fields) if (f.key === sg.key) f.fin = role === 'only' ? true : role === 'regular' ? false : f.fin;
  };
  let editor = null;
  let editorPeople = null;
  const syncFromEditor = () => {
    if (!editorPeople) return;
    for (const f of st.fields) {
      const p = f.signer != null ? editorPeople[f.signer] : null;
      f.key = p ? p.key : null;
      f.fin = p ? p.fin : false;
      delete f.signer;
    }
    editorPeople = null;
  };
  onLeave(() => editor && editor.destroy());
  const body = h('div');
  const stepsEl = h('ol', { class: 'steps' });
  clear(main).append(h('div', { class: 'page-head' }, h('h1', { text: t("מסמך חדש לחתימה") })), stepsEl, body);

  function render() {
    syncFromEditor();
    if (editor) { editor.destroy(); editor = null; }
    clear(stepsEl);
    STEPS.forEach((x, i) => stepsEl.append(h('li', { class: i < st.step ? 'done' : '', 'aria-current': i === st.step ? 'step' : null }, h('b', { text: String(i + 1) }), x)));
    [stepDoc, stepSigners, stepFields, stepSend][st.step]();
    window.scrollTo(0, 0);
  }
  const nav = (back, next, nextLabel = t("המשך")) => h('div', { class: 'row', style: { marginTop: '1.25rem' } },
    next ? h('button', { class: 'btn', type: 'button', onclick: next, text: nextLabel }) : null,
    back ? h('button', { class: 'btn secondary', type: 'button', onclick: back, text: t("חזרה") }) : null);

  // ---- 1. Document ----
  function stepDoc() {
    const input = h('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true });
    const info = h('p', { class: 'small', 'aria-live': 'polite' });
    const drop = h('div', { class: 'drop stack-sm', role: 'button', tabindex: 0, onclick: () => input.click(), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } } },
      icon('upload'), h('p', {}, h('strong', { text: st.file ? t("החלפת הקובץ") : t("בחירת קובץ PDF") })), h('p', { class: 'small muted', text: t("או גרירה של הקובץ לכאן · עד 15MB") }));
    const title = h('input', { type: 'text', maxlength: 200, required: true });
    title.value = st.title;
    title.addEventListener('input', () => { st.title = title.value; });
    const labels = labelFields(st, dir);
    const msg = h('textarea', { maxlength: 2000, placeholder: t("למשל: שלום, מצורף ההסכם לחתימה. תודה!") });
    msg.value = st.message;
    msg.addEventListener('input', () => { st.message = msg.value; });
    const showInfo = () => { info.textContent = st.file ? t("{0} · {1} עמודים", st.file.name, st.pages.length) : ''; };
    async function take(file) {
      if (!file) return;
      if (file.size > MAX_BYTES) return toast(errorText('TOO_LARGE'), 'error');
      info.textContent = t("בודק את הקובץ…");
      const bytes = new Uint8Array(await file.arrayBuffer());
      try {
        await window.PDFLib.PDFDocument.load(bytes);
        const pdf = await openPdf(bytes);
        const pages = await pageSizes(pdf);
        Object.assign(st, { file, bytes, pdf, pages, fields: [] });
        if (!st.title) { st.title = file.name.replace(/\.pdf$/i, ''); title.value = st.title; }
        showInfo();
        toast(t("הקובץ נטען"), 'ok');
      } catch (e) {
        info.textContent = '';
        const encrypted = /encrypt|password/i.test(String(e && (e.name + e.message)));
        toast(encrypted ? t("הקובץ מוגן או מוצפן. שמרו אותו מחדש כ-PDF רגיל (למשל דרך \"הדפסה ל-PDF\") ונסו שוב.") : t("לא הצלחנו לקרוא את הקובץ. ודאו שזה PDF תקין."), 'error');
      }
    }
    input.addEventListener('change', () => take(input.files[0]));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files[0]); });
    showInfo();
    clear(body).append(h('div', { class: 'panel stack', style: { maxWidth: '720px' } },
      drop, input, info,
      h('label', { class: 'field' }, h('span', { text: t("שם המסמך") }), title, h('span', { class: 'hint', text: t("כך יופיע לחותמים ובמיילים.") })),
      h('div', { class: 'grid-2' }, labels.project, labels.category),
      h('label', { class: 'field' }, h('span', { text: t("הודעה לחותמים (לא חובה)") }), msg),
      nav(null, () => {
        if (!st.bytes) return toast(t("צריך לבחור קובץ PDF"), 'error');
        if (!st.title.trim()) { title.focus(); return toast(t("צריך לתת שם למסמך"), 'error'); }
        st.step = 1; render();
      })));
  }

  // ---- 2. Signers ----
  function stepSigners() {
    const list = h('div');
    const nameField = (sg, i, redraw) => contactNameField({
      person: sg, label: t("חותם/ת {0}: שם מלא", i + 1), contacts: () => dir.contacts,
      isTaken: (c) => st.signers.some((x) => x !== sg && normName(x.name) === normName(c.name)),
      onPick: () => redraw(),
    });
    const draw = () => {
      clear(list);
      st.signers.forEach((sg, i) => {
        const inp = (key, attrs) => { const el = h('input', attrs); el.value = sg[key]; el.addEventListener('input', () => { sg[key] = el.value; }); return el; };
        const role = h('select', { 'aria-label': t("תפקיד בחתימה") }, ROLES.map(([v, label]) => { const o = h('option', { value: v, text: label }); if (sg.role === v) o.selected = true; return o; }));
        role.addEventListener('change', () => {
          if (role.value === 'also' && peopleCount() >= MAX_PEOPLE) { role.value = sg.role; return toast(t("הגעתם למספר החותמים המרבי"), 'error'); }
          setRole(sg, role.value);
          draw();
        });
        list.append(h('div', { class: 'signer-row' + (sg.role !== 'regular' ? ' is-final' : '') },
          avatar('', SIGNER_COLORS[i % SIGNER_COLORS.length], { label: String(i + 1) }),
          nameField(sg, i, draw),
          h('label', { class: 'field em' }, h('span', { text: t("מייל") }), inp('email', { type: 'email', maxlength: 200, class: 'ltr', autocomplete: 'off', placeholder: 'name@example.com' })),
          h('label', { class: 'field ph' }, h('span', { text: t("טלפון (לוואטסאפ)") }), inp('phone', { type: 'tel', maxlength: 20, class: 'ltr', autocomplete: 'off', placeholder: '050-0000000' })),
          h('label', { class: 'field role' }, h('span', { text: t("תפקיד") }), role),
          h('label', { class: 'field lang' }, h('span', { text: t("שפה") }), personLangSelect(sg, t("השפה של {0}", sg.name || t("החותם")))),
          st.signers.length > 1 ? h('button', { class: 'btn ghost', type: 'button', 'aria-label': t("הסרת {0}", sg.name || t("החותם")), onclick: () => {
            st.signers.splice(i, 1);
            st.fields = st.fields.filter((f) => f.key !== sg.key);
            draw();
          } }, icon('trash')) : h('span')));
      });
    };
    const groupSel = h('select', { class: 'input', 'aria-label': t("בחירת קבוצה") },
      h('option', { value: '', text: dir.groups.length ? t("בחירת קבוצה…") : t("אין עדיין קבוצות") }),
      dir.groups.map((g) => { const o = h('option', { value: g.id, text: `${g.name} (${g.members.length})` + (g.template ? t(" · עם תבנית") : '') }); if (g.id === st.groupId) o.selected = true; return o; }));
    groupSel.disabled = !dir.groups.length;
    groupSel.addEventListener('change', () => {
      const g = dir.groups.find((x) => x.id === groupSel.value);
      if (!g) return;
      if (st.signers.every((x) => !x.name.trim())) st.signers = [];
      for (const m of g.members) {
        let sg = st.signers.find((x) => normName(x.name) === normName(m.name));
        if (!sg && peopleCount() < MAX_PEOPLE) { sg = person({ name: m.name, email: m.email || '', phone: m.phone || '', lang: m.lang || uiLang }); st.signers.push(sg); }
        if (sg && m.role && m.role !== 'regular') setRole(sg, m.role);
      }
      st.groupId = g.id;
      st.templateApplied = false;
      toast(t("נוספו חברי הקבוצה \"{0}\"", g.name) + (g.template ? t(". התבנית תוחל בשלב מיקום החתימות.") : ''), 'ok');
      draw();
    });
    const saveGroup = async () => {
      const members = st.signers.map((x) => ({ name: x.name.trim(), email: x.email.trim(), phone: x.phone.trim(), role: x.role, lang: x.lang })).filter((x) => x.name);
      if (!members.length) return toast(t("צריך לפחות חותם אחד עם שם"), 'error');
      const cur = dir.groups.find((x) => x.id === st.groupId);
      const name = await promptModal({ title: cur ? t("עדכון הקבוצה") : t("שמירה כקבוצה"), label: t("שם הקבוצה"), value: cur ? cur.name : '', maxlength: 80, okLabel: t("שמירה"), validate: (v) => (v ? '' : t("צריך לתת שם לקבוצה")) });
      if (name == null) return;
      try {
        const r = await api('admin.saveGroup', { group: { id: cur && cur.name === name ? cur.id : undefined, name, members, ...(cur && cur.name === name ? {} : { template: null }) } });
        st.groupId = r.group.id;
        dir = await api('admin.directory');
        toast(t("הקבוצה \"{0}\" נשמרה", name), 'ok');
        stepSigners();
      } catch (e) { onError(e); }
    };
    draw();
    clear(body).append(h('div', { class: 'panel stack', style: { maxWidth: '1060px' } },
      h('div', { class: 'signers-tools' }, icon('users'), groupSel, h('button', { class: 'btn secondary sm', type: 'button', onclick: saveGroup }, t("שמירת הרשימה כקבוצה"))),
      h('p', { class: 'muted small', text: t("מתחילים להקליד שם, ואנשי קשר שמורים יופיעו עם הפרטים שלהם. חותם/ת סופי/ת מקבל/ת את המסמך לחתימה אחרונה, לשחרור, אחרי שכל השאר חתמו.") }),
      list,
      peopleCount() < MAX_PEOPLE ? h('button', { class: 'btn secondary', type: 'button', onclick: () => { st.signers.push(person()); draw(); } }, icon('plus'), t("הוספת חותם")) : null,
      nav(() => { st.step = 0; render(); }, () => {
        for (const sg of st.signers) { sg.name = sg.name.trim().replace(/\s+/g, ' '); sg.email = sg.email.trim(); sg.phone = sg.phone.trim(); }
        if (st.signers.some((x) => !x.name)) return toast(t("צריך למלא שם לכל חותם"), 'error');
        if (!st.signers.some((x) => x.role !== 'only')) return toast(t("צריך לפחות חותם אחד בסבב הרגיל, לפני החתימה הסופית"), 'error');
        const badMail = st.signers.find((x) => x.email && !isEmail(x.email));
        if (badMail) return toast(t("כתובת המייל של {0} לא תקינה", badMail.name), 'error');
        st.step = 2; render();
      })));
  }

  // ---- 3. Fields ----
  function applyTemplate() {
    const group = dir.groups.find((g) => g.id === st.groupId);
    if (!group || !group.template || st.templateApplied || st.fields.length) return;
    let n = 0;
    for (const tf of group.template.fields) {
      const m = group.members[tf.member];
      const k = m ? keyByName(m.name) : null;
      if (!k || tf.page >= st.pages.length) continue;
      const sg = byKey(k);
      const fin = !!tf.fin && sg.role !== 'regular';
      st.fields.push({ lid: newLid(), key: k, fin: sg.role === 'only' ? true : fin, type: tf.type, page: tf.page, x: tf.x, y: tf.y, w: tf.w, h: tf.h, required: tf.required });
      n++;
    }
    st.templateApplied = true;
    if (n) toast(t("הוחלה התבנית של \"{0}\": {1} שדות", group.name, n) + (group.template.pages.length !== st.pages.length ? t(". שימו לב: מספר העמודים שונה מהתבנית.") : ''), 'ok');
  }

  function stepFields() {
    const holder = h('div');
    applyTemplate();
    const addPage = async () => {
      syncFromEditor();
      const pp = people();
      const need = pp.filter((p) => !st.fields.some((f) => f.key === p.key && !!f.fin === p.fin));
      await appendPages(need.length ? need : pp);
      mount();
    };
    const detectBtn = h('button', { type: 'button', class: 'btn wide', onclick: async () => { detectBtn.disabled = true; syncFromEditor(); try { await runDetect(); } finally { detectBtn.disabled = false; } mount(); } }, icon('wand'), t("זיהוי אוטומטי של משבצות"));
    const tplBtn = h('button', { type: 'button', class: 'btn secondary wide', onclick: () => { syncFromEditor(); mount(); saveTemplate(); } }, t("שמירת הסימון כתבנית לקבוצה"));
    const mount = () => {
      if (editor) { syncFromEditor(); editor.destroy(); }
      editorPeople = people();
      for (const f of st.fields) {
        const i = f.key == null ? -1 : editorPeople.findIndex((p) => p.key === f.key && p.fin === !!f.fin);
        f.signer = i >= 0 ? i : null;
      }
      editor = renderEditor(holder, st, { people: editorPeople, onAddSignaturePage: addPage, extraTools: [detectBtn, tplBtn] });
    };
    clear(body).append(
      h('p', { class: 'muted small', style: { marginBottom: '1rem' }, text: t("לוחצים \"זיהוי אוטומטי\", או בוחרים חותם וסוג שדה ולוחצים במקום המתאים במסמך. מי שלא יסומנו לו שדות יבחר בעצמו איפה לחתום, או יקבל דף חתימות בסוף.") }),
      holder,
      nav(() => { st.step = 1; render(); }, () => {
        syncFromEditor();
        const loose = st.fields.filter((f) => f.key == null);
        if (loose.length) { mount(); return toast(t("{0} משבצות עוד לא שויכו לחותם. לוחצים על משבצת אפורה ובוחרים חותם, או מוחקים אותה.", loose.length), 'error'); }
        st.step = 3; render();
      }));
    mount();
  }

  async function runDetect() {
    let found;
    try { found = await detectSignatureBoxes(st.pdf); } catch (e) { return toast(t("הזיהוי נכשל בקובץ הזה. אפשר לסמן ידנית."), 'error'); }
    const overlaps = (a, b) => a.page === b.page && Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) > 0.5 * Math.min(a.w * a.h, b.w * b.h);
    found = found.filter((b) => !st.fields.some((f) => overlaps(f, b)));
    if (!found.length) return toast(t("לא נמצאו משבצות חדשות שכתוב בהן \"חתימה\". ב-PDF סרוק צריך לסמן ידנית."), 'error');
    let fromContacts = 0;
    const unknown = new Map();
    const finFor = (k) => { const sg = byKey(k); return !!sg && sg.role === 'only'; };
    for (const b of found) {
      let k = b.name ? keyByName(b.name) : null;
      if (!k && b.name) {
        const c = contactByName(b.name);
        if (c && peopleCount() < MAX_PEOPLE) { const sg = person({ name: c.name, email: c.email || '', phone: c.phone || '' }); st.signers.push(sg); k = sg.key; fromContacts++; }
        else unknown.set(normName(b.name), b.name);
      }
      st.fields.push({ lid: newLid(), key: k, fin: k ? finFor(k) : false, detectedName: b.name, type: 'signature', page: b.page, x: b.x, y: b.y, w: b.w, h: b.h, required: true });
    }
    if (unknown.size) {
      const names = [...unknown.values()];
      const add = await modal({
        title: t("נמצאו שמות חדשים"),
        body: [h('p', { text: t("מתחת לחלק מהמשבצות כתובים שמות שעוד אינם ברשימת החותמים:") }), h('p', {}, h('strong', { text: names.join(', ') })),
          h('p', { class: 'small muted', text: t("אפשר להוסיף אותם עכשיו ולהשלים מייל או טלפון בשלב החותמים, או לשייך את המשבצות ידנית.") })],
        actions: [{ label: t("הוספת {0} חותמים", names.length), result: true }, { label: t("לא עכשיו"), kind: 'secondary', result: false }],
      });
      if (add) {
        for (const nm of names) if (peopleCount() < MAX_PEOPLE && !keyByName(nm)) st.signers.push(person({ name: nm }));
        for (const f of st.fields) if (!f.key && f.detectedName) { f.key = keyByName(f.detectedName); f.fin = f.key ? finFor(f.key) : false; }
      }
    }
    const loose = st.fields.filter((f) => !f.key).length;
    toast(t("נמצאו {0} משבצות", found.length) + (fromContacts ? t(", {0} חותמים נוספו מאנשי הקשר", fromContacts) : '') + (loose ? t(". {0} לא שויכו (מסומנות באפור)", loose) : t(". כולן שויכו.")), loose ? 'info' : 'ok');
  }

  async function saveTemplate() {
    if (!st.fields.length) return toast(t("אין עדיין שדות לשמור"), 'error');
    if (st.fields.some((f) => !f.key)) return toast(t("צריך לשייך קודם את כל המשבצות"), 'error');
    const cur = dir.groups.find((g) => g.id === st.groupId);
    const name = await promptModal({ title: t("שמירה כתבנית"), label: t("שם הקבוצה (רשימת החותמים ומיקומי החתימות)"), value: cur ? cur.name : st.title, maxlength: 80, okLabel: t("שמירה"), validate: (v) => (v ? '' : t("צריך לתת שם")) });
    if (name == null) return;
    const idx = (k) => st.signers.findIndex((x) => x.key === k);
    try {
      const r = await api('admin.saveGroup', { group: {
        id: cur && cur.name === name ? cur.id : undefined, name,
        members: st.signers.map(({ name: n, email, phone, role, lang: l }) => ({ name: n, email, phone, role, lang: l })),
        template: { pages: st.pages, fields: st.fields.map(({ key, fin, type, page, x, y, w, h: hh, required }) => ({ member: idx(key), fin: !!fin, type, page, x, y, w, h: hh, required })) },
      } });
      st.groupId = r.group.id;
      st.templateApplied = true;
      dir = await api('admin.directory');
      toast(t("התבנית נשמרה בקבוצה \"{0}\"", name), 'ok');
    } catch (e) { onError(e); }
  }

  async function appendPages(who) {
    try {
      const pp = people();
      const r = await appendSignaturePages(st.bytes, st.title, who.map((p) => ({ index: pp.findIndex((q) => q.key === p.key && q.fin === p.fin), name: p.label })));
      st.bytes = r.bytes;
      st.pdf = await openPdf(st.bytes);
      st.pages = await pageSizes(st.pdf);
      st.fields.push(...r.fields.map((f) => ({ ...f, key: pp[f.signer].key, fin: pp[f.signer].fin, signer: undefined, lid: newLid() })));
      toast(t("נוסף דף חתימות בסוף המסמך"), 'ok');
    } catch (e) { toast(t("לא הצלחנו להוסיף דף חתימות לקובץ הזה."), 'error'); throw e; }
  }

  // ---- 4. Send ----
  function stepSend() {
    const pp = people();
    const fieldsOf = (p) => st.fields.filter((f) => f.key === p.key && !!f.fin === p.fin);
    const send = h('input', { type: 'checkbox' });
    send.checked = st.sendEmails;
    send.addEventListener('change', () => { st.sendEmails = send.checked; });
    const rem = reminderSelect(st.reminderDays);
    rem.addEventListener('change', () => { st.reminderDays = Number(rem.value); });
    const withAudit = h('input', { type: 'checkbox' });
    withAudit.checked = !!st.includeAudit;
    withAudit.addEventListener('change', () => { st.includeAudit = withAudit.checked; });
    const toSigners = h('input', { type: 'checkbox' });
    toSigners.checked = st.copyToSigners ?? !!settings.copyToSigners;
    toSigners.addEventListener('change', () => { st.copyToSigners = toSigners.checked; });
    const cc = h('input', { type: 'text', class: 'ltr', placeholder: 'accounting@example.com, partner@example.com', maxlength: 600 });
    cc.value = st.ccEmails;
    cc.addEventListener('input', () => { st.ccEmails = cc.value; });
    const withEmail = st.signers.filter((x) => x.email).length;
    const noContact = st.signers.filter((x) => !x.email && !x.phone).map((x) => x.name);
    const missing = pp.filter((p) => !fieldsOf(p).length);
    const finalP = st.signers.find((x) => x.role !== 'regular');
    const summary = h('ul', { class: 'stack-sm', style: { margin: 0, padding: 0, listStyle: 'none' } },
      pp.map((p, i) => {
        const fs = fieldsOf(p);
        const kinds = [...new Set(fs.map((f) => FIELD_LABEL[f.type]))].join(', ');
        return h('li', { class: 'row', style: { gap: '.5rem' } }, avatar(p.name, SIGNER_COLORS[i % SIGNER_COLORS.length], { small: true }), h('strong', { text: p.label }),
          h('span', { class: 'muted', text: fs.length ? t(" · {0} שדות ({1})", fs.length, kinds) : t(" · יבחר/תבחר מקום לחתימה") }));
      }));
    const btn = h('button', { class: 'btn big', type: 'button' }, icon('pen'), t("שליחה לחתימה"));
    btn.addEventListener('click', async () => {
      const ccList = st.ccEmails.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
      const badCc = ccList.find((x) => !isEmail(x));
      if (badCc) return toast(t("הכתובת {0} לא תקינה", badCc), 'error');
      if (ccList.length > 5) return toast(t("אפשר עד 5 כתובות נוספות"), 'error');
      btn.disabled = true;
      try {
        if (missing.length && st.placement === 'page') await appendPages(missing);
        clear(body).append(h('div', { class: 'panel' }, spinner(t("מעלה את המסמך ושולח…"))));
        const list = people();
        const sgOf = (p) => byKey(p.key);
        const payloadSigners = list.map((p) => {
          const sg = sgOf(p);
          const out = { name: sg.name, email: sg.email, phone: sg.phone, lang: sg.lang || 'he' };
          if (p.fin) {
            out.role = 'final';
            if (sg.role === 'also') out.pairedWith = list.findIndex((q) => q.key === p.key && !q.fin);
          }
          return out;
        });
        const r = await api('admin.createEnvelope', {
          title: st.title.trim(), message: st.message.trim(), pdfB64: bytesToB64(st.bytes), pages: st.pages,
          signers: payloadSigners,
          fields: st.fields.map(({ key, fin, type, page, x, y, w, h: hh, required }) => ({ signer: list.findIndex((p) => p.key === key && p.fin === !!fin), type, page, x, y, w, h: hh, required })),
          sendEmails: st.sendEmails, reminderDays: st.reminderDays, ccEmails: ccList, appUrl: APP_URL, copyToSigners: toSigners.checked,
          category: st.category.trim(), project: st.project.trim(), freePlacement: st.placement === 'free', includeAudit: !!st.includeAudit, shares: st.shares,
        });
        const failed = r.envelope.signers.filter((x) => x.emailError);
        if (failed.length) toast(failed.some((x) => x.emailError === 'QUOTA') ? errorText('QUOTA') : t("חלק מהמיילים לא נשלחו. אפשר לשלוח שוב ממסך המסמך."), 'error');
        sessionStorage.setItem('esign.created', r.envelope.id);
        go('#/env/' + r.envelope.id);
      } catch (e) {
        onError(e);
        render();
      }
    });
    clear(body).append(h('div', { class: 'panel stack', style: { maxWidth: '760px' } },
      h('h2', { text: st.title }),
      h('p', { class: 'small muted', text: t("{0} עמודים · {1} חותמים", st.pages.length, st.signers.length) }),
      summary,
      finalP ? h('p', { class: 'notice', text: t("{0} מוגדר/ת כחותם/ת סופי/ת: יקבל/תקבל את המסמך לחתימה לשחרור אחרי שכל השאר יחתמו", finalP.name) + (finalP.role === 'also' ? t(", בנוסף לחתימה הרגילה.") : '.') }) : null,
      missing.length ? h('fieldset', { class: 'radio-list panel', style: { boxShadow: 'none' } },
        h('legend', { class: 'small', text: t("ל-{0} לא סומנו משבצות. איך הם יחתמו?", missing.length) }),
        ...[['free', t("כל אחד יבחר בעצמו איפה לחתום במסמך")], ['page', t("להוסיף דף חתימות בסוף המסמך")]].map(([v, label]) => {
          const r = h('input', { type: 'radio', name: 'placement', value: v });
          r.checked = st.placement === v;
          r.addEventListener('change', () => { st.placement = v; });
          return h('label', { class: 'check' }, r, h('span', { text: label }));
        })) : null,
      noContact.length ? h('p', { class: 'notice warn', text: t("ל{0} אין מייל או טלפון. אחרי השליחה אפשר להעתיק להם את הקישור, או לחזור לשלב החותמים ולהוסיף פרטים.", noContact.join(', ')) }) : null,
      h('hr', { style: { border: 0, borderTop: '1px solid var(--line)', width: '100%' } }),
      h('label', { class: 'check' }, send, h('span', { text: withEmail > 1 ? t("לשלוח את הקישור במייל ל-{0} החותמים שיש להם כתובת", withEmail) : withEmail === 1 ? t("לשלוח את הקישור במייל לחותם שיש לו כתובת") : t("לשלוח במייל (לאף חותם אין כתובת מייל)") })),
      h('label', { class: 'field' }, h('span', { text: t("תזכורות אוטומטיות במייל למי שלא חתם") }), rem),
      h('label', { class: 'field' }, h('span', { text: t("לשלוח את המסמך החתום גם אל (לא חובה)") }), cc,
        h('span', { class: 'hint' }, t("המסמך החתום נשלח אליך ("), h('span', { class: 'ltr', text: settings.notifyEmail }), t(") ולכתובות שתוסיף, עד 5, מופרדות בפסיק. אפשר לשנות גם במהלך הסבב."))),
      withEmail ? h('label', { class: 'check' }, toSigners, h('span', { text: t("לשלוח עותק של המסמך החתום גם לחותמים שיש להם מייל") })) : null,
      h('label', { class: 'check' }, withAudit, h('span', { text: t("לצרף למייל גם את דף אימות החתימות, כקובץ נפרד (הדף נשמר במערכת בכל מקרה)") })),
      colleagues.length > 1 ? h('div', { class: 'stack-sm', style: { marginTop: '.5rem' } }, h('strong', { text: t("שיתוף עם משתמשים נוספים (לא חובה)") }),
        shareEditor({ users: colleagues, ownerId: me.user && me.user.id, shares: st.shares, editable: true, onChange: () => {} })) : null,
      h('div', { class: 'row', style: { marginTop: '.5rem' } }, btn, h('button', { class: 'btn secondary', type: 'button', text: t("חזרה"), onclick: () => { st.step = 2; render(); } }))));
  }

  render();
}
