// PDF rendering with pdf.js. Page sizes are in PDF points as displayed (rotation applied).
import * as pdfjsLib from './pdfjs-pdf.min.js?v=6e388364';

const CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/';
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./pdfjs-pdf.worker.min.js?v=6e388364', import.meta.url).href;

export async function openPdf(bytes) {
  return pdfjsLib.getDocument({
    data: bytes.slice(), cMapUrl: CDN + 'cmaps/', cMapPacked: true,
    standardFontDataUrl: CDN + 'standard_fonts/', wasmUrl: CDN + 'wasm/', isEvalSupported: false,
  }).promise;
}

export async function pageSizes(pdf) {
  const out = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const vp = (await pdf.getPage(i)).getViewport({ scale: 1 });
    out.push({ w: Math.round(vp.width * 100) / 100, h: Math.round(vp.height * 100) / 100 });
  }
  return out;
}

// Renders page `index` (0-based) into `canvas` at `cssWidth` CSS pixels wide.
export async function renderInto(pdf, index, canvas, cssWidth) {
  const page = await pdf.getPage(index + 1);
  const base = page.getViewport({ scale: 1 });
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const vp = page.getViewport({ scale: (cssWidth / base.width) * dpr });
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
}

// Lays out every page as a sized slot and renders each when it scrolls near the viewport.
export function layoutPages(pdf, sizes, container, makeSlot) {
  const slots = sizes.map((s, i) => {
    const slot = makeSlot(i, s);
    container.append(slot.el);
    return slot;
  });
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (!en.isIntersecting) continue;
      const slot = slots[Number(en.target.dataset.page)];
      io.unobserve(en.target);
      renderInto(pdf, slot.index, slot.canvas, slot.el.clientWidth).catch(() => {});
    }
  }, { rootMargin: '600px 0px' });
  slots.forEach((s) => io.observe(s.el));
  return slots;
}
