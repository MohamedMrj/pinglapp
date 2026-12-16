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

// Hue (0-360), saturation and lightness (0-1) of a colour, and back.
export function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export const fromHsl = (h, s, l) => hsl(h, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, l)));
// Colour harmonies around a base colour (the base first).
export const HARMONIES = ['scale', 'complementary', 'analogous', 'triad', 'split', 'tetrad'];
export function harmony(rgb, kind) {
  const [h, s, l] = toHsl(rgb), at = d => fromHsl(h + d, s, l);
  switch (kind) {
    case 'complementary': return [rgb, at(180), fromHsl(h, s, Math.min(0.92, l + 0.3)), fromHsl(h + 180, s, Math.min(0.92, l + 0.3)), fromHsl(h, s, Math.max(0.12, l - 0.25))];
    case 'analogous': return [rgb, at(-30), at(30), at(-60), at(60)];
    case 'triad': return [rgb, at(120), at(240)];
    case 'split': return [rgb, at(150), at(210)];
    case 'tetrad': return [rgb, at(90), at(180), at(270)];
    default: return scale(rgb, 7);
  }
}
