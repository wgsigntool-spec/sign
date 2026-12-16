// List of all envelopes with signing progress.
import { api } from './api.js';
import { h, clear, spinner } from './util.js';
import { fmtDateTime } from './format.js';
import { icon } from './icons.js';
import { STATUS, pill, onError, onLeave } from './admin-common.js';

const FILTERS = [['all', 'הכול'], ['pending', 'ממתינים'], ['completed', 'נחתמו'], ['other', 'בוטלו או סורבו']];

export async function renderList(main) {
  clear(main).append(spinner());
  let data;
  try { data = await api('admin.list'); } catch (e) { clear(main); return onError(e); }
  let filter = sessionStorage.getItem('esign.filter') || 'all';
  const listBox = h('div');
  const tabs = h('div', { class: 'row', role: 'tablist', 'aria-label': 'סינון' });
  const draw = () => {
    clear(tabs);
    for (const [k, label] of FILTERS) {
      tabs.append(h('button', { class: 'btn ' + (k === filter ? '' : 'secondary'), role: 'tab', 'aria-selected': String(k === filter), text: label,
        onclick: () => { filter = k; sessionStorage.setItem('esign.filter', k); draw(); } }));
    }
    const rows = data.envelopes.filter((e) => filter === 'all' || (filter === 'pending' ? ['pending', 'completing'].includes(e.status)
      : filter === 'completed' ? e.status === 'completed' : ['declined', 'cancelled', 'failed'].includes(e.status)));
    clear(listBox);
    if (!data.envelopes.length) {
      listBox.append(h('div', { class: 'panel empty stack' }, icon('doc'), h('h2', { text: 'עוד אין מסמכים' }),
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
    tabs, h('div', { style: { height: '1rem' } }), listBox);
  draw();
  const t = setInterval(async () => {
    if (document.hidden) return;
    try { data = await api('admin.list'); draw(); } catch {}
  }, 30000);
  onLeave(() => clearInterval(t));
}

function row(e) {
  const signed = e.signers.filter((s) => s.status === 'signed').length;
  const dots = h('span', { class: 'progress-dots', 'aria-hidden': 'true' }, e.signers.map((s) => h('i', { class: s.status === 'signed' ? 'on' : s.status === 'declined' ? 'no' : '' })));
  const waiting = e.signers.filter((s) => s.status !== 'signed').map((s) => s.name);
  return h('a', { class: 'env-row', href: '#/env/' + e.id },
    h('div', { class: 'stack-sm' },
      h('div', { class: 't', text: e.title }),
      h('div', { class: 'who' }, dots, h('span', { text: `חתמו ${signed} מתוך ${e.signers.length}` }),
        e.status === 'pending' && waiting.length ? h('span', { text: '· ממתינים ל: ' + waiting.join(', ') }) : null)),
    h('span', { class: 'small muted', text: fmtDateTime(e.createdAt) }),
    pill(STATUS, e.status));
}
