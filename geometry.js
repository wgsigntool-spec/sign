// Keep identical to backend/Geometry.gs (tests check both).
export function mapRect(rect, box, rotation) {
  var r = ((Math.round(rotation / 90) * 90) % 360 + 360) % 360;
  var W = box.width, H = box.height, x0 = box.x, y0 = box.y;
  var Dw = r % 180 === 0 ? W : H, Dh = r % 180 === 0 ? H : W;
  var dx = rect.x * Dw, dy = rect.y * Dh, dw = rect.w * Dw, dh = rect.h * Dh;
  // Anchor = the field's bottom-left corner as displayed, mapped into unrotated PDF space.
  if (r === 0) return { x: x0 + dx, y: y0 + H - dy - dh, width: dw, height: dh, rotate: 0 };
  if (r === 90) return { x: x0 + dy + dh, y: y0 + dx, width: dw, height: dh, rotate: 90 };
  if (r === 180) return { x: x0 + W - dx, y: y0 + dy + dh, width: dw, height: dh, rotate: 180 };
  return { x: x0 + W - dy - dh, y: y0 + H - dx, width: dw, height: dh, rotate: 270 };
}
