import { t } from './i18n.js?v=b890d5f6';
// Field editor: place, move and resize fields for each signer on the PDF pages.
import { h, clear, avatar } from './util.js?v=b890d5f6';
import { layoutPages } from './pdfview.js?v=b890d5f6';
import { FIELD_LABEL, SIGNER_COLORS } from './admin-common.js?v=b890d5f6';

const DEFAULT_PT = { signature: [170, 52], name: [150, 22], date: [95, 22], idnum: [110, 22], text: [160, 22], checkbox: [16, 16] };
const OPTIONAL_TYPES = ['name', 'idnum', 'text', 'checkbox'];
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
let seq = 0;
export const newLid = () => ++seq;

export function renderEditor(container, st, { people, locked = [], onAddSignaturePage, extraTools = [] }) {
  if (st.currentSigner == null || st.currentSigner >= people.length) st.currentSigner = 0;
  let placing = null;
  let selected = null;
  const sheetEls = [];
  const chips = h('div', { class: 'signer-chips', role: 'group', 'aria-label': t("בחירת חותם") });
  const typeBtns = {};
  const hint = h('p', { class: 'small muted', 'aria-live': 'polite' });
  const tools = h('aside', { class: 'tools panel stack' },
    h('div', { class: 'stack-sm' }, h('h3', { text: t("למי השדה") }), chips),
    h('div', { class: 'stack-sm' }, h('h3', { text: t("איזה שדה") }),
      h('div', { class: 'tool-btns' }, Object.keys(FIELD_LABEL).map((ty) => (typeBtns[ty] = h('button', { type: 'button', class: 'tool-btn', 'aria-pressed': 'false', text: FIELD_LABEL[ty], onclick: () => setPlacing(placing === ty ? null : ty) })))),
      hint),
    h('p', { class: 'xsmall muted', text: t("גוררים שדה כדי להזיז אותו, ומושכים את העיגול בפינה כדי לשנות גודל. לחיצה על שדה מאפשרת לשייך אותו לחותם אחר. מקש Delete מוחק שדה מסומן.") }),
    ...extraTools,
    onAddSignaturePage ? h('button', { type: 'button', class: 'btn secondary wide', onclick: onAddSignaturePage }, t("הוספת דף חתימות בסוף")) : null);
  const sheets = h('div', { class: 'sheets' });
  clear(container).append(h('div', { class: 'editor' }, tools, sheets));

  const color = (i) => (i == null ? '#8a97a6' : SIGNER_COLORS[i % SIGNER_COLORS.length]);
  function drawChips() {
    clear(chips);
    people.forEach((p, i) => {
      const n = st.fields.filter((f) => f.signer === i).length;
      chips.append(h('button', { type: 'button', class: 'chip' + (p.fin ? ' fin' : ''), 'aria-pressed': String(i === st.currentSigner), style: { color: color(i) },
        onclick: () => { st.currentSigner = i; drawChips(); } },
      avatar(p.name, color(i), { small: true }), h('span', { class: 'n', text: p.label }), h('span', { class: 'c', text: n ? t("{0} שדות", n) : t("אין שדות") })));
    });
  }
  function setPlacing(ty) {
    placing = ty;
    for (const [k, b] of Object.entries(typeBtns)) b.setAttribute('aria-pressed', String(k === ty));
    sheetEls.forEach((s) => s.classList.toggle('placing', !!ty));
    hint.textContent = ty ? t("לחצו במסמך במקום שבו יופיע השדה \"{0}\" של {1}.", FIELD_LABEL[ty], people[st.currentSigner].label) : '';
  }
  function select(lid) {
    selected = lid;
    sheets.querySelectorAll('.fbox.ed').forEach((el) => el.classList.toggle('sel', Number(el.dataset.lid) === lid));
  }
  const position = (el, f) => Object.assign(el.style, { left: f.x * 100 + '%', top: f.y * 100 + '%', width: f.w * 100 + '%', height: f.h * 100 + '%' });

  function fieldEl(f, sheet) {
    const req = h('input', { type: 'checkbox' });
    req.checked = !!f.required;
    req.addEventListener('change', () => { f.required = req.checked; });
    const who = h('select', { 'aria-label': t("שיוך לחותם") },
      f.signer == null ? h('option', { value: '', text: t("לא משויך") }) : null,
      people.map((p, i) => { const o = h('option', { value: String(i), text: p.label }); if (i === f.signer) o.selected = true; return o; }));
    who.addEventListener('change', () => { if (who.value !== '') { f.signer = Number(who.value); st.currentSigner = f.signer; drawFields(); } });
    const owner = f.signer == null ? t("לא משויך") : people[f.signer].label;
    const el = h('div', { class: 'fbox ed' + (f.signer == null ? ' unassigned' : ''), 'data-lid': f.lid, tabindex: 0, role: 'button', 'aria-label': t("{0} של {1}", FIELD_LABEL[f.type], owner) },
      h('span', { class: 'lbl', text: `${FIELD_LABEL[f.type]} · ${f.signer == null ? (f.detectedName || t("לא משויך")) : people[f.signer].name.split(' ')[0] + (people[f.signer].fin ? t(" (סופי)") : '')}` }),
      h('button', { type: 'button', class: 'x', 'aria-label': t("מחיקת השדה"), text: '×', onclick: (e) => { e.stopPropagation(); remove(f.lid); } }),
      h('span', { class: 'rs', 'aria-hidden': 'true' }),
      h('div', { class: 'tb', onpointerdown: (e) => e.stopPropagation() }, who,
        OPTIONAL_TYPES.includes(f.type) ? h('label', {}, req, t("חובה")) : null));
    el.style.setProperty('--c', color(f.signer));
    position(el, f);
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.x, .tb')) return;
      e.preventDefault();
      e.stopPropagation();
      select(f.lid);
      el.focus({ preventScroll: true });
      const rect = sheet.getBoundingClientRect();
      const resizing = e.target.classList.contains('rs');
      const s0 = { x: e.clientX, y: e.clientY, fx: f.x, fy: f.y, fw: f.w, fh: f.h };
      el.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const dx = (ev.clientX - s0.x) / rect.width, dy = (ev.clientY - s0.y) / rect.height;
        if (resizing) { f.w = clamp(s0.fw + dx, 0.015, 1 - f.x); f.h = clamp(s0.fh + dy, 0.01, 1 - f.y); }
        else { f.x = clamp(s0.fx + dx, 0, 1 - f.w); f.y = clamp(s0.fy + dy, 0, 1 - f.h); }
        position(el, f);
      };
      const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
    });
    return el;
  }
  function drawFields() {
    sheetEls.forEach((sheet, i) => {
      sheet.querySelectorAll('.fbox').forEach((x) => x.remove());
      locked.filter((f) => f.page === i).forEach((f) => {
        const el = h('div', { class: 'fbox lockd', 'aria-hidden': 'true' }, h('span', { class: 'lbl', text: `${FIELD_LABEL[f.type]} · ${f.owner}` }));
        position(el, f);
        sheet.append(el);
      });
      st.fields.filter((f) => f.page === i).forEach((f) => sheet.append(fieldEl(f, sheet)));
    });
    if (selected) select(selected);
    drawChips();
  }
  function remove(lid) {
    st.fields = st.fields.filter((f) => f.lid !== lid);
    selected = null;
    drawFields();
  }
  const onKey = (e) => {
    if (!selected || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || !document.body.contains(sheets)) return;
    const f = st.fields.find((x) => x.lid === selected);
    if (!f) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(selected); return; }
    const step = e.shiftKey ? 0.01 : 0.002;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    f.x = clamp(f.x + d[0], 0, 1 - f.w);
    f.y = clamp(f.y + d[1], 0, 1 - f.h);
    drawFields();
  };
  document.addEventListener('keydown', onKey);

  layoutPages(st.pdf, st.pages, sheets, (i, s) => {
    const canvas = h('canvas');
    const el = h('div', { class: 'sheet', 'data-page': i, style: { aspectRatio: `${s.w} / ${s.h}` } }, canvas, h('span', { class: 'pno', text: t("עמוד {0}", i + 1) }));
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.fbox')) return;
      if (!placing) { select(null); return; }
      const r = el.getBoundingClientRect();
      const [wPt, hPt] = DEFAULT_PT[placing];
      const w = Math.min(wPt / s.w, 0.9), hh = Math.min(hPt / s.h, 0.5);
      const f = {
        lid: newLid(), signer: st.currentSigner, type: placing, page: i,
        x: clamp((e.clientX - r.left) / r.width - w / 2, 0, 1 - w), y: clamp((e.clientY - r.top) / r.height - hh / 2, 0, 1 - hh), w, h: hh,
        required: placing !== 'checkbox',
      };
      st.fields.push(f);
      setPlacing(null);
      selected = f.lid;
      drawFields();
    });
    sheetEls[i] = el;
    return { el, canvas, index: i };
  });
  drawFields();
  return { destroy: () => document.removeEventListener('keydown', onKey), redraw: drawFields };
}
