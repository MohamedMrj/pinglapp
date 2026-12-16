// The UI/UX & Product Design pack: device frames to sketch screens in, wireframe components, and a WCAG contrast checker.
import * as color from '../../ux/color.mjs';

const L = (en, sv) => ({ en, sv });
const str = (v, n) => typeof v === 'string' && v.length <= n;
const hex = v => v == null || /^#[0-9a-f]{6}$/i.test(v);
const bool = v => v == null || typeof v === 'boolean';
const lang = ctx => (ctx.locale === 'sv' ? 'sv' : 'en');
function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
function font(c, px, ctx, style = '') { c.font = `${style ? style + ' ' : ''}${px}px ${ctx.font}`; }
function say(c, s, x, y, color, align = 'left', base = 'middle') { c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y); }
function fitText(c, s, w) {
  s = String(s); if (w <= 0) return ''; if (c.measureText(s).width <= w) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (c.measureText(s.slice(0, mid) + '…').width <= w) lo = mid; else hi = mid - 1; }
  return lo ? s.slice(0, lo) + '…' : '';
}

// ---------------------------------------------------------------- device frames (screen sizes in CSS pixels, drawn at half size)
export const DEVICES = {
  phone: { w: 390, h: 844, bezel: 14, r: 46 }, tablet: { w: 820, h: 1180, bezel: 22, r: 30 }, browser: { w: 1280, h: 800, bar: 64, r: 10 },
  laptop: { w: 1440, h: 900, bezel: 18, r: 14, base: true }, watch: { w: 198, h: 242, bezel: 16, r: 50 },
};
const SCALE = 0.5;
function deviceSize(d) {
  const D = DEVICES[d.device] || DEVICES.phone, land = !!d.landscape && d.device !== 'browser' && d.device !== 'laptop' && d.device !== 'watch';
  const sw = (land ? D.h : D.w) * SCALE, sh = (land ? D.w : D.h) * SCALE;
  if (d.device === 'browser') return { w: sw, h: sh + D.bar * SCALE, sw, sh };
  const b = D.bezel * SCALE * 2;
  return { w: sw + b * 2, h: sh + b * 2 + (D.base ? 22 : 0), sw, sh };
}
const deviceKind = {
  id: 'ux.device', pack: 'ux', version: 1, label: L('Device frame', 'Enhetsram'), under: true,
  defaults: () => { const s = deviceSize({ device: 'phone' }); return { w: Math.round(s.w), h: Math.round(s.h), data: { device: 'phone', landscape: false, url: 'example.com', dark: false } }; },
  fields: [
    { row: 0, key: 'device', type: 'select', options: Object.keys(DEVICES), labels: { en: { phone: 'Phone', tablet: 'Tablet', browser: 'Browser window', laptop: 'Laptop', watch: 'Watch' }, sv: { phone: 'Mobil', tablet: 'Surfplatta', browser: 'Webbläsarfönster', laptop: 'Bärbar dator', watch: 'Klocka' } }, label: L('Device', 'Enhet') },
    { row: 0, key: 'landscape', type: 'bool', when: { device: ['phone', 'tablet'] }, label: L('Landscape', 'Liggande') },
    { row: 0, key: 'url', type: 'text', maxLength: 120, when: { device: ['browser'] }, label: L('Address', 'Adress') },
    { row: 0, key: 'dark', type: 'bool', label: L('Dark screen', 'Mörk skärm') },
  ],
  validate: d => (d.device == null || d.device in DEVICES) && bool(d.landscape) && (d.url == null || str(d.url, 120)) && bool(d.dark),
  fitKeys: ['device', 'landscape'],
  fit(it) { const s = deviceSize(it.data); return { w: Math.round(s.w), h: Math.round(s.h) }; },
  draw(c, it, ctx) {
    const d = it.data, D = DEVICES[d.device] || DEVICES.phone, screen = ctx.col(d.dark ? '#1e1e1e' : '#ffffff'), frame = ctx.col('#343a40');
    c.save();
    if (d.device === 'browser') {
      const bar = Math.min(it.h * 0.3, D.bar * SCALE);
      c.fillStyle = ctx.col('#e9ecef'); c.strokeStyle = ctx.col('#adb5bd'); c.lineWidth = 1.2; rrect(c, it.x, it.y, it.w, it.h, 8); c.fill(); c.stroke();
      ['#ff6b6b', '#fcc419', '#51cf66'].forEach((col, i) => { c.fillStyle = ctx.col(col); c.beginPath(); c.arc(it.x + 14 + i * 14, it.y + bar / 2, 4.5, 0, Math.PI * 2); c.fill(); });
      c.fillStyle = ctx.col('#ffffff'); rrect(c, it.x + 64, it.y + bar * 0.2, it.w - 80, bar * 0.6, bar * 0.3); c.fill();
      font(c, Math.round(bar * 0.32), ctx); say(c, fitText(c, '🔒 ' + (d.url || ''), it.w - 100), it.x + 76, it.y + bar / 2, ctx.col('#495057'));
      c.fillStyle = screen; c.fillRect(it.x + 1, it.y + bar, it.w - 2, it.h - bar - 1);
    } else {
      const base = D.base ? 22 : 0, bz = Math.max(0, Math.min(D.bezel * SCALE * 2, it.w / 4, (it.h - base) / 4));
      c.fillStyle = frame; rrect(c, it.x, it.y, it.w, it.h - base, D.r * SCALE + bz); c.fill();
      c.fillStyle = screen; rrect(c, it.x + bz, it.y + bz, it.w - bz * 2, it.h - base - bz * 2, D.r * SCALE); c.fill();
      if (d.device === 'phone') { c.fillStyle = frame; rrect(c, it.x + it.w / 2 - 30, it.y + bz + 8, 60, 16, 8); c.fill(); }
      if (D.base) { c.fillStyle = ctx.col('#adb5bd'); rrect(c, it.x - 24, it.y + it.h - base, it.w + 48, base, 6); c.fill(); }
    }
    c.restore();
  },
};

