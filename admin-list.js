import { t } from './i18n.js?v=bf5b4f53';
// All requests: search, filter by project, sub-topic and status, quick actions per row (remind, cancel, delete).
import { api } from './api.js?v=bf5b4f53';
import { h, clear, spinner, avatar, toast } from './util.js?v=bf5b4f53';
import { fmtDateTime, errorText } from './format.js?v=bf5b4f53';
import { icon } from './icons.js?v=bf5b4f53';
import { confirmModal } from './modal.js?v=bf5b4f53';
import { APP_URL } from './config.js?v=bf5b4f53';
import { STATUS, pill, onError, onLeave, SIGNER_COLORS, can } from './admin-common.js?v=bf5b4f53';

const FILTERS = [['all', t("הכול")], ['pending', t("ממתינים")], ['completed', t("נחתמו")], ['other', t("בוטלו או סורבו")]];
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
  let project = memo('esign.project') || '';
  let topic = memo('esign.topic') || '';
  let query = '';
  const NONE = '__none__';
  const listBox = h('div');
  const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': t("סינון לפי מצב") });
  const projectSel = h('select', { class: 'input filter-select', 'aria-label': t("סינון לפי פרויקט") });
  const topicSel = h('select', { class: 'input filter-select', 'aria-label': t("סינון לפי תת-נושא") });
  const search = h('input', { class: 'input', type: 'search', placeholder: t("חיפוש לפי שם מסמך, פרויקט או חותם"), 'aria-label': t("חיפוש") });
  const clearBtn = h('button', { class: 'btn ghost sm clear-filters', type: 'button', hidden: true, onclick: () => {
    project = ''; topic = ''; query = ''; filter = 'all'; search.value = '';
    memo('esign.project', ''); memo('esign.topic', ''); memo('esign.filter', 'all');
    draw();
  } }, t("ניקוי סינון"));
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); draw(); });
  projectSel.addEventListener('change', () => { project = projectSel.value; topic = ''; memo('esign.project', project); memo('esign.topic', ''); draw(); });
  topicSel.addEventListener('change', () => { topic = topicSel.value; memo('esign.topic', topic); draw(); });

  const reload = async () => { try { data = await api('admin.list'); draw(); } catch (e) { onError(e); } };
  const act = async (fn) => { try { await fn(); await reload(); } catch (e) { onError(e); } };

  function rowActions(e) {
    const acts = [];
    const waiting = e.signers.filter((s) => s.status === 'pending' || s.status === 'opened');
    const canEdit = can(e.access || 'full', 'edit');
    const canFull = can(e.access || 'full', 'full');
    if (e.status === 'pending' && waiting.length && canEdit) {
      acts.push(h('button', { class: 'btn ghost sm', type: 'button', title: t("תזכורת במייל לכל מי שלא חתם"), onclick: () => act(async () => {
        const r = await api('admin.remindAll', { id: e.id, appUrl: APP_URL });
        toast(r.sent ? t("נשלחו {0} תזכורות", r.sent) + (r.noEmail ? t(" · ל-{0} אין מייל, אפשר לשלוח להם בוואטסאפ מתוך הבקשה", r.noEmail) : '') : t("לאף אחד מהממתינים אין מייל. אפשר לשלוח בוואטסאפ מתוך הבקשה."), r.sent ? 'ok' : 'info');
      }) }, icon('bell'), h('span', { text: t("תזכורת") })));
    }
    if (['pending', 'declined'].includes(e.status) && canFull) {
      acts.push(h('button', { class: 'btn ghost sm', type: 'button', title: t("ביטול הבקשה"), onclick: async () => {
        if (await confirmModal(t("ביטול הבקשה"), t("\"{0}\": הקישורים יפסיקו לעבוד ואי אפשר יהיה לחתום. הבקשה תישאר ברשימה.", e.title), t("ביטול הבקשה"), 'danger')) act(async () => { await api('admin.cancel', { id: e.id }); toast(t("הבקשה בוטלה"), 'ok'); });
      } }, icon('ban'), h('span', { text: t("ביטול") })));
    }
    if (canFull) acts.push(h('button', { class: 'btn ghost sm danger-text', type: 'button', title: t("מחיקה"), onclick: async () => {
      if (await confirmModal(t("מחיקת הבקשה"), t("\"{0}\" והקבצים שלה יועברו לאשפה ב-Google Drive, והקישורים יפסיקו לעבוד.", e.title), t("מחיקה"), 'danger')) act(async () => { await api('admin.remove', { id: e.id }); toast(t("הבקשה נמחקה"), 'ok'); });
    } }, icon('trash'), h('span', { text: t("מחיקה") })));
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
        h('div', { class: 'row', style: { gap: '.4rem' } }, h('span', { class: 't', text: e.title }),
          e.project ? h('span', { class: 'chip-tag prj' }, icon('folder'), e.project) : null,
          e.category ? h('span', { class: 'chip-tag' }, icon('tag'), e.category) : null,
          e.mine === false && e.ownerName ? h('span', { class: 'chip-tag shared' }, icon('users'), e.ownerName) : null),
        h('div', { class: 'who' },
          h('span', { class: 'avatars' }, e.signers.slice(0, 8).map((s, i) => avatar(s.name, SIGNER_COLORS[i % SIGNER_COLORS.length], { small: true, status: s.status })),
            e.signers.length > 8 ? h('span', { class: 'avatar sm more', text: '+' + (e.signers.length - 8) }) : null),
          h('span', { text: fmtDateTime(e.createdAt) }),
          e.status === 'pending' && waiting.length ? h('span', { class: 'waiting', text: t("· ממתינים ל") + (waiting.length > 3 ? waiting.slice(0, 3).join(', ') + t(" ועוד {0}", waiting.length - 3) : waiting.join(', ')) }) : null)),
      h('div', { class: 'prog' }, h('span', { text: t("חתמו {0} מתוך {1}", signed, e.signers.length) }), h('div', { class: 'bar' }, fill)),
      pill(STATUS, e.status),
      rowActions(e));
  }

  function draw() {
    const all = data.envelopes;
    const fillSel = (sel, values, current, allLabel, noneLabel, countOf, noneCount) => {
      clear(sel).append(h('option', { value: '', text: allLabel }), ...values.map((v) => {
        const o = h('option', { value: v, text: `${v} (${countOf(v)})` });
        if (v === current) o.selected = true;
        return o;
      }));
      if (noneCount && values.length) {
        const o = h('option', { value: NONE, text: `${noneLabel} (${noneCount})` });
        if (current === NONE) o.selected = true;
        sel.append(o);
      }
    };
    const projects = [...new Set(all.map((e) => e.project).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he'));
    if (project && project !== NONE && !projects.includes(project)) project = '';
    fillSel(projectSel, projects, project, t("כל הפרויקטים"), t("ללא פרויקט"), (p) => all.filter((e) => e.project === p).length, all.filter((e) => !e.project).length);
    projectSel.hidden = !projects.length;
    const inProject = all.filter((e) => !project || (project === NONE ? !e.project : e.project === project));
    const topics = [...new Set(inProject.map((e) => e.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he'));
    if (topic && topic !== NONE && !topics.includes(topic)) topic = '';
    fillSel(topicSel, topics, topic, t("כל תתי-הנושאים"), t("ללא תת-נושא"), (x) => inProject.filter((e) => e.category === x).length, inProject.filter((e) => !e.category).length);
    topicSel.hidden = !topics.length;
    const byTopicAndQuery = inProject.filter((e) => (!topic || (topic === NONE ? !e.category : e.category === topic)) &&
      (!query || [e.title, e.project, e.category, ...e.signers.map((x) => x.name)].join(' ').toLowerCase().includes(query)));
    clearBtn.hidden = !(project || topic || query || filter !== 'all');
    clear(tabs);
    for (const [k, label] of FILTERS) {
      tabs.append(h('button', { role: 'tab', 'aria-selected': String(k === filter), onclick: () => { filter = k; memo('esign.filter', k); draw(); } },
        label, h('span', { class: 'n', text: String(byTopicAndQuery.filter(STATUS_MATCH[k]).length) })));
    }
    const rows = byTopicAndQuery.filter(STATUS_MATCH[filter]);
    clear(listBox);
    if (!data.envelopes.length) {
      listBox.append(h('div', { class: 'panel empty stack' }, h('div', { class: 'ico' }, icon('doc')), h('h2', { text: t("עוד אין מסמכים") }),
        h('p', { class: 'muted', text: t("מעלים PDF, מסמנים איפה כל אחד חותם, ושולחים קישור.") }),
        h('a', { class: 'btn', href: '#/new' }, icon('plus'), t("מסמך חדש לחתימה"))));
      return;
    }
    if (!rows.length) { listBox.append(h('p', { class: 'muted panel', text: t("לא נמצאו מסמכים. נסו לשנות את הסינון או החיפוש.") })); return; }
    listBox.append(h('div', { class: 'env-list' }, rows.map(row)));
  }

  clear(main).append(
    h('div', { class: 'page-head' },
      h('div', { class: 'stack-sm' }, h('h1', { text: t("מסמכים לחתימה") }),
        h('p', { class: 'small muted', text: t("נותרו היום {0} שליחות מייל (מגבלה של Gmail).", data.mailQuota) })),
      h('span', { class: 'spacer' }),
      h('a', { class: 'btn', href: '#/new' }, icon('plus'), t("מסמך חדש"))),
    h('div', { class: 'toolbar' }, h('div', { class: 'search' }, icon('search'), search), projectSel, topicSel, tabs, clearBtn),
    listBox);
  draw();
  const timer = setInterval(async () => {
    if (document.hidden || document.activeElement === search) return;
    try { data = await api('admin.list'); draw(); } catch {}
  }, 30000);
  onLeave(() => clearInterval(timer));
}
