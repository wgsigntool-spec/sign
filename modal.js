import { t } from './i18n.js?v=b890d5f6';
// Promise-based dialogs built on <dialog>.
import { h } from './util.js?v=b890d5f6';

export function modal({ title, body = [], actions = [], className = '' }) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'modal ' + className });
    const close = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    const btns = actions.map((a) => h('button', {
      class: 'btn ' + (a.kind || ''), type: a.submit ? 'submit' : 'button',
      onclick: async (e) => {
        if (a.submit) return;
        const v = a.value ? await a.value(dlg) : a.result;
        if (v !== undefined) close(v);
      },
    }, a.label));
    const form = h('form', { method: 'dialog', class: 'm-form', onsubmit: async (e) => {
      e.preventDefault();
      const a = actions.find((x) => x.submit);
      if (!a) return;
      const v = a.value ? await a.value(dlg) : a.result;
      if (v !== undefined) close(v);
    } },
    h('div', { class: 'm-body stack' }, title ? h('h2', { text: title }) : null, ...body),
    h('div', { class: 'm-actions' }, ...btns));
    dlg.append(form);
    document.body.append(dlg);
    dlg.showModal();
    const first = dlg.querySelector('input,textarea');
    // Focus the first field unless the person has already moved into another one.
    if (first) setTimeout(() => { const a = document.activeElement; if (!a || a === dlg || !dlg.contains(a) || a.tagName === 'BUTTON') first.focus(); }, 30);
  });
}

export function confirmModal(title, text, okLabel, kind = '') {
  return modal({
    title, body: [h('p', { text })],
    actions: [{ label: okLabel, kind, result: true }, { label: t("ביטול"), kind: 'secondary', result: false }],
  });
}

// One text input. validate(value) returns an error string or ''.
export function promptModal({ title, label, value = '', inputmode, maxlength = 200, okLabel = t("אישור"), validate, multiline }) {
  const input = multiline
    ? h('textarea', { maxlength, 'aria-label': label })
    : h('input', { type: 'text', inputmode, maxlength, autocomplete: 'off', 'aria-label': label });
  input.value = value;
  const err = h('p', { class: 'error-text', role: 'alert' });
  return modal({
    title,
    body: [h('label', { class: 'field' }, h('span', { text: label }), input), err],
    actions: [
      { label: okLabel, submit: true, value: () => {
        const v = input.value.trim();
        const msg = validate ? validate(v) : '';
        if (msg) { err.textContent = msg; input.focus(); return undefined; }
        return v;
      } },
      { label: t("ביטול"), kind: 'secondary', result: null },
    ],
  });
}
