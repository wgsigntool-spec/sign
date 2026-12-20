// Finds signature boxes in a PDF: text labelled "חתימה" (via pdf.js text), the box around it (pixel scan outward
// from the label on a rendered page), and the name written right under the box.
const LABEL = /חתימה|המיתח|signature|firma/i;
const S = 2; // render scale for the pixel scan

export const normName = (s) => String(s || '').replace(/[^\p{L}\p{N}/]+/gu, '').toLowerCase();

function textItems(tc, vp) {
  return tc.items.filter((it) => it.str && it.str.trim()).map((it) => {
    const [tx, ty] = [it.transform[4], it.transform[5]];
    const hgt = it.height || Math.hypot(it.transform[2], it.transform[3]);
    const m = vp.transform;
    const pt = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    const a = pt(tx, ty), b = pt(tx + it.width, ty + hgt);
    const r = [a[0], a[1], b[0], b[1]];
    return { str: it.str.trim(), x0: Math.min(r[0], r[2]), x1: Math.max(r[0], r[2]), y0: Math.min(r[1], r[3]), y1: Math.max(r[1], r[3]) };
  });
}

function scanBox(img, W, H, lab) {
  const P = (v) => Math.round(v * S);
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const lum = (x, y) => {
    if (!inside(x, y)) return 0;
    const i = (y * W + x) * 4;
    return img[i + 3] < 10 ? 255 : 0.299 * img[i] + 0.587 * img[i + 1] + 0.114 * img[i + 2];
  };
  const cx = P((lab.x0 + lab.x1) / 2), cy = P((lab.y0 + lab.y1) / 2);
  const samples = [[P(lab.x0) - 5, cy], [P(lab.x1) + 5, cy], [cx, P(lab.y0) - 4], [cx, P(lab.y1) + 4]].filter(([x, y]) => inside(x, y)).map(([x, y]) => lum(x, y)).sort((a, b) => a - b);
  const fill = samples.length ? samples[Math.floor(samples.length / 2)] : 255;
  const border = (x, y) => lum(x, y) < fill - 26;
  // Walks from (sx, sy) in direction (dx, dy); a step counts as a border when most of the parallel probes hit one.
  const walk = (sx, sy, dx, dy, limit, spread) => {
    const offs = [-2, -1, 0, 1, 2].map((k) => k * spread);
    for (let k = 1; k <= limit; k++) {
      let votes = 0;
      for (const o of offs) {
        const x = sx + dx * k + (dy ? o : 0), y = sy + dy * k + (dx ? o : 0);
        if (!inside(x, y)) return k;
        if (border(x, y)) votes++;
      }
      if (votes >= 3) return k;
    }
    return null;
  };
  const left = walk(P(lab.x0) - 2, cy, -1, 0, P(260), P(3));
  const right = walk(P(lab.x1) + 2, cy, 1, 0, P(260), P(3));
  const up = walk(cx, P(lab.y0) - 2, 0, -1, P(90), P(12));
  const down = walk(cx, P(lab.y1) + 2, 0, 1, P(90), P(12));
  const lw = (lab.x1 - lab.x0) / 2;
  let x0 = left != null ? (P(lab.x0) - 2 - left) / S : (lab.x0 + lab.x1) / 2 - Math.max(75, lw * 3);
  let x1 = right != null ? (P(lab.x1) + 2 + right) / S : (lab.x0 + lab.x1) / 2 + Math.max(75, lw * 3);
  let y0 = up != null ? (P(lab.y0) - 2 - up) / S : lab.y0 - 26;
  let y1 = down != null ? (P(lab.y1) + 2 + down) / S : lab.y1 + 6;
  const inset = 2;
  x0 += inset; x1 -= inset; y0 += inset; y1 -= inset;
  if (x1 - x0 < 30 || y1 - y0 < 12) {
    const mx = (lab.x0 + lab.x1) / 2, my = (lab.y0 + lab.y1) / 2;
    x0 = mx - 75; x1 = mx + 75; y0 = my - 22; y1 = my + 18;
  }
  return { x0, y0, x1, y1 };
}

function nameUnder(items, box) {
  const below = items.filter((it) => !LABEL.test(it.str) && it.y0 >= box.y1 - 3 && it.y0 <= box.y1 + 32 &&
    (it.x0 + it.x1) / 2 >= box.x0 - 4 && (it.x0 + it.x1) / 2 <= box.x1 + 4);
  if (!below.length) return '';
  const top = Math.min(...below.map((it) => it.y0));
  return below.filter((it) => it.y0 - top < 4).sort((a, b) => b.x1 - a.x1).map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim();
}

// Returns [{ page, x, y, w, h, name }] with coordinates as fractions of the page as displayed.
export async function detectSignatureBoxes(pdf) {
  const out = [];
  for (let i = 0; i < pdf.numPages; i++) {
    const page = await pdf.getPage(i + 1);
    const vp = page.getViewport({ scale: 1 });
    const items = textItems(await page.getTextContent(), vp);
    const labels = items.filter((it) => LABEL.test(it.str));
    if (!labels.length) continue;
    const canvas = document.createElement('canvas');
    const rvp = page.getViewport({ scale: S });
    canvas.width = Math.ceil(rvp.width);
    canvas.height = Math.ceil(rvp.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: rvp }).promise;
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (const lab of labels) {
      const b = scanBox(img, canvas.width, canvas.height, lab);
      out.push({
        page: i, x: Math.max(0, b.x0 / vp.width), y: Math.max(0, b.y0 / vp.height),
        w: Math.min(1, (b.x1 - b.x0) / vp.width), h: Math.min(1, (b.y1 - b.y0) / vp.height), name: nameUnder(items, b),
      });
    }
  }
  return out;
}
