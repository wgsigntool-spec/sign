import { t } from './i18n.js?v=b890d5f6';
// Project (top level) and sub-topic of a request: two text fields with suggestions from earlier requests.
// The sub-topic suggestions follow the chosen project.
import { h, clear } from './util.js?v=b890d5f6';

let seq = 0;
export function labelFields(st, dir) {
  const id = ++seq;
  const project = h('input', { type: 'text', maxlength: 80, list: `prj-list-${id}`, autocomplete: 'off', placeholder: t("למשל: מתקן אשקלון") });
  const category = h('input', { type: 'text', maxlength: 60, list: `cat-list-${id}`, autocomplete: 'off', placeholder: t("למשל: אישור הפעלה") });
  project.value = st.project || '';
  category.value = st.category || '';
  const prjList = h('datalist', { id: `prj-list-${id}` }, (dir.projects || []).map((p) => h('option', { value: p })));
  const catList = h('datalist', { id: `cat-list-${id}` });
  const fillCats = () => {
    const p = project.value.trim();
    const mine = (dir.topics || []).filter((x) => x.project === p).map((x) => x.category);
    const rest = (dir.categories || []).filter((c) => !mine.includes(c));
    clear(catList).append(...mine.concat(rest).map((c) => h('option', { value: c })));
  };
  project.addEventListener('input', () => { st.project = project.value; fillCats(); });
  category.addEventListener('input', () => { st.category = category.value; });
  fillCats();
  return {
    project: h('label', { class: 'field' }, h('span', { text: t("פרויקט (לא חובה)") }), project, prjList),
    category: h('label', { class: 'field' }, h('span', { text: t("תת-נושא (לא חובה)") }), category, catList, h('span', { class: 'hint', text: t("לסינון ברשימת המסמכים, למשל כל אישורי ההפעלה של פרויקט.") })),
  };
}

export const labelText = (e) => [e.project, e.category].filter(Boolean).join(' › ');
