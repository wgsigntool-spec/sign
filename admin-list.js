// List of all envelopes with signing progress.
import { api } from './api.js?v=6e388364';
import { h, clear, spinner, avatar } from './util.js?v=6e388364';
import { fmtDateTime } from './format.js?v=6e388364';
import { icon } from './icons.js?v=6e388364';
import { STATUS, pill, onError, onLeave, SIGNER_COLORS } from './admin-common.js?v=6e388364';

const FILTERS = [['all', 'הכול'], ['pending', 'ממתינים'], ['completed', 'נחתמו'], ['other', 'בוטלו או סורבו']];

export async function renderList(main) {
  clear(main).append(spinner());
  let data;
  try { data = await api('admin.list'); } catch (e) { clear(main); return onError(e); }
  let filter = sessionStorage.getItem('esign.filter') || 'all';
  const listBox = h('div');
  const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'סינון' });
  const match = (e, k) => k === 'all' || (k === 'pending' ? ['pending', 'completing'].includes(e.status)
    : k === 'completed' ? e.status === 'completed' : ['declined', 'cancelled', 'failed'].includes(e.status));
  const draw = () => {
    clear(tabs);
    for (const [k, label] of FILTERS) {
      tabs.append(h('button', { role: 'tab', 'aria-selected': String(k === filter),
        onclick: () => { filter = k; sessionStorage.setItem('esign.filter', k); draw(); } }, label, h('span', { class: 'n', text: String(data.envelopes.filter((e) => match(e, k)).length) })));
    }
    const rows = data.envelopes.filter((e) => match(e, filter));
    clear(listBox);
    if (!data.envelopes.length) {
      listBox.append(h('div', { class: 'panel empty stack' }, h('div', { class: 'ico' }, icon('doc')), h('h2', { text: 'עוד אין מסמכים' }),
        h('p', { class: 'muted', text: 'מעלים PDF, מסמנים איפה כל אחד חותם, ושולחים קישור.' }),
        h('a', { class: 'btn', href: '#/new' }, icon('plus'), 'מסמך חדש לחתימה')));
      return;
    }
    if (!rows.length) { listBox.append(h('p', { class: 'muted panel', text: 'אין מסמכים בסינון הזה.' })); return; }
    listBox.append(h('div', { class: 'env-list' }, rows.map(row)));
  };
  clear(main).append(
    h('div', { class: 'page-head' },
      h('div', { class: 'stack-sm' }, h('h1', { text: 'מסמכים לחתימה' }),
        h('p', { class: 'small muted', text: `נותרו היום ${data.mailQuota} שליחות מייל (מגבלה של Gmail).` })),
      h('span', { class: 'spacer' }),
      h('a', { class: 'btn', href: '#/new' }, icon('plus'), 'מסמך חדש')),
    tabs, h('div', { style: { height: '1.1rem' } }), listBox);
  draw();
  const t = setInterval(async () => {
    if (document.hidden) return;
    try { data = await api('admin.list'); draw(); } catch {}
  }, 30000);
  onLeave(() => clearInterval(t));
}

function row(e) {
  const signed = e.signers.filter((s) => s.status === 'signed').length;
  const waiting = e.signers.filter((s) => s.status !== 'signed' && s.status !== 'declined').map((s) => s.name);
  const fill = h('i');
  fill.style.width = (signed / e.signers.length) * 100 + '%';
  return h('a', { class: 'env-row', href: '#/env/' + e.id },
    h('span', { class: 'ico' }, icon('doc')),
    h('div', { class: 'stack-sm' },
      h('div', { class: 't', text: e.title }),
      h('div', { class: 'who' },
        h('span', { class: 'avatars' }, e.signers.map((s, i) => avatar(s.name, SIGNER_COLORS[i % SIGNER_COLORS.length], { small: true, status: s.status }))),
        h('span', { text: fmtDateTime(e.createdAt) }),
        e.status === 'pending' && waiting.length ? h('span', { text: '· ממתינים ל' + waiting.join(', ') }) : null)),
    h('div', { class: 'prog' }, h('span', { text: `חתמו ${signed} מתוך ${e.signers.length}` }), h('div', { class: 'bar' }, fill)),
    pill(STATUS, e.status));
}