// ---------------------------------------------------------------- wireframe components
export const COMPONENTS = { button: [140, 44], input: [260, 44], search: [260, 44], dropdown: [220, 44], checkbox: [200, 28], radio: [200, 28], toggle: [200, 32], slider: [240, 32],
  heading: [300, 40], paragraph: [300, 84], image: [240, 160], avatar: [56, 56], card: [260, 200], navbar: [390, 56], tabs: [360, 44], list: [280, 160] };
const COMP_LABELS = {
  en: { button: 'Button', input: 'Text field', search: 'Search field', dropdown: 'Drop-down', checkbox: 'Checkbox', radio: 'Radio button', toggle: 'Switch', slider: 'Slider', heading: 'Heading', paragraph: 'Paragraph', image: 'Image', avatar: 'Avatar', card: 'Card', navbar: 'Navigation bar', tabs: 'Tabs', list: 'List' },
  sv: { button: 'Knapp', input: 'Textfält', search: 'Sökfält', dropdown: 'Rullgardinsmeny', checkbox: 'Kryssruta', radio: 'Alternativknapp', toggle: 'Brytare', slider: 'Reglage', heading: 'Rubrik', paragraph: 'Stycke', image: 'Bild', avatar: 'Profilbild', card: 'Kort', navbar: 'Navigeringsfält', tabs: 'Flikar', list: 'Lista' },
};
const wireKind = {
  id: 'ux.wire', pack: 'ux', version: 1, label: L('Wireframe part', 'Skissdel'),
  defaults: () => ({ w: 140, h: 44, data: { comp: 'button', label: 'Button', on: true } }),
  fields: [
    { row: 0, key: 'comp', type: 'select', options: Object.keys(COMPONENTS), labels: COMP_LABELS, label: L('Part', 'Del') },
    { row: 0, key: 'label', type: 'text', maxLength: 200, label: L('Text (tabs and lists: separate with ;)', 'Text (flikar och listor: skilj med ;)') },
    { row: 0, key: 'on', type: 'bool', when: { comp: ['checkbox', 'radio', 'toggle', 'button'] }, label: L('On / primary', 'På / primär') },
  ],
  validate: d => (d.comp == null || d.comp in COMPONENTS) && (d.label == null || str(d.label, 200)) && bool(d.on),
  fitKeys: ['comp'],
  fit(it) { const [w, h] = COMPONENTS[it.data.comp] || COMPONENTS.button; return { w, h }; },
  // a new kind of part gets that part's usual text, unless the user wrote their own
  change(it, key) {
    if (key !== 'comp') return;
    const all = new Set([...Object.values(COMP_LABELS.en), ...Object.values(COMP_LABELS.sv), '', 'Home;Search;Profile', 'Hem;Sök;Profil', 'First item;Second item;Third item']);
    if (all.has(it.data.label || '')) it.data.label = { tabs: 'Home;Search;Profile', list: 'First item;Second item;Third item', navbar: 'App name' }[it.data.comp] || COMP_LABELS.en[it.data.comp];
  },
  draw(c, it, ctx) {
    const d = it.data, x = it.x, y = it.y, w = it.w, h = it.h, ink = ctx.col('#343a40'), mid = ctx.col('#868e96'), line = ctx.col('#adb5bd'), fill = ctx.col('#f1f3f5');
    const label = String(d.label ?? ''), parts = label.split(';').map(s => s.trim()).filter(Boolean), on = d.on !== false, fs = Math.max(10, Math.min(16, h * 0.36));
    c.save(); c.lineWidth = 1.5; c.strokeStyle = line;
    const box = (r = 6, f = ctx.bg) => { c.fillStyle = f; rrect(c, x, y, w, h, r); c.fill(); c.stroke(); };
    font(c, fs, ctx);
    switch (d.comp) {
      case 'button': c.fillStyle = on ? ctx.col('#495057') : ctx.bg; c.strokeStyle = ink; rrect(c, x, y, w, h, Math.min(10, h / 2)); c.fill(); c.stroke(); font(c, fs, ctx, '600'); say(c, fitText(c, label, w - 16), x + w / 2, y + h / 2, on ? ctx.col('#ffffff') : ink, 'center'); break;
      case 'input': case 'search': box(); say(c, fitText(c, (d.comp === 'search' ? '🔍 ' : '') + label, w - 20), x + 12, y + h / 2, mid); break;
      case 'dropdown': box(); say(c, fitText(c, label, w - 40), x + 12, y + h / 2, ink); c.strokeStyle = ink; c.beginPath(); c.moveTo(x + w - 24, y + h / 2 - 3); c.lineTo(x + w - 18, y + h / 2 + 3); c.lineTo(x + w - 12, y + h / 2 - 3); c.stroke(); break;
      case 'checkbox': case 'radio': {
        const s = Math.min(18, h - 6), by = y + (h - s) / 2; c.strokeStyle = ink;
        if (d.comp === 'radio') { c.beginPath(); c.arc(x + s / 2, by + s / 2, s / 2, 0, Math.PI * 2); c.stroke(); if (on) { c.fillStyle = ink; c.beginPath(); c.arc(x + s / 2, by + s / 2, s / 4, 0, Math.PI * 2); c.fill(); } }
        else { rrect(c, x, by, s, s, 3); c.stroke(); if (on) { c.beginPath(); c.moveTo(x + s * 0.22, by + s * 0.5); c.lineTo(x + s * 0.42, by + s * 0.72); c.lineTo(x + s * 0.8, by + s * 0.28); c.stroke(); } }
        say(c, fitText(c, label, w - s - 10), x + s + 8, y + h / 2, ink); break;
      }
      case 'toggle': { const tw = Math.min(44, h * 1.6), th = Math.min(h - 6, 24), ty = y + (h - th) / 2; c.fillStyle = on ? ctx.col('#495057') : fill; rrect(c, x, ty, tw, th, th / 2); c.fill(); c.strokeStyle = ink; c.stroke(); c.fillStyle = ctx.bg; c.beginPath(); c.arc(on ? x + tw - th / 2 : x + th / 2, ty + th / 2, th / 2 - 3, 0, Math.PI * 2); c.fill(); say(c, fitText(c, label, w - tw - 10), x + tw + 8, y + h / 2, ink); break; }
      case 'slider': { const cy = y + h / 2; c.strokeStyle = line; c.lineWidth = 4; c.beginPath(); c.moveTo(x + 8, cy); c.lineTo(x + w - 8, cy); c.stroke(); c.strokeStyle = ink; c.beginPath(); c.moveTo(x + 8, cy); c.lineTo(x + w * 0.45, cy); c.stroke(); c.fillStyle = ctx.bg; c.lineWidth = 2; c.beginPath(); c.arc(x + w * 0.45, cy, 8, 0, Math.PI * 2); c.fill(); c.stroke(); break; }
      case 'heading': font(c, Math.min(32, h * 0.7), ctx, '700'); say(c, fitText(c, label, w), x, y + h / 2, ink); break;
      case 'paragraph': { c.fillStyle = fill; const n = Math.max(1, Math.floor(h / 16)); for (let i = 0; i < n; i++) c.fillRect(x, y + 4 + i * 16, i === n - 1 ? w * 0.6 : w, 8); break; }
      case 'image': box(4, fill); c.strokeStyle = line; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y + h); c.moveTo(x + w, y); c.lineTo(x, y + h); c.stroke(); if (label) { say(c, fitText(c, label, w - 12), x + w / 2, y + h - 12, mid, 'center'); } break;
      case 'avatar': { const r = Math.min(w, h) / 2; c.fillStyle = fill; c.beginPath(); c.arc(x + w / 2, y + h / 2, r, 0, Math.PI * 2); c.fill(); c.stroke(); c.fillStyle = line; c.beginPath(); c.arc(x + w / 2, y + h / 2 - r * 0.2, r * 0.35, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(x + w / 2, y + h / 2 + r * 0.75, r * 0.6, Math.PI, 0); c.fill(); break; }
      case 'card': { box(10); const ih = h * 0.5; c.fillStyle = fill; c.fillRect(x + 1, y + 1, w - 2, ih); font(c, 15, ctx, '600'); say(c, fitText(c, label, w - 24), x + 12, y + ih + 22, ink); c.fillStyle = fill; c.fillRect(x + 12, y + ih + 40, w * 0.7, 8); c.fillRect(x + 12, y + ih + 56, w * 0.5, 8); break; }
      case 'navbar': { c.fillStyle = fill; c.fillRect(x, y, w, h); c.strokeRect(x, y, w, h); c.strokeStyle = ink; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x + 14, y + h / 2 - 6 + i * 6); c.lineTo(x + 32, y + h / 2 - 6 + i * 6); c.stroke(); } font(c, fs, ctx, '600'); say(c, fitText(c, label, w - 100), x + w / 2, y + h / 2, ink, 'center'); c.fillStyle = line; c.beginPath(); c.arc(x + w - 26, y + h / 2, 12, 0, Math.PI * 2); c.fill(); break; }
      case 'tabs': { const n = Math.max(1, parts.length), tw = w / n; parts.forEach((p, i) => { font(c, fs, ctx, i === 0 ? '600' : ''); say(c, fitText(c, p, tw - 8), x + tw * (i + 0.5), y + h / 2 - 2, i === 0 ? ink : mid, 'center'); }); c.strokeStyle = line; c.beginPath(); c.moveTo(x, y + h - 1); c.lineTo(x + w, y + h - 1); c.stroke(); c.strokeStyle = ink; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 6, y + h - 2); c.lineTo(x + tw - 6, y + h - 2); c.stroke(); break; }
      case 'list': { const rh = Math.max(24, h / Math.max(1, parts.length)); parts.forEach((p, i) => { const ry = y + i * rh; if (ry + rh > y + h + 1) return; c.fillStyle = fill; c.beginPath(); c.arc(x + 14, ry + rh / 2, 9, 0, Math.PI * 2); c.fill(); say(c, fitText(c, p, w - 40), x + 32, ry + rh / 2, ink); if (i) { c.strokeStyle = fill; c.lineWidth = 1; c.beginPath(); c.moveTo(x, ry); c.lineTo(x + w, ry); c.stroke(); } }); break; }
      default: box();
    }
    c.restore();
  },
};

