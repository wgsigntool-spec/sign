import { t, lang as uiLang, personLangSelect } from './i18n.js?v=b890d5f6';
// Add signers to a request that is already in its round: who joins, then (optionally) where they sign.
import { api } from './api.js?v=b890d5f6';
import { h, clear, toast, spinner, avatar, b64ToBytes } from './util.js?v=b890d5f6';
import { icon } from './icons.js?v=b890d5f6';
import { openPdf, pageSizes } from './pdfview.js?v=b890d5f6';
import { APP_URL } from './config.js?v=b890d5f6';
import { SIGNER_COLORS, onError, go, onLeave } from './admin-common.js?v=b890d5f6';
import { renderEditor } from './admin-editor.js?v=b890d5f6';
import { contactNameField } from './admin-contactfield.js?v=b890d5f6';
import { normName } from './admin-detect.js?v=b890d5f6';

const MAX_SIGNERS = 25;
const isEmail = (s) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);

export async function renderAddSigners(main, id) {
  clear(main).append(spinner());
  let env, dir, pdf, pages;
  try {
    const [a, b, c] = await Promise.all([api('admin.get', { id }), api('admin.directory'), api('admin.getPdf', { id, which: 'original' })]);
    env = a.envelope;
    dir = b;
    pdf = await openPdf(b64ToBytes(c.pdfB64));
    pages = await pageSizes(pdf);
  } catch (e) { clear(main); return onError(e); }
  const back = () => go('#/env/' + id);
  const room = MAX_SIGNERS - env.signers.length;
  const head = h('div', { class: 'page-head' }, h('div', { class: 'stack-sm' },
    h('a', { href: '#/env/' + id, class: 'small', text: t("חזרה לבקשה") }),
    h('h1', { text: t("הוספת חותמים") }),
    h('p', { class: 'small muted', text: env.title })));
  if (env.status !== 'pending' || room < 1) {
    clear(main).append(head, h('div', { class: 'panel' }, h('p', { text: env.status !== 'pending' ? t("אפשר להוסיף חותמים רק לבקשה שעדיין בסבב חתימות.") : t("בבקשה כבר יש 25 חותמים, המספר המרבי.") })));
    return;
  }
  const st = { people: [{ name: '', email: '', phone: '', lang: uiLang }], fields: [], pdf, pages, currentSigner: 0, step: 0, send: true };
  let editor = null;
  onLeave(() => editor && editor.destroy());
  const body = h('div');
  clear(main).append(head, body);
  const taken = (name) => env.signers.some((s) => normName(s.name) === normName(name));

  function stepWho() {
    if (editor) { editor.destroy(); editor = null; }
    const list = h('div');
    const draw = () => {
      clear(list);
      st.people.forEach((p, i) => {
        const inp = (key, attrs) => { const el = h('input', attrs); el.value = p[key]; el.addEventListener('input', () => { p[key] = el.value; }); return el; };
        list.append(h('div', { class: 'signer-row add' },
          avatar('', SIGNER_COLORS[(env.signers.length + i) % SIGNER_COLORS.length], { label: String(env.signers.length + i + 1) }),
          contactNameField({ person: p, label: t("חותם/ת חדש/ה {0}: שם מלא", i + 1), contacts: () => dir.contacts,
            isTaken: (c) => taken(c.name) || st.people.some((x) => x !== p && normName(x.name) === normName(c.name)), onPick: draw }),
          h('label', { class: 'field em' }, h('span', { text: t("מייל") }), inp('email', { type: 'email', maxlength: 200, class: 'ltr', autocomplete: 'off', placeholder: 'name@example.com' })),
          h('label', { class: 'field ph' }, h('span', { text: t("טלפון (לוואטסאפ)") }), inp('phone', { type: 'tel', maxlength: 20, class: 'ltr', autocomplete: 'off', placeholder: '050-0000000' })),
          h('label', { class: 'field lang' }, h('span', { text: t("שפה") }), personLangSelect(p, t("השפה של {0}", p.name || t("החותם")))),
          st.people.length > 1 ? h('button', { class: 'btn ghost', type: 'button', 'aria-label': t("הסרת {0}", p.name || t("החותם")), onclick: () => {
            st.people.splice(i, 1);
            st.fields = st.fields.filter((f) => f.signer !== i).map((f) => ({ ...f, signer: f.signer > i ? f.signer - 1 : f.signer }));
            draw();
          } }, icon('trash')) : h('span')));
      });
    };
    draw();
    clear(body).append(h('div', { class: 'panel stack', style: { maxWidth: '980px' } },
      h('p', { class: 'muted small', text: t("כרגע {0} חותמים בבקשה. החדשים יקבלו קישור משלהם, וחתימות שכבר נאספו נשארות במקומן.", env.signers.length) }),
      list,
      st.people.length < room ? h('button', { class: 'btn secondary', type: 'button', onclick: () => { st.people.push({ name: '', email: '', phone: '', lang: uiLang }); draw(); } }, icon('plus'), t("עוד חותם")) : null,
      h('div', { class: 'row', style: { marginTop: '1rem' } },
        h('button', { class: 'btn', type: 'button', text: t("המשך: איפה הם חותמים"), onclick: () => {
          for (const p of st.people) { p.name = p.name.trim().replace(/\s+/g, ' '); p.email = p.email.trim(); p.phone = p.phone.trim(); }
          if (st.people.some((p) => !p.name)) return toast(t("צריך למלא שם לכל חותם"), 'error');
          const bad = st.people.find((p) => p.email && !isEmail(p.email));
          if (bad) return toast(t("כתובת המייל של {0} לא תקינה", bad.name), 'error');
          const dup = st.people.find((p) => taken(p.name));
          if (dup) return toast(t("{0} כבר ברשימת החותמים. כדי להחליף מישהו, משתמשים בכפתור \"החלפה\" במסך הבקשה.", dup.name), 'error');
          st.step = 1; stepWhere();
        } }),
        h('button', { class: 'btn secondary', type: 'button', text: t("ביטול"), onclick: back }))));
  }

  function stepWhere() {
    const holder = h('div');
    const owner = (sid) => (env.signers.find((s) => s.id === sid) || {}).name || '';
    const people = st.people.map((p) => ({ name: p.name, label: p.name, fin: false }));
    const send = h('input', { type: 'checkbox' });
    send.checked = st.send;
    send.addEventListener('change', () => { st.send = send.checked; });
    const withEmail = st.people.filter((p) => p.email).length;
    const btn = h('button', { class: 'btn big', type: 'button' }, icon('pen'), t("הוספה לבקשה"));
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      try {
        const r = await api('admin.addSigners', {
          id, appUrl: APP_URL, sendEmails: st.send && withEmail > 0,
          signers: st.people.map(({ name, email, phone, lang: l }) => ({ name, email, phone, lang: l })),
          fields: st.fields.map(({ signer, type, page, x, y, w, h: hh, required }) => ({ signer, type, page, x, y, w, h: hh, required })),
        });
        const failed = r.envelope.signers.filter((s) => s.emailError);
        toast(failed.length ? t("החותמים נוספו, אבל חלק מהמיילים לא נשלחו. אפשר לשלוח שוב מכרטיס החותם.") : st.people.length === 1 ? t("{0} נוסף/ה לבקשה", st.people[0].name) : t("נוספו {0} חותמים", st.people.length), failed.length ? 'error' : 'ok');
        back();
      } catch (e) { btn.disabled = false; onError(e); }
    });
    clear(body).append(
      h('p', { class: 'muted small', style: { marginBottom: '1rem' }, text: t("המשבצות האפורות שייכות לחותמים הקיימים. בוחרים חותם חדש וסוג שדה ולוחצים במסמך. מי שלא יסומנו לו משבצות יבחר בעצמו איפה לחתום.") }),
      holder,
      h('div', { class: 'panel stack', style: { maxWidth: '760px', marginTop: '1.25rem' } },
        withEmail ? h('label', { class: 'check' }, send, h('span', { text: withEmail > 1 ? t("לשלוח את הקישור במייל ל-{0} החותמים החדשים שיש להם כתובת", withEmail) : t("לשלוח את הקישור במייל לחותם החדש") })) : h('p', { class: 'small muted', text: t("לחותמים החדשים אין מייל. אחרי ההוספה אפשר להעתיק את הקישור או לשלוח בוואטסאפ מכרטיס החותם.") }),
        h('div', { class: 'row' }, btn, h('button', { class: 'btn secondary', type: 'button', text: t("חזרה"), onclick: () => { st.step = 0; stepWho(); } }))));
    editor = renderEditor(holder, st, {
      people, locked: env.fields.map((f) => ({ ...f, owner: owner(f.signerId).split(' ')[0] })),
    });
  }

  stepWho();
}
