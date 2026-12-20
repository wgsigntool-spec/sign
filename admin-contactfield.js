// Name input that suggests saved contacts; picking one fills the person's email and phone.
import { h, clear, avatar } from './util.js?v=b890d5f6';
import { normName } from './admin-detect.js?v=b890d5f6';

export function contactNameField({ person, label, contacts, isTaken = () => false, onPick, onInput }) {
  const input = h('input', { type: 'text', maxlength: 100, autocomplete: 'off', role: 'combobox', 'aria-autocomplete': 'list' });
  input.value = person.name;
  const box = h('ul', { class: 'ac-list', hidden: true, role: 'listbox' });
  let opts = [];
  let on = -1;
  const pick = (c) => {
    Object.assign(person, { name: c.name, email: c.email || '', phone: c.phone || '', lang: c.lang || person.lang || 'he' });
    input.value = c.name;
    box.hidden = true;
    if (onPick) onPick(c);
  };
  const show = () => {
    const q = normName(input.value);
    opts = q ? contacts().filter((c) => normName(c.name).includes(q) && !isTaken(c)).slice(0, 6) : [];
    clear(box);
    on = -1;
    opts.forEach((c) => box.append(h('li', {}, h('button', { type: 'button', role: 'option', onpointerdown: (e) => { e.preventDefault(); pick(c); } },
      avatar(c.name, '#0072b5', { small: true }), h('span', { text: c.name }), h('span', { class: 'meta', text: [c.email, c.phone].filter(Boolean).join(' · ') })))));
    box.hidden = !opts.length || (opts.length === 1 && normName(opts[0].name) === q && (opts[0].email || '') === person.email);
  };
  input.addEventListener('input', () => { person.name = input.value; show(); if (onInput) onInput(); });
  input.addEventListener('focus', show);
  input.addEventListener('blur', () => setTimeout(() => { box.hidden = true; }, 120));
  input.addEventListener('keydown', (e) => {
    if (box.hidden || !opts.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      on = (on + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
      [...box.querySelectorAll('button')].forEach((b, k) => b.classList.toggle('on', k === on));
    } else if (e.key === 'Enter' && on >= 0) { e.preventDefault(); pick(opts[on]); }
    else if (e.key === 'Escape') { e.stopPropagation(); box.hidden = true; }
  });
  return h('label', { class: 'field ac' }, h('span', { text: label }), input, box);
}
