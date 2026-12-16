// Full-screen signature pad: draw with a finger or type the name. Resolves to a canvas with the ink, or null.
import { h } from './util.js?v=4c4b4e16';
import { INK } from './render-values.js?v=4c4b4e16';

function typedCanvas(text) {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const font = '700 140px "Amatic SC", Heebo, cursive';
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 40;
  c.width = Math.max(w, 40);
  c.height = 200;
  ctx.font = font;
  ctx.fillStyle = INK;
  ctx.textBaseline = 'middle';
  ctx.direction = /[֐-׿]/.test(text) ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  ctx.fillText(text, c.width / 2, 100);
  return c;
}

export function openPad({ name = '', title = 'החתימה שלך' } = {}) {
  return new Promise((resolve) => {
    let mode = 'draw';
    let pad;
    const canvas = h('canvas', { 'aria-label': 'משטח לחתימה' });
    const board = h('div', { class: 'board' }, h('div', { class: 'base' }), h('div', { class: 'hint', text: 'חתמו כאן עם האצבע' }), canvas);
    const typedInput = h('input', { class: 'input', type: 'text', maxlength: 60, 'aria-label': 'השם לחתימה' });
    typedInput.value = name;
    const preview = h('div', { class: 'preview', 'aria-hidden': 'true' });
    const syncPreview = () => { preview.textContent = typedInput.value || ' '; };
    typedInput.addEventListener('input', syncPreview);
    syncPreview();
    const typed = h('div', { class: 'typed', hidden: true }, h('label', { class: 'field' }, h('span', { text: 'הקלידו את שמכם' }), typedInput), preview);
    const area = h('div', { class: 'area' }, board, typed);

    const tabDraw = h('button', { type: 'button', role: 'tab', 'aria-selected': 'true', text: 'ציור' });
    const tabType = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', text: 'הקלדה' });
    const setMode = (m) => {
      mode = m;
      tabDraw.setAttribute('aria-selected', String(m === 'draw'));
      tabType.setAttribute('aria-selected', String(m === 'type'));
      board.hidden = m !== 'draw';
      typed.hidden = m !== 'type';
      clearBtn.hidden = m !== 'draw';
      if (m === 'type') setTimeout(() => typedInput.focus(), 30);
      else resize();
    };
    tabDraw.onclick = () => setMode('draw');
    tabType.onclick = () => setMode('type');

    const clearBtn = h('button', { class: 'btn secondary', type: 'button', text: 'ניקוי', onclick: () => pad && pad.clear() });
    const okBtn = h('button', { class: 'btn primary-act', type: 'button', text: 'אישור החתימה' });
    const cancelBtn = h('button', { class: 'btn ghost', type: 'button', text: 'ביטול' });

    const dlg = h('dialog', { class: 'modal pad-dialog', 'aria-label': title },
      h('div', { class: 'pad' },
        h('header', {}, h('strong', { text: title }), h('span', { class: 'spacer' }), h('div', { class: 'tabs', role: 'tablist' }, tabDraw, tabType)),
        area,
        h('p', { class: 'rotate-tip', text: 'טיפ: סיבוב הטלפון לרוחב נותן יותר מקום לחתימה.' }),
        h('footer', {}, okBtn, clearBtn, cancelBtn)));

    const close = (v) => { window.removeEventListener('resize', resize); dlg.close(); dlg.remove(); resolve(v); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    cancelBtn.onclick = () => close(null);
    okBtn.onclick = () => {
      if (mode === 'draw') {
        if (!pad || pad.isEmpty()) { board.querySelector('.hint').textContent = 'צריך לחתום על המשטח לפני האישור'; return; }
        const copy = document.createElement('canvas');
        copy.width = canvas.width; copy.height = canvas.height;
        copy.getContext('2d').drawImage(canvas, 0, 0);
        close(copy);
      } else {
        const t = typedInput.value.trim();
        if (!t) { typedInput.focus(); return; }
        close(typedCanvas(t));
      }
    };

    function resize() {
      if (!pad || board.hidden) return;
      const data = pad.toData();
      const r = canvas.getBoundingClientRect();
      const dpr = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      canvas.getContext('2d').scale(dpr, dpr);
      pad.clear();
      if (data && data.length) pad.fromData(data);
    }

    document.body.append(dlg);
    dlg.showModal();
    pad = new window.SignaturePad(canvas, { penColor: INK, minWidth: 1.2, maxWidth: 3.4, throttle: 8, minDistance: 2 });
    pad.addEventListener('beginStroke', () => { board.querySelector('.hint').hidden = true; });
    requestAnimationFrame(resize);
    dlg.addEventListener('animationend', resize, { once: true });
    window.addEventListener('resize', resize);
  });
}
