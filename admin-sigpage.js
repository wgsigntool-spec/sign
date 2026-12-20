import { t } from './i18n.js?v=bf5b4f53';
// Appends "signature page(s)" to the PDF for signers who have no fields, and returns matching fields.
const W = 595.28, H = 841.89, M = 48, HEAD = 120, BLOCK = 132, PER_PAGE = 5, S = 2;

function drawPage(title, group, startNo) {
  const c = document.createElement('canvas');
  c.width = Math.round(W * S); c.height = Math.round(H * S);
  const ctx = c.getContext('2d');
  ctx.scale(S, S);
  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#1d2433';
  ctx.font = '700 22px Heebo, Arial, sans-serif';
  ctx.fillText(t("דף חתימות"), W - M, M + 22);
  ctx.fillStyle = '#5f6670';
  ctx.font = '400 12px Heebo, Arial, sans-serif';
  ctx.fillText(title, W - M, M + 44);
  group.forEach((s, k) => {
    const top = HEAD + k * BLOCK;
    ctx.strokeStyle = '#d6dad2';
    ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(M, top); ctx.lineTo(W - M, top); ctx.stroke();
    ctx.fillStyle = '#1d2433';
    ctx.font = '700 13px Heebo, Arial, sans-serif';
    ctx.fillText(t("חותם/ת {0}: {1}", startNo + k + 1, s.name), W - M, top + 22);
    ctx.fillStyle = '#5f6670';
    ctx.font = '400 10px Heebo, Arial, sans-serif';
    ctx.fillText(t("שם מלא"), W - M, top + 42);
    ctx.fillText(t("תאריך"), W - M, top + 84);
    ctx.fillText(t("חתימה"), M + 230, top + 42);
    ctx.strokeStyle = '#9aa0a6';
    ctx.lineWidth = 0.8;
    for (const [x1, x2, y] of [[W - M - 210, W - M, top + 68], [W - M - 130, W - M, top + 110], [M, M + 230, top + 110]]) {
      ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
    }
  });
  return c.toDataURL('image/png');
}

// signers: [{ index, name }]. Returns { bytes, fields } where fields use the wizard's field shape (without lid).
export async function appendSignaturePages(bytes, title, signers) {
  const { PDFDocument } = window.PDFLib;
  try { await document.fonts.load('700 13px Heebo'); } catch {}
  const doc = await PDFDocument.load(bytes);
  const fields = [];
  for (let i = 0; i < signers.length; i += PER_PAGE) {
    const group = signers.slice(i, i + PER_PAGE);
    const pageIndex = doc.getPageCount();
    const page = doc.addPage([W, H]);
    page.drawImage(await doc.embedPng(drawPage(title, group, i)), { x: 0, y: 0, width: W, height: H });
    group.forEach((s, k) => {
      const top = HEAD + k * BLOCK;
      fields.push({ signer: s.index, type: 'name', page: pageIndex, x: (W - M - 210) / W, y: (top + 48) / H, w: 210 / W, h: 20 / H, required: true });
      fields.push({ signer: s.index, type: 'date', page: pageIndex, x: (W - M - 130) / W, y: (top + 90) / H, w: 130 / W, h: 20 / H, required: true });
      fields.push({ signer: s.index, type: 'signature', page: pageIndex, x: M / W, y: (top + 50) / H, w: 230 / W, h: 60 / H, required: true });
    });
  }
  return { bytes: new Uint8Array(await doc.save()), fields };
}
