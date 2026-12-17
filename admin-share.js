// Who else can see a request: users with view / edit / full. Used when creating a request and on the request screen.
import { h, clear, avatar } from './util.js?v=e24cfb50';
import { icon } from './icons.js?v=e24cfb50';
import { LEVELS, LEVEL_NAME } from './admin-common.js?v=e24cfb50';

export const LEVEL_HELP = { view: 'רואה את המצב ומוריד/ה קבצים', edit: 'גם תזכורות, נמענים, נושא והחלפת חותמים', full: 'גם ביטול, מחיקה ושיתוף' };

// shares: [{ userId, level }] (changed in place). users: [{ id, name, email }]. Calls onChange() after every change.
export function shareEditor({ users, ownerId, shares, editable, onChange }) {
  const box = h('div', { class: 'stack-sm share-ed' });
  const nameOf = (id) => { const u = users.find((x) => x.id === id); return u ? u.name || u.email : 'משתמש/ת'; };
  const levelSelect = (value, label) => {
    const sel = h('select', { class: 'input level', 'aria-label': label }, LEVELS.map(([v, t]) => { const o = h('option', { value: v, text: t }); if (v === value) o.selected = true; return o; }));
    return sel;
  };
  const draw = () => {
    clear(box);
    if (!shares.length) box.append(h('p', { class: 'small muted', text: editable ? 'הבקשה לא משותפת עם אף אחד נוסף.' : 'לא משותפת עם אחרים.' }));
    shares.forEach((sh, i) => {
      const u = users.find((x) => x.id === sh.userId);
      box.append(h('div', { class: 'share-row' },
        avatar(nameOf(sh.userId), '#0f62ae', { small: true }),
        h('div', { class: 'c-main' }, h('strong', { text: nameOf(sh.userId) }), u ? h('span', { class: 'meta ltr', text: u.email }) : null),
        editable ? (() => { const sel = levelSelect(sh.level, `הרשאה של ${nameOf(sh.userId)}`); sel.addEventListener('change', () => { sh.level = sel.value; onChange(); }); return sel; })()
          : h('span', { class: 'pill', text: LEVEL_NAME[sh.level] }),
        editable ? h('button', { class: 'btn ghost sm', type: 'button', 'aria-label': `הסרת השיתוף עם ${nameOf(sh.userId)}`, onclick: () => { shares.splice(i, 1); onChange(); draw(); } }, icon('trash')) : null));
    });
    if (!editable) return;
    const free = users.filter((u) => u.id !== ownerId && !shares.some((s) => s.userId === u.id));
    if (!free.length) {
      if (!users.some((u) => u.id !== ownerId)) box.append(h('p', { class: 'small muted', text: 'אין עדיין משתמשים נוספים במערכת. מנהל המערכת מזמין אותם במסך "משתמשים".' }));
      return;
    }
    const who = h('select', { class: 'input', 'aria-label': 'שיתוף עם' }, h('option', { value: '', text: 'שיתוף עם…' }), free.map((u) => h('option', { value: u.id, text: `${u.name || u.email} (${u.email})` })));
    const lvl = levelSelect('view', 'הרשאה לשיתוף החדש');
    const add = h('button', { class: 'btn secondary sm', type: 'button', onclick: () => {
      if (!who.value) return who.focus();
      shares.push({ userId: who.value, level: lvl.value });
      onChange();
      draw();
    } }, icon('plus'), 'הוספה');
    box.append(h('div', { class: 'share-add' }, who, lvl, add),
      h('p', { class: 'xsmall muted', text: LEVELS.map(([v, t]) => `${t}: ${LEVEL_HELP[v]}`).join(' · ') }));
  };
  draw();
  return box;
}
