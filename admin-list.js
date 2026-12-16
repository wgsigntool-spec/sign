// All requests: search, filter by status and topic, quick actions per row (remind, cancel, delete).
import { api } from './api.js?v=db1bbd0a';
import { h, clear, spinner, avatar, toast } from './util.js?v=db1bbd0a';
import { fmtDateTime, errorText } from './format.js?v=db1bbd0a';
import { icon } from './icons.js?v=db1bbd0a';
import { confirmModal } from './modal.js?v=db1bbd0a';
import { APP_URL } from './config.js?v=db1bbd0a';
import { STATUS, pill, onError, onLeave, SIGNER_COLORS } from './admin-common.js?v=db1bbd0a';

const FILTERS = [['all', 'הכול'], ['pending', 'ממתינים'], ['completed', 'נחתמו'], ['other', 'בוטלו או סורבו']];
const STATUS_MATCH = {
  all: () => true,
  pending: (e) => ['pending', 'completing'].includes(e.status),
  completed: (e) => e.status === 'completed',
  other: (e) => ['declined', 'cancelled', 'failed'].includes(e.status),
};
const memo = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch {} return null; };

export async function renderList(main) {
  clear(main).append(spinner());
  let data;
  try { data = await api('admin.list'); } catch (e) { clear(main); return onError(e); }
  let filter = memo('esign.filter') || 'all';
  let topic = memo('esign.topic') || '';
  let query = '';
  const listBox = h('div');
  const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'סינון לפי מצב' });
  const topicSel = h('select', { class: 'input topic-select', 'aria-label': 'סינון לפי נושא' });
  const search = h('input', { class: 'input', type: 'search', placeholder: 'חיפוש לפי שם מסמך או חותם', 'aria-label': 'חיפוש' });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); draw(); });
  topicSel.addEventListener('change', () => { topic = topicSel.value; memo('esign.topic', topic); draw(); });

  const reload = async () => { try { data = await api('admin.list'); draw(); } catch (e) { onError(e); } };
  const act = async (fn) => { try { await fn(); await reload(); } catch (e) { onError(e); } };

  function rowActions(e) {
    const acts = [];
    const waiting = e.signers.filter((s) => s.status === 'pending' || s.status === 'opened');
    if (e.status === 'pending' && waiting.length) {
      acts.push(h('button', { class: 'btn ghost sm', type: 'button', title: 'תזכורת במייל לכל מי שלא חתם', onclick: () => act(async () => {
        const r = await api('admin.remindAll', { id: e.id, appUrl: APP_URL });
        toast(r.sent ? `נשלחו ${r.sent} תזכורות` + (r.noEmail ? ` · ל-${r.noEmail} אין מייל, אפשר לשלוח להם בוואטסאפ מתוך הבקשה` : '') : 'לאף אחד מהממתינים אין מייל. אפשר לשלוח בוואטסאפ מתוך הבקשה.', r.sent ? 'ok' : 'info');
      }) }, icon('bell'), h('span', { text: 'תזכורת' })));
    }
    if (['pending', 'declined'].includes(e.status)) {
      acts.push(h('button', { class: 'btn ghost sm', type: 'button', title: 'ביטול הבקשה', onclick: async () => {
        if (await confirmModal('ביטול הבקשה', `"${e.title}": הקישורים יפסיקו לעבוד ואי אפשר יהיה לחתום. הבקשה תישאר ברשימה.`, 'ביטול הבקשה', 'danger')) act(async () => { await api('admin.cancel', { id: e.id }); toast('הבקשה בוטלה', 'ok'); });
      } }, icon('ban'), h('span', { text: 'ביטול' })));
    }
    acts.push(h('button', { class: 'btn ghost sm danger-text', type: 'button', title: 'מחיקה', onclick: async () => {
      if (await confirmModal('מחיקת הבקשה', `"${e.title}" והקבצים שלה יועברו לאשפה ב-Google Drive, והקישורים יפסיקו לעבוד.`, 'מחיקה', 'danger')) act(async () => { await api('admin.remove', { id: e.id }); toast('הבקשה נמחקה', 'ok'); });
    } }, icon('trash'), h('span', { text: 'מחיקה' })));
    return h('div', { class: 'acts' }, acts);
  }

  function row(e) {
    const signed = e.signers.filter((s) => s.status === 'signed').length;
    const waiting = e.signers.filter((s) => s.status !== 'signed' && s.status !== 'declined' && s.status !== 'waiting').map((s) => s.name);
    const fill = h('i');
    fill.style.width = (signed / e.signers.length) * 100 + '%';
    return h('div', { class: 'env-row' },
      h('a', { class: 'cover', href: '#/env/' + e.id, 'aria-label': e.title }),
      h('span', { class: 'ico' }, icon('doc')),
      h('div', { class: 'stack-sm main' },
        h('div', { class: 'row', style: { gap: '.5rem' } }, h('span', { class: 't', text: e.title }), e.category ? h('span', { class: 'chip-tag' }, icon('tag'), e.category) : null),
        h('div', { class: 'who' },
          h('span', { class: 'avatars' }, e.signers.slice(0, 8).map((s, i) => avatar(s.name, SIGNER_COLORS[i % SIGNER_COLORS.length], { small: true, status: s.status })),
            e.signers.length > 8 ? h('span', { class: 'avatar sm more', text: '+' + (e.signers.length - 8) }) : null),
          h('span', { text: fmtDateTime(e.createdAt) }),
          e.status === 'pending' && waiting.length ? h('span', { class: 'waiting', text: '· ממתינים ל' + (waiting.length > 3 ? waiting.slice(0, 3).join(', ') + ` ועוד ${waiting.length - 3}` : waiting.join(', ')) }) : null)),
      h('div', { class: 'prog' }, h('span', { text: `חתמו ${signed} מתוך ${e.signers.length}` }), h('div', { class: 'bar' }, fill)),
      pill(STATUS, e.status),
      rowActions(e));
  }

  function draw() {
    const topics = [...new Set(data.envelopes.map((e) => e.category).filter(Boolean))];
    if (topic && !topics.includes(topic)) topic = '';
    clear(topicSel).append(h('option', { value: '', text: 'כל הנושאים' }), ...topics.map((t) => {
      const o = h('option', { value: t, text: `${t} (${data.envelopes.filter((e) => e.category === t).length})` });
      if (t === topic) o.selected = true;
      return o;
    }));
    topicSel.hidden = !topics.length;
    const byTopicAndQuery = data.envelopes.filter((e) => (!topic || e.category === topic) &&
      (!query || (e.title + ' ' + (e.category || '') + ' ' + e.signers.map((s) => s.name).join(' ')).toLowerCase().includes(query)));
    clear(tabs);
    for (const [k, label] of FILTERS) {
      tabs.append(h('button', { role: 'tab', 'aria-selected': String(k === filter), onclick: () => { filter = k; memo('esign.filter', k); draw(); } },
        label, h('span', { class: 'n', text: String(byTopicAndQuery.filter(STATUS_MATCH[k]).length) })));
    }
    const rows = byTopicAndQuery.filter(STATUS_MATCH[filter]);
    clear(listBox);
    if (!data.envelopes.length) {
      listBox.append(h('div', { class: 'panel empty stack' }, h('div', { class: 'ico' }, icon('doc')), h('h2', { text: 'עוד אין מסמכים' }),
        h('p', { class: 'muted', text: 'מעלים PDF, מסמנים איפה כל אחד חותם, ושולחים קישור.' }),
        h('a', { class: 'btn', href: '#/new' }, icon('plus'), 'מסמך חדש לחתימה')));
      return;
    }
    if (!rows.length) { listBox.append(h('p', { class: 'muted panel', text: 'לא נמצאו מסמכים. נסו לשנות את הסינון או החיפוש.' })); return; }
    listBox.append(h('div', { class: 'env-list' }, rows.map(row)));
  }

  clear(main).append(
    h('div', { class: 'page-head' },
      h('div', { class: 'stack-sm' }, h('h1', { text: 'מסמכים לחתימה' }),
        h('p', { class: 'small muted', text: `נותרו היום ${data.mailQuota} שליחות מייל (מגבלה של Gmail).` })),
      h('span', { class: 'spacer' }),
      h('a', { class: 'btn', href: '#/new' }, icon('plus'), 'מסמך חדש')),
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search'), search), topicSel, tabs),
    listBox);
  draw();
  const t = setInterval(async () => {
    if (document.hidden || document.activeElement === search) return;
    try { data = await api('admin.list'); draw(); } catch {}
  }, 30000);
  onLeave(() => clearInterval(t));
}
