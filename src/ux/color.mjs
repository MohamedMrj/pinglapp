// Colours for the UI/UX pack: reading colours people write, WCAG 2.x contrast, and light-to-dark scales.
const NAMES = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', purple: '#800080',
  gray: '#808080', grey: '#808080', navy: '#000080', teal: '#008080', svart: '#000000', vit: '#ffffff', röd: '#ff0000', grön: '#008000', blå: '#0000ff', gul: '#ffff00', grå: '#808080' };

// "#1971c2", "#17c", "1971c2", "rgb(25, 113, 194)", "hsl(208 77% 43%)", a few names → [r, g, b] 0-255, or null.
export function parse(s) {
  s = String(s || '').trim().toLowerCase();
  if (NAMES[s]) s = NAMES[s];
  let m;
  if ((m = /^#?([0-9a-f]{3})$/.exec(s))) return [...m[1]].map(c => parseInt(c + c, 16));
  if ((m = /^#?([0-9a-f]{6})$/.exec(s))) return [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16));
  if ((m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/.exec(s))) { const v = [m[1], m[2], m[3]].map(Number); return v.every(x => x <= 255) ? v : null; }
  if ((m = /^hsla?\(\s*(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/.exec(s))) return hsl(+m[1], +m[2] / 100, +m[3] / 100);
  return null;
}
function hsl(h, s, l) {
  if (s > 1 || l > 1) return null;
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map(v => Math.round((v + m) * 255));
}
export const hex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

// WCAG relative luminance and contrast ratio (1 to 21).
export function luminance([r, g, b]) {
  const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b), hi = Math.max(la, lb), lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}
// Which WCAG levels a pair passes.
export function levels(ratio) {
  return { aa: ratio >= 4.5, aaLarge: ratio >= 3, aaa: ratio >= 7, aaaLarge: ratio >= 4.5, ui: ratio >= 3 };
}
// Black or white text, whichever reads better on this background.
export const textOn = bg => (contrast(bg, [0, 0, 0]) >= contrast(bg, [255, 255, 255]) ? [0, 0, 0] : [255, 255, 255]);

// A scale from light to dark around a colour: steps mixed towards white, the colour, then towards black.
export function scale(rgb, steps = 9) {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), mid = Math.floor(steps / 2), out = [];
  for (let i = 0; i < steps; i++) {
    if (i < mid) out.push(mix([255, 255, 255], rgb, (i + 1) / (mid + 1)));
    else if (i === mid) out.push(rgb.slice());
    else out.push(mix(rgb, [0, 0, 0], (i - mid) / (steps - mid) * 0.85));
  }
  return out.map(c => c.map(Math.round));
}
