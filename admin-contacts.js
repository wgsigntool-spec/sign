// Contacts and groups: everyone who ever signed is saved here; groups are reusable signer lists with an optional field template.
import { api } from './api.js?v=e24cfb50';
import { h, clear, spinner, avatar, toast } from './util.js?v=e24cfb50';
import { icon } from './icons.js?v=e24cfb50';
import { modal, confirmModal } from './modal.js?v=e24cfb50';
import { onError } from './admin-common.js?v=e24cfb50';
import { contactNameField } from './admin-contactfield.js?v=e24cfb50';
import { normName } from './admin-detect.js?v=e24cfb50';

const ROLES = [['regular', 'חותם/ת'], ['also', 'חותם/ת + חתימה סופית'], ['only', 'רק חתימה סופית']];
const ROLE_NOTE = { also: 'חותם/ת + חתימה סופית', only: 'חתימה סופית' };
const isEmail = (s) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);

export async function renderContacts(main) {
  clear(main).append(spinner());
  let dir;
  const load = async () => { dir = await api('admin.directory'); };
  try { await load(); } catch (e) { clear(main); return onError(e); }
  let query = '';
  const contactsBox = h('div', { class: 'c-list' });
  const groupsBox = h('div', { class: 'g-list stack-sm' });
  const search = h('input', { class: 'input', type: 'search', placeholder: 'חיפוש לפי שם, מייל או טלפון', 'aria-label': 'חיפוש אנשי קשר' });
  search.addEventListener('input', () => { query = normName(search.value); drawContacts(); });
  const act = async (fn, msg) => { try { await fn(); await load(); draw(); if (msg) toast(msg, 'ok'); } catch (e) { onError(e); } };

  function drawContacts() {
    clear(contactsBox);
    const rows = dir.contacts.filter((c) => !query || normName([c.name, c.email, c.phone].join(' ')).includes(query));
    if (!dir.contacts.length) { contactsBox.append(h('p', { class: 'muted', text: 'עוד אין אנשי קשר. כל מי שתוסיפו כחותם בבקשה יישמר כאן אוטומטית.' })); return; }
    if (!rows.length) { contactsBox.append(h('p', { class: 'muted', text: 'לא נמצאו אנשי קשר.' })); return; }
    rows.forEach((c) => {
      const groups = dir.groups.filter((g) => g.members.some((m) => m.contactId === c.id)).map((g) => g.name);
      contactsBox.append(h('div', { class: 'c-row' },
        avatar(c.name, '#0f62ae', { small: true }),
        h('div', { class: 'c-main' }, h('strong', { text: c.name }),
          h('span', { class: 'meta' }, c.email ? h('span', { class: 'ltr', text: c.email }) : null, c.phone ? h('span', { class: 'ltr', text: c.phone }) : null,
            !c.email && !c.phone ? h('span', { text: 'אין מייל או טלפון' }) : null),
          groups.length ? h('span', { class: 'meta' }, icon('users'), groups.join(', ')) : null),
        h('div', { class: 'acts' },
          h('button', { class: 'btn ghost sm', type: 'button', 'aria-label': `עריכת ${c.name}`, onclick: () => editContact(c) }, icon('pen'), h('span', { text: 'עריכה' })),
          h('button', { class: 'btn ghost sm danger-text', type: 'button', 'aria-label': `מחיקת ${c.name}`, onclick: async () => {
            if (await confirmModal('מחיקת איש קשר', `${c.name} יימחק/תימחק מאנשי הקשר` + (groups.length ? ' ומהקבוצות.' : '.') + ' בקשות קיימות לא ישתנו.', 'מחיקה', 'danger')) {
              act(async () => {
                for (const g of dir.groups.filter((x) => x.members.some((m) => m.contactId === c.id))) {
                  const keep = g.members.map((m, i) => ({ m, i })).filter(({ m }) => m.contactId !== c.id);
                  if (keep.length) await api('admin.saveGroup', { group: groupPayload(g, keep) });
                }
                await api('admin.removeContact', { id: c.id });
              }, `${c.name} נמחק/ה`);
            }
          } }, icon('trash'), h('span', { text: 'מחיקה' })))));
    });
  }

  function drawGroups() {
    clear(groupsBox);
    if (!dir.groups.length) {
      groupsBox.append(h('p', { class: 'muted', text: 'עוד אין קבוצות. אפשר ליצור כאן, או לשמור את רשימת החותמים כקבוצה מתוך "מסמך חדש".' }));
      return;
    }
    dir.groups.forEach((g) => {
      const fin = g.members.find((m) => m.role && m.role !== 'regular');
      groupsBox.append(h('div', { class: 'g-card' },
        h('div', { class: 'row' }, h('strong', { text: g.name }), h('span', { class: 'small muted', text: `${g.members.length} חברים` }), h('span', { class: 'spacer' }),
          h('button', { class: 'btn ghost sm', type: 'button', 'aria-label': `עריכת הקבוצה ${g.name}`, onclick: () => editGroup(g) }, icon('pen'), h('span', { text: 'עריכה' })),
          h('button', { class: 'btn ghost sm danger-text', type: 'button', 'aria-label': `מחיקת הקבוצה ${g.name}`, onclick: async () => {
            if (await confirmModal('מחיקת קבוצה', `הקבוצה "${g.name}" תימחק. אנשי הקשר נשארים.`, 'מחיקה', 'danger')) act(() => api('admin.removeGroup', { id: g.id }), 'הקבוצה נמחקה');
          } }, icon('trash'))),
        h('span', { class: 'avatars' }, g.members.slice(0, 10).map((m) => avatar(m.name, '#14a3b8', { small: true })), g.members.length > 10 ? h('span', { class: 'avatar sm more', text: '+' + (g.members.length - 10) }) : null),
        h('p', { class: 'small muted', text: g.members.map((m) => m.name).join(', ') }),
        h('div', { class: 'row', style: { gap: '.4rem' } },
          g.template ? h('span', { class: 'chip-tag' }, icon('pages'), `תבנית מיקומים: ${g.template.fields.length} משבצות`) : h('span', { class: 'small muted', text: 'בלי תבנית מיקומים' }),
          fin ? h('span', { class: 'badge-final', text: `${fin.name}: ${ROLE_NOTE[fin.role]}` }) : null,
          g.template ? h('button', { class: 'linkbtn small', type: 'button', text: 'מחיקת התבנית', onclick: async () => {
            if (await confirmModal('מחיקת תבנית', `מיקומי המשבצות של "${g.name}" יימחקו. רשימת החברים נשארת.`, 'מחיקה', 'danger')) act(() => api('admin.saveGroup', { group: { ...groupPayload(g, g.members.map((m, i) => ({ m, i }))), template: null } }), 'התבנית נמחקה');
          } }) : null)));
    });
  }

  function draw() { drawContacts(); drawGroups(); }

  async function editContact(c) {
    const p = { name: c ? c.name : '', email: c ? c.email : '', phone: c ? c.phone : '' };
    const field = (label, key, attrs) => { const el = h('input', attrs); el.value = p[key]; el.addEventListener('input', () => { p[key] = el.value; }); return h('label', { class: 'field' }, h('span', { text: label }), el); };
    const err = h('p', { class: 'small', style: { color: 'var(--bad)' }, 'aria-live': 'polite' });
    const ok = await modal({
      title: c ? 'עריכת איש קשר' : 'איש קשר חדש',
      body: [field('שם מלא', 'name', { type: 'text', maxlength: 100 }), field('מייל', 'email', { type: 'email', maxlength: 200, class: 'ltr', placeholder: 'name@example.com' }),
        field('טלפון (לוואטסאפ)', 'phone', { type: 'tel', maxlength: 20, class: 'ltr', placeholder: '050-0000000' }), err],
      actions: [{ label: 'שמירה', submit: true, value: () => {
        p.name = p.name.trim().replace(/\s+/g, ' '); p.email = p.email.trim(); p.phone = p.phone.trim();
        if (!p.name) { err.textContent = 'צריך למלא שם'; return undefined; }
        if (p.email && !isEmail(p.email)) { err.textContent = 'כתובת המייל לא תקינה'; return undefined; }
        if (dir.contacts.some((x) => x !== c && normName(x.name) === normName(p.name))) { err.textContent = 'כבר יש איש קשר בשם הזה'; return undefined; }
        return true;
      } }, { label: 'ביטול', kind: 'secondary', result: false }],
    });
    if (ok) act(() => api('admin.saveContact', { contact: { id: c ? c.id : undefined, ...p } }), 'איש הקשר נשמר');
  }

  // Members keep their template boxes when the list changes: indexes are remapped, removed members' boxes are dropped.
  function groupPayload(g, kept, roles) {
    const members = kept.map(({ m }, k) => ({ name: m.name, email: m.email || '', phone: m.phone || '', role: roles ? roles[k] : (m.role || 'regular') }));
    let template;
    if (g && g.template) {
      const newIndex = new Map(kept.map(({ i }, k) => [i, k]));
      const moved = g.template.fields.filter((f) => newIndex.has(f.member)).map((f) => ({ ...f, member: newIndex.get(f.member), fin: !!f.fin }));
      const hasFin = (k) => moved.some((f) => f.member === k && f.fin);
      const fields = moved.flatMap((f) => {
        const role = members[f.member].role;
        if (role === 'regular') return f.fin ? [] : [f];
        if (role === 'only') return f.fin ? [f] : hasFin(f.member) ? [] : [{ ...f, fin: true }];
        return [f];
      });
      template = fields.length ? { pages: g.template.pages, fields } : null;
    }
    return { id: g ? g.id : undefined, name: g ? g.name : '', members, ...(template !== undefined ? { template } : {}) };
  }

  async function editGroup(g) {
    const rows = g ? g.members.map((m, i) => ({ m: { ...m }, i, role: m.role || 'regular' })) : [];
    const name = h('input', { type: 'text', maxlength: 80 });
    name.value = g ? g.name : '';
    const list = h('div', { class: 'gm-list' });
    const draft = { name: '', email: '', phone: '' };
    const err = h('p', { class: 'small', style: { color: 'var(--bad)' }, 'aria-live': 'polite' });
    const addFrom = () => {
      const nm = draft.name.trim().replace(/\s+/g, ' ');
      if (!nm) return;
      if (rows.some((r) => normName(r.m.name) === normName(nm))) { err.textContent = `${nm} כבר בקבוצה`; return; }
      const c = dir.contacts.find((x) => normName(x.name) === normName(nm));
      rows.push({ m: c ? { name: c.name, email: c.email, phone: c.phone, contactId: c.id } : { name: nm, email: draft.email, phone: draft.phone }, i: -1, role: 'regular' });
      Object.assign(draft, { name: '', email: '', phone: '' });
      err.textContent = '';
      drawRows();
    };
    const adder = h('div', { class: 'gm-add' });
    const drawAdder = () => {
      clear(adder).append(
        contactNameField({ person: draft, label: 'הוספת חבר/ה', contacts: () => dir.contacts, isTaken: (c) => rows.some((r) => normName(r.m.name) === normName(c.name)), onPick: () => { addFrom(); drawAdder(); } }),
        h('button', { class: 'btn secondary sm', type: 'button', onclick: () => { addFrom(); drawAdder(); } }, icon('plus'), 'הוספה'));
    };
    function drawRows() {
      clear(list);
      if (!rows.length) list.append(h('p', { class: 'small muted', text: 'עוד אין חברים בקבוצה.' }));
      rows.forEach((r, k) => {
        const role = h('select', { class: 'input', 'aria-label': `תפקיד של ${r.m.name}` }, ROLES.map(([v, label]) => { const o = h('option', { value: v, text: label }); if (r.role === v) o.selected = true; return o; }));
        role.addEventListener('change', () => {
          if (role.value !== 'regular') rows.forEach((x) => { if (x !== r) x.role = 'regular'; });
          r.role = role.value;
          drawRows();
        });
        list.append(h('div', { class: 'gm-row' + (r.role !== 'regular' ? ' is-final' : '') },
          h('span', { class: 'n', text: `${k + 1}. ${r.m.name}` }), role,
          h('button', { class: 'btn ghost sm', type: 'button', 'aria-label': `הסרת ${r.m.name} מהקבוצה`, onclick: () => { rows.splice(k, 1); drawRows(); } }, icon('trash'))));
      });
    }
    drawRows();
    drawAdder();
    const ok = await modal({
      title: g ? `עריכת הקבוצה "${g.name}"` : 'קבוצה חדשה',
      className: 'wide',
      body: [h('label', { class: 'field' }, h('span', { text: 'שם הקבוצה' }), name), list, adder,
        g && g.template ? h('p', { class: 'xsmall muted', text: 'מי שיוסר מהקבוצה יוסר גם מתבנית המיקומים. חברים חדשים יקבלו מקום בשלב "מיקום החתימות".' }) : null, err],
      actions: [{ label: 'שמירה', submit: true, value: () => {
        if (draft.name.trim()) addFrom();
        if (!name.value.trim()) { err.textContent = 'צריך לתת שם לקבוצה'; return undefined; }
        if (!rows.length) { err.textContent = 'צריך לפחות חבר/ה אחד/ת'; return undefined; }
        if (!rows.some((r) => r.role !== 'only')) { err.textContent = 'צריך לפחות חותם/ת אחד/ת בסבב הרגיל'; return undefined; }
        return true;
      } }, { label: 'ביטול', kind: 'secondary', result: false }],
    });
    if (!ok) return;
    const payload = groupPayload(g, rows.map((r) => ({ m: r.m, i: r.i })), rows.map((r) => r.role));
    payload.name = name.value.trim();
    act(() => api('admin.saveGroup', { group: payload }), 'הקבוצה נשמרה');
  }

  clear(main).append(
    h('div', { class: 'page-head' }, h('div', { class: 'stack-sm' }, h('h1', { text: 'אנשי קשר וקבוצות' }),
      h('p', { class: 'small muted', text: 'כל מי שחותם בבקשה נשמר כאן. בבקשה חדשה מספיק להתחיל להקליד שם.' }))),
    h('div', { class: 'detail-grid' },
      h('section', { class: 'panel stack' },
        h('div', { class: 'row' }, h('h2', { text: 'אנשי קשר' }), h('span', { class: 'spacer' }), h('button', { class: 'btn secondary sm', type: 'button', onclick: () => editContact(null) }, icon('plus'), 'איש קשר חדש')),
        h('div', { class: 'search' }, icon('search'), search),
        contactsBox),
      h('section', { class: 'panel stack' },
        h('div', { class: 'row' }, h('h2', { text: 'קבוצות' }), h('span', { class: 'spacer' }), h('button', { class: 'btn secondary sm', type: 'button', onclick: () => editGroup(null) }, icon('plus'), 'קבוצה חדשה')),
        groupsBox)));
  draw();
}
