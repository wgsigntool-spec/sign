// Turns field values into PNG images at the field's aspect ratio, so the server only has to place them.
const PX_PER_PT = 4;
const HEBREW = /[֐-׿]/;
export const INK = '#18306b';

export async function ensureFonts() {
  try { await Promise.all([document.fonts.load('500 24px Heebo'), document.fonts.load('700 24px "Amatic SC"'), document.fonts.load('700 24px "Amatic SC"', 'אב')]); } catch {}
}

function blank(wPt, hPt) {
  const c = document.createElement('canvas');
  c.width = Math.max(8, Math.round(wPt * PX_PER_PT));
  c.height = Math.max(8, Math.round(hPt * PX_PER_PT));
  return c;
}

export function textPng(text, wPt, hPt, { family = 'Heebo', weight = 500, color = INK, scale = 0.62 } = {}) {
  const c = blank(wPt, hPt);
  const ctx = c.getContext('2d');
  const rtl = HEBREW.test(text);
  let size = c.height * scale;
  const font = () => `${weight} ${size}px ${family === 'Heebo' ? 'Heebo, Arial, sans-serif' : `"${family}", Heebo, cursive`}`;
  ctx.font = font();
  while (size > 6 && ctx.measureText(text).width > c.width * 0.96) { size *= 0.92; ctx.font = font(); }
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'right';
  ctx.fillText(text, rtl ? c.width * 0.98 : c.width * 0.98, c.height / 2);
  return c.toDataURL('image/png');
}

export function checkPng(wPt, hPt, color = INK) {
  const c = blank(wPt, hPt);
  const ctx = c.getContext('2d');
  const s = Math.min(c.width, c.height);
  const x0 = (c.width - s) / 2, y0 = (c.height - s) / 2;
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0 + s * 0.18, y0 + s * 0.55);
  ctx.lineTo(x0 + s * 0.42, y0 + s * 0.78);
  ctx.lineTo(x0 + s * 0.84, y0 + s * 0.24);
  ctx.stroke();
  return c.toDataURL('image/png');
}

// Bounding box of the non-transparent pixels of a canvas, or null if it is empty.
export function inkBounds(canvas) {
  const { width: w, height: hh } = canvas;
  const d = canvas.getContext('2d').getImageData(0, 0, w, hh).data;
  let minX = w, minY = hh, maxX = -1, maxY = -1;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    if (d[(y * w + x) * 4 + 3] > 8) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  return maxX < 0 ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

// Crops a drawn signature to its ink and centers it inside a field-shaped PNG.
export function fitPng(srcCanvas, wPt, hPt) {
  const b = inkBounds(srcCanvas);
  const c = blank(wPt, hPt);
  if (!b) return c.toDataURL('image/png');
  const pad = 0.08;
  const availW = c.width * (1 - 2 * pad), availH = c.height * (1 - 2 * pad);
  const k = Math.min(availW / b.w, availH / b.h);
  const dw = b.w * k, dh = b.h * k;
  c.getContext('2d').drawImage(srcCanvas, b.x, b.y, b.w, b.h, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
  return c.toDataURL('image/png');
}

// Resizes a field-shaped canvas (drawn in place) to the field's PNG size, keeping exactly what was drawn.
export function scalePng(srcCanvas, wPt, hPt) {
  const c = blank(wPt, hPt);
  c.getContext('2d').drawImage(srcCanvas, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}