// ---------------------------------------------------------------- contrast checker
const contrastKind = {
  id: 'ux.contrast', pack: 'ux', version: 1, label: L('Contrast checker', 'Kontrastkontroll'),
  defaults: () => ({ w: 320, h: 210, data: { fg: '#495057', bg: '#ffffff', sample: 'Aa Sample text' } }),
  fields: [
    { row: 0, key: 'fg', type: 'color', label: L('Text', 'Text') }, { row: 0, key: 'bg', type: 'color', label: L('Background', 'Bakgrund') },
    { row: 0, key: 'sample', type: 'text', maxLength: 60, label: L('Sample', 'Exempel') },
  ],
  validate: d => hex(d.fg) && hex(d.bg) && (d.sample == null || str(d.sample, 60)),
  draw(c, it, ctx) {
    const d = it.data, fg = color.parse(d.fg) || [0, 0, 0], bg = color.parse(d.bg) || [255, 255, 255], ratio = color.contrast(fg, bg), lv = color.levels(ratio), l = lang(ctx);
    c.save();
    // the sample is drawn in the real colours (not adapted to dark mode: that is the point)
    c.fillStyle = color.hex(bg); c.strokeStyle = ctx.col('#ced4da'); c.lineWidth = 1.2; rrect(c, it.x, it.y, it.w, it.h, 8); c.fill(); c.stroke();
    c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    font(c, 24, ctx, '700'); say(c, fitText(c, d.sample || 'Aa', it.w - 28), it.x + 14, it.y + 28, color.hex(fg));
    font(c, 14, ctx); say(c, fitText(c, d.sample || 'Aa', it.w - 28), it.x + 14, it.y + 58, color.hex(fg));
    // the verdict on a neutral strip
    const sy = it.y + 80; c.fillStyle = ctx.bg; c.fillRect(it.x + 1, sy, it.w - 2, it.h - 81);
    const ink = ctx.col('#212529'), r = Math.floor(ratio * 100) / 100;      // WCAG: no rounding up (4.499 is not 4.5)
    font(c, 22, ctx, '700'); say(c, (l === 'sv' ? String(r.toFixed(2)).replace('.', ',') : r.toFixed(2)) + ' : 1', it.x + 14, sy + 24, ink);
    const badge = (txt, ok, bx, by) => { font(c, 12, ctx, '700'); const tw = c.measureText(txt).width + 30; c.fillStyle = ctx.col(ok ? '#d3f9d8' : '#ffe3e3'); rrect(c, bx, by, tw, 22, 11); c.fill(); say(c, (ok ? '✓ ' : '✗ ') + txt, bx + 9, by + 11, ctx.col(ok ? '#2b8a3e' : '#c92a2a')); return tw + 6; };
    let bx = it.x + 14, by = sy + 46;
    for (const [t, ok] of [['AA', lv.aa], ['AAA', lv.aaa], [l === 'sv' ? 'AA stor text' : 'AA large', lv.aaLarge], [l === 'sv' ? 'AAA stor text' : 'AAA large', lv.aaaLarge], [l === 'sv' ? 'Symboler 3:1' : 'UI parts 3:1', lv.ui]]) {
      font(c, 12, ctx, '700'); const tw = c.measureText(t).width + 36; if (bx + tw > it.x + it.w - 10) { bx = it.x + 14; by += 28; }
      bx += badge(t, ok, bx, by);
    }
    if (!lv.aa) { const best = color.textOn(bg); font(c, 12, ctx); say(c, (l === 'sv' ? 'Bäst läsbar text här: ' : 'Most readable text here: ') + (best[0] ? (l === 'sv' ? 'vit' : 'white') : (l === 'sv' ? 'svart' : 'black')), it.x + 14, by + 38, ctx.col('#868e96')); }
    c.restore();
  },
};

export const KINDS = [deviceKind, wireKind, contrastKind];
export function register(reg) { for (const k of KINDS) reg.registerKind(k); return reg; }
