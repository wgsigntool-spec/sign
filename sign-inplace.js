import { t } from './i18n.js?v=bf5b4f53';
// Signing in place: the page around the field is the background, and the signer draws (or types) inside the field itself.
// Resolves to a canvas shaped like the field holding exactly what the signer saw, or null if cancelled.
import { h } from './util.js?v=bf5b4f53';
import { INK } from './render-values.js?v=bf5b4f53';

function cropOf(f) {
  const mx = Math.max(f.w * 0.12, 0.03), my = Math.max(f.h * 1.2, 0.04);
  const x = Math.max(0, f.x - mx), y = Math.max(0, f.y - my);
  return { x, y, w: Math.min(1, f.x + f.w + mx) - x, h: Math.min(1, f.y + f.h + my) - y };
}

function drawTyped(canvas, text) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!text) return;
  let size = canvas.height * 0.7;
  const font = () => `700 ${size}px "Amatic SC", Heebo, cursive`;
  ctx.font = font();
  while (size > 8 && ctx.measureText(text).width > canvas.width * 0.92) { size *= 0.92; ctx.font = font(); }
  ctx.fillStyle = INK;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.direction = /[֐-׿]/.test(text) ? 'rtl' : 'ltr';
  ctx.fillText(text, canvas.width / 2, canvas.height * 0.54);
}

export function openInPlace({ pdf, field, page, name = '', title = t("חתימה במקום המסומן") }) {
  return new Promise((resolve) => {
    const crop = cropOf(field);
    let mode = 'draw';
    let pad = null;
    let lastW = 0;
    const bg = h('canvas', { class: 'bg', 'aria-hidden': 'true' });
    const ink = h('canvas', { class: 'ink', 'aria-label': t("משטח החתימה בתוך המשבצת") });
    const hint = h('span', { class: 'hint', text: t("חתמו כאן") });
    const slot = h('div', { class: 'slot' }, ink, hint);
    Object.assign(slot.style, {
      left: ((field.x - crop.x) / crop.w) * 100 + '%', top: ((field.y - crop.y) / crop.h) * 100 + '%',
      width: (field.w / crop.w) * 100 + '%', height: (field.h / crop.h) * 100 + '%',
    });
    const stage = h('div', { class: 'stage' }, bg, slot);
    const typedInput = h('input', { class: 'input', type: 'text', maxlength: 60, 'aria-label': t("השם לחתימה") });
    typedInput.value = name;
    const typed = h('label', { class: 'field typed-row', hidden: true }, h('span', { text: t("הקלידו את שמכם") }), typedInput);
    const area = h('div', { class: 'area' }, stage, typed);

    const tabDraw = h('button', { type: 'button', role: 'tab', 'aria-selected': 'true', text: t("ציור") });
    const tabType = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', text: t("הקלדה") });
    const clearBtn = h('button', { class: 'btn secondary', type: 'button', text: t("ניקוי") });
    const okBtn = h('button', { class: 'btn primary-act', type: 'button', text: t("אישור החתימה") });
    const cancelBtn = h('button', { class: 'btn ghost', type: 'button', text: t("ביטול") });

    const dlg = h('dialog', { class: 'modal pad-dialog', 'aria-label': title },
      h('div', { class: 'pad inplace' },
        h('header', {}, h('strong', { text: title }), h('span', { class: 'spacer' }), h('div', { class: 'tabs', role: 'tablist' }, tabDraw, tabType)),
        area,
        h('p', { class: 'rotate-tip', text: t("טיפ: סיבוב הטלפון לרוחב מגדיל את המשבצת.") }),
        h('footer', {}, okBtn, clearBtn, cancelBtn)));

    const setMode = (m) => {
      mode = m;
      tabDraw.setAttribute('aria-selected', String(m === 'draw'));
      tabType.setAttribute('aria-selected', String(m === 'type'));
      typed.hidden = m !== 'type';
      if (m === 'type') { pad && pad.off(); pad && pad.clear(); hint.hidden = true; drawTyped(ink, typedInput.value.trim()); setTimeout(() => typedInput.focus(), 30); }
      else { ink.getContext('2d').clearRect(0, 0, ink.width, ink.height); pad && pad.on(); hint.hidden = false; }
      layout();
    };
    tabDraw.onclick = () => setMode('draw');
    tabType.onclick = () => setMode('type');
    typedInput.addEventListener('input', () => drawTyped(ink, typedInput.value.trim()));
    clearBtn.onclick = () => { if (mode === 'draw') { pad.clear(); hint.hidden = false; } else { typedInput.value = ''; drawTyped(ink, ''); } };

    const close = (v) => { window.removeEventListener('resize', layout); dlg.close(); dlg.remove(); resolve(v); };
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    cancelBtn.onclick = () => close(null);
    okBtn.onclick = () => {
      if (mode === 'draw' && pad.isEmpty()) { hint.textContent = t("צריך לחתום בתוך המשבצת"); hint.hidden = false; return; }
      if (mode === 'type' && !typedInput.value.trim()) { typedInput.focus(); return; }
      const out = document.createElement('canvas');
      out.width = ink.width; out.height = ink.height;
      out.getContext('2d').drawImage(ink, 0, 0);
      close(out);
    };

    let rendering = 0;
    async function layout() {
      const pageW = page.w * crop.w, pageH = page.h * crop.h;
      const availW = Math.max(200, area.clientWidth - 24);
      const availH = Math.max(150, area.clientHeight - (typed.hidden ? 24 : 110));
      const k = Math.min(availW / pageW, availH / pageH);
      stage.style.width = Math.round(pageW * k) + 'px';
      stage.style.height = Math.round(pageH * k) + 'px';
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const r = slot.getBoundingClientRect();
      if (r.width && Math.abs(r.width - lastW) > 1) {
        const data = pad ? pad.toData() : null;
        const ratio = lastW ? r.width / lastW : 1;
        ink.width = Math.round(r.width * dpr);
        ink.height = Math.round(r.height * dpr);
        ink.getContext('2d').scale(dpr, dpr);
        if (pad) {
          pad.clear();
          if (data && data.length) pad.fromData(data.map((g) => ({ ...g, points: g.points.map((p) => ({ ...p, x: p.x * ratio, y: p.y * ratio })) })));
        }
        if (mode === 'type') drawTyped(ink, typedInput.value.trim());
        lastW = r.width;
      }
      const job = ++rendering;
      try {
        const pg = await pdf.getPage(field.page + 1);
        const s = k * dpr;
        const vp = pg.getViewport({ scale: s, offsetX: -crop.x * page.w * s, offsetY: -crop.y * page.h * s });
        if (job !== rendering) return;
        bg.width = Math.round(pageW * s);
        bg.height = Math.round(pageH * s);
        await pg.render({ canvasContext: bg.getContext('2d'), viewport: vp }).promise;
      } catch {}
    }

    document.body.append(dlg);
    dlg.showModal();
    requestAnimationFrame(() => {
      layout().then(() => {
        pad = new window.SignaturePad(ink, { penColor: INK, minWidth: 1, maxWidth: 3, throttle: 8, minDistance: 1.5 });
        pad.addEventListener('beginStroke', () => { hint.hidden = true; });
      });
    });
    dlg.addEventListener('animationend', layout, { once: true });
    window.addEventListener('resize', layout);
  });
}
