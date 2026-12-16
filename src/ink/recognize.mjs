// Handwriting recognition for the whiteboard: offline, deterministic, no model to download.
//
// - Each character is matched with the $P point-cloud method (Vatavu, Anthony & Wobbrock, 2012; this is an own
//   implementation of the published algorithm): the ink is resampled to N points, scaled and centred, and compared
//   with templates as a cloud of points, so stroke order, direction and number don't matter.
// - Built-in templates are drawn from simple glyph shapes (digits, a-z, å ä ö and common maths symbols). Templates
//   learned from the user's own handwriting (see learn) are kept on the device and win over built-in ones.
// - read() groups strokes into lines and characters and reads the layout: spaces between words, superscripts
//   (exponents) and fractions (a bar with something above and below). It gives plain text and a TeX formula.
//
// Strokes are arrays of [x, y, ...] points in board coordinates (y down). Nothing here changes the board.

const N = 32;

// ---------------------------------------------------------------- glyphs for the built-in templates (box 0..100, y down)
const line = (x1, y1, x2, y2, n = 8) => Array.from({ length: n + 1 }, (_, i) => [x1 + (x2 - x1) * i / n, y1 + (y2 - y1) * i / n]);
// an arc of an ellipse, angles in degrees, clockwise from +x on the screen (90 is down); a0 > a1 runs the other way
const arc = (cx, cy, rx, ry, a0, a1) => {
  const n = Math.max(6, Math.round(Math.abs(a1 - a0) / 12));
  return Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
};
const poly = (...xy) => { const out = []; for (let i = 0; i + 3 < xy.length; i += 2) out.push(...line(xy[i], xy[i + 1], xy[i + 2], xy[i + 3]).slice(i ? 1 : 0)); return out; };
const join = (...parts) => parts.flat();
const ring = (cx, cy, r) => arc(cx, cy, r, r, 0, 360);
const dot = (x, y) => ring(x, y, 3);

// Each entry: [character, kind, strokes]. Kinds: 'd' digit, 'o' operator or symbol, 'l' letter. Several entries may
// share a character (variants).
export const GLYPHS = [
  ['0', 'd', [arc(50, 50, 33, 50, -90, 270)]],
  ['1', 'd', [poly(32, 22, 55, 0, 55, 100)]],
  ['1', 'd', [line(55, 0, 55, 100), line(54, 2, 30, 24)]],
  ['2', 'd', [join(arc(50, 30, 30, 28, 180, 400), poly(73, 48, 18, 100, 85, 100))]],
  ['3', 'd', [join(arc(50, 27, 28, 25, 200, 450), arc(50, 73, 30, 27, 270, 520))]],
  ['4', 'd', [poly(62, 0, 12, 68, 88, 68), line(64, 30, 64, 100)]],
  ['4', 'd', [poly(20, 0, 15, 60, 80, 60), line(70, 10, 70, 100)]],
  ['5', 'd', [join(poly(80, 0, 26, 0, 22, 44), arc(48, 68, 30, 30, 230, 510))]],
  ['6', 'd', [join(poly(72, 0, 20, 68), arc(50, 70, 30, 30, 180, -180))]],
  ['7', 'd', [poly(12, 0, 88, 0, 40, 100)]],
  ['7', 'd', [poly(12, 0, 88, 0, 40, 100), line(35, 50, 75, 50)]],
  ['8', 'd', [ring(50, 25, 24), arc(50, 74, 28, 26, 0, 360)]],
  ['9', 'd', [arc(45, 30, 28, 28, 0, 360), line(73, 30, 68, 100)]],
  ['+', 'o', [line(50, 10, 50, 90), line(10, 50, 90, 50)]],
  ['-', 'o', [line(10, 50, 90, 50)]],
  ['=', 'o', [line(10, 35, 90, 35), line(10, 65, 90, 65)]],
  ['(', 'o', [arc(88, 50, 55, 55, 235, 125)]],
  [')', 'o', [arc(12, 50, 55, 55, -55, 55)]],
  ['<', 'o', [poly(85, 10, 15, 50, 85, 90)]],
  ['>', 'o', [poly(15, 10, 85, 50, 15, 90)]],
  ['/', 'o', [line(80, 0, 20, 100)]],
  ['√', 'o', [poly(5, 60, 20, 50, 40, 100, 60, 0, 100, 0)]],
  ['?', 'o', [join(arc(50, 28, 25, 25, 200, 450), line(50, 53, 50, 75)), dot(50, 95)]],
  ['!', 'o', [line(50, 0, 50, 75), dot(50, 95)]],
  ['a', 'l', [arc(45, 62, 30, 36, 0, 360), line(75, 28, 75, 100)]],
  ['b', 'l', [line(20, 0, 20, 100), arc(48, 68, 28, 32, 0, 360)]],
  ['c', 'l', [arc(55, 50, 35, 45, 320, 40)]],
  ['d', 'l', [arc(45, 68, 28, 32, 0, 360), line(75, 0, 75, 100)]],
  ['e', 'l', [line(20, 55, 80, 55), arc(50, 55, 30, 42, 0, -320)]],
  ['f', 'l', [join(arc(66, 20, 16, 20, 330, 180), line(50, 20, 50, 100)), line(28, 45, 72, 45)]],
  ['g', 'l', [arc(45, 32, 28, 30, 0, 360), join(line(73, 8, 73, 85), arc(50, 85, 23, 15, 0, 180))]],
  ['h', 'l', [line(20, 0, 20, 100), join(arc(48, 58, 28, 25, 180, 360), line(76, 58, 76, 100))]],
  ['i', 'l', [line(50, 32, 50, 100), dot(50, 8)]],
  ['j', 'l', [join(line(58, 32, 58, 88), arc(42, 88, 16, 12, 0, 180)), dot(58, 8)]],
  ['k', 'l', [line(20, 0, 20, 100), poly(75, 35, 20, 70, 78, 100)]],
  ['l', 'l', [line(50, 0, 50, 100)]],
  ['m', 'l', [line(10, 30, 10, 100), join(arc(30, 46, 20, 16, 180, 360), line(50, 46, 50, 100)), join(arc(70, 46, 20, 16, 180, 360), line(90, 46, 90, 100))]],
  ['n', 'l', [line(20, 30, 20, 100), join(arc(48, 52, 28, 22, 180, 360), line(76, 52, 76, 100))]],
  ['o', 'l', [arc(50, 50, 38, 38, 0, 360)]],
  ['p', 'l', [line(20, 30, 20, 100), arc(48, 50, 28, 20, 0, 360)]],
  ['q', 'l', [line(76, 30, 76, 100), arc(48, 50, 28, 20, 0, 360)]],
  ['r', 'l', [line(25, 30, 25, 100), arc(52, 50, 27, 20, 180, 320)]],
  ['s', 'l', [join(arc(50, 30, 28, 20, 330, 90), arc(50, 70, 28, 20, 270, 510))]],
  ['t', 'l', [line(45, 0, 45, 100), line(20, 32, 75, 32)]],
  ['u', 'l', [join(line(20, 30, 20, 70), arc(48, 70, 28, 30, 180, 0)), line(76, 30, 76, 100)]],
  ['v', 'l', [poly(15, 30, 50, 100, 85, 30)]],
  ['w', 'l', [poly(5, 30, 25, 100, 50, 45, 75, 100, 95, 30)]],
  ['x', 'l', [line(20, 30, 80, 100), line(80, 30, 20, 100)]],
  ['y', 'l', [line(20, 20, 52, 66), line(82, 20, 35, 110)]],
  ['z', 'l', [poly(20, 30, 80, 30, 20, 100, 80, 100)]],
  ['å', 'l', [arc(45, 66, 30, 32, 0, 360), line(75, 34, 75, 100), ring(48, 12, 10)]],
  ['ä', 'l', [arc(45, 66, 30, 32, 0, 360), line(75, 34, 75, 100), dot(32, 10), dot(62, 10)]],
  ['ö', 'l', [arc(50, 64, 36, 34, 0, 360), dot(34, 10), dot(66, 10)]],
];
export const KIND = Object.fromEntries(GLYPHS.map(([ch, k]) => [ch, k]));

// ---------------------------------------------------------------- $P point clouds
function boxOf(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const st of strokes) for (const p of st) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
const pathLen = strokes => strokes.reduce((s, st) => s + st.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - st[i - 1][0], p[1] - st[i - 1][1]) : 0), 0), 0);
function resample(strokes, n = N) {
  const L = pathLen(strokes), I = L / (n - 1), out = [];
  if (!(L > 0)) { const p = strokes.flat()[0] || [0, 0]; return Array.from({ length: n }, () => [p[0], p[1]]); }
  let D = 0;
  strokes.forEach(st => {
    if (!st.length) return;
    if (!out.length) out.push([st[0][0], st[0][1]]);
    let prev = [st[0][0], st[0][1]];
    for (let i = 1; i < st.length; i++) {
      let cur = [st[i][0], st[i][1]], d = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]);
      while (D + d >= I && d > 0 && out.length < n) {
        const k = (I - D) / d, q = [prev[0] + k * (cur[0] - prev[0]), prev[1] + k * (cur[1] - prev[1])];
        out.push(q); prev = q; d = Math.hypot(cur[0] - prev[0], cur[1] - prev[1]); D = 0;
      }
      D += d; prev = cur;
    }
  });
  const last = strokes.flat().at(-1) || [0, 0];
  while (out.length < n) out.push([last[0], last[1]]);
  return out.slice(0, n);
}
// scale to a unit box (keeping the shape) and centre on the middle of the points
function normalize(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const s = Math.max(x1 - x0, y1 - y0) || 1;
  const q = pts.map(([x, y]) => [(x - x0) / s, (y - y0) / s]);
  const cx = q.reduce((a, p) => a + p[0], 0) / q.length, cy = q.reduce((a, p) => a + p[1], 0) / q.length;
  return q.map(([x, y]) => [x - cx, y - cy]);
}
export const cloud = strokes => normalize(resample(strokes.filter(s => s && s.length)));
// Dots and rings (on i, j, !, ?, ä, ö, å) are only a few points of the cloud, so they are matched apart: a character
// is its body plus a signature of its marks: 'a' a dot or ring above, 'b' one below, 'm' one in the middle. A template only
// matches ink with the same signature.
export function split(strokes) {
  strokes = strokes.filter(s => s && s.length);
  const bx = boxOf(strokes), big = Math.max(bx.w, bx.h) || 1;
  const marks = [], body = [];
  for (const s of strokes) { const b = boxOf([s]); (Math.max(b.w, b.h) < big * 0.3 && strokes.length > 1 ? marks : body).push({ s, b }); }
  if (!body.length) return { body: strokes, sig: '' };
  const bb = boxOf(body.map(x => x.s));
  const sig = marks.map(({ b }) => { const cy = b.y + b.h / 2; return cy < bb.y + bb.h * 0.3 ? 'a' : cy > bb.y + bb.h * 0.7 ? 'b' : 'm'; }).sort().join('');
  return { body: body.map(x => x.s), sig };
}
function cloudDistance(a, b, start) {
  const n = a.length, used = new Uint8Array(n);
  let sum = 0, i = start;
  do {
    let min = Infinity, idx = -1;
    for (let j = 0; j < n; j++) if (!used[j]) { const d = (a[i][0] - b[j][0]) ** 2 + (a[i][1] - b[j][1]) ** 2; if (d < min) { min = d; idx = j; } }
    used[idx] = 1;
    sum += (1 - ((i - start + n) % n) / n) * Math.sqrt(min);
    i = (i + 1) % n;
  } while (i !== start);
  return sum;
}
export function match(a, b) {
  const n = a.length, step = Math.max(1, Math.floor(Math.pow(n, 0.5)));
  let min = Infinity;
  for (let i = 0; i < n; i += step) min = Math.min(min, cloudDistance(a, b, i), cloudDistance(b, a, i));
  return min;
}
const BUILTIN = GLYPHS.map(([ch, kind, strokes]) => { const { body, sig } = split(strokes); return { ch, kind, sig, cloud: cloud(body) }; });

// ---------------------------------------------------------------- learned templates (kept by the page on the device)
const MAX_LEARNED = 400;
const okCh = ch => typeof ch === 'string' && [...ch].length === 1 && !/\s/.test(ch);
export function cleanLearned(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(t => t && okCh(t.ch) && Array.isArray(t.cloud) && t.cloud.length === N && t.cloud.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])))
    .map(t => ({ ch: t.ch, sig: typeof t.sig === 'string' && /^[abm]{0,4}$/.test(t.sig) ? t.sig : '', cloud: t.cloud.map(p => [p[0], p[1]]) })).slice(-MAX_LEARNED);
}
const round3 = v => Math.round(v * 1000) / 1000;
// After the user corrects a reading: the character groups of `reading` paired with the characters of `text` (spaces
// and line breaks ignored). Returns the learned list with the new templates, or null when the counts don't match.
export function learn(reading, text, learned = []) {
  const chars = [...String(text || '')].filter(c => !/\s/.test(c)), groups = reading.groups;
  if (!chars.length || chars.length !== groups.length) return null;
  const add = groups.map((g, i) => { const { body, sig } = split(g.strokes); return { ch: chars[i], sig, cloud: cloud(body).map(p => [round3(p[0]), round3(p[1])]) }; });
  return cleanLearned([...cleanLearned(learned), ...add]);
}

// ---------------------------------------------------------------- one character
// Candidates for one group of strokes, best first: [{ ch, d }]. mode 'math' prefers digits and operators, 'text'
// letters; templates learned from this user count a little more than built-in ones.
export function classify(strokes, { learned = [], mode = 'text', k = 3 } = {}) {
  const { body, sig } = split(strokes), c = cloud(body), best = new Map(), mine = cleanLearned(learned);
  const weigh = (ch, kind, d) => d * (kind === 'learned' ? 0.85 : mode === 'math' ? (kind === 'l' && !'xyzabcnt'.includes(ch) ? 1.15 : 1) : kind === 'd' || kind === 'o' ? 1.08 : 1);
  // the templates with these marks; ink with marks no template has (a stray dot) is read by its body alone
  const same = t => t.sig === sig, fits = BUILTIN.some(same) || mine.some(same) ? same : t => t.sig === '';
  for (const t of BUILTIN) if (fits(t)) { const d = weigh(t.ch, t.kind, match(c, t.cloud)); if (!best.has(t.ch) || d < best.get(t.ch)) best.set(t.ch, d); }
  for (const t of mine) if (fits(t)) { const d = weigh(t.ch, 'learned', match(c, t.cloud)); if (!best.has(t.ch) || d < best.get(t.ch)) best.set(t.ch, d); }
  return [...best].map(([ch, d]) => ({ ch, d })).sort((a, b) => a.d - b.d).slice(0, k);
}

// ---------------------------------------------------------------- layout: lines, characters, spaces, exponents, fractions
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
// Lines, top to bottom: a stroke starts a new line only when there is a clear gap above it. Exponents sit close to
// their line; a fraction's denominator may sit further below its bar.
const flatBar = b => b.h < b.w * 0.2;
function lines(strokes) {
  const items = strokes.map(s => ({ s, b: boxOf([s]) })).sort((a, b) => a.b.y - b.b.y), out = [];
  const H = median(items.map(i => Math.max(i.b.h, i.b.w))) || 1;
  for (const it of items) {
    const ln = out.at(-1);
    const underBar = ln && ln.bars.some(b => it.b.x + it.b.w / 2 > b.x && it.b.x + it.b.w / 2 < b.x + b.w && it.b.y - (b.y + b.h) < H * 1.2);
    if (ln && (it.b.y <= ln.y1 + H * 0.3 || underBar)) { ln.strokes.push(it.s); ln.y1 = Math.max(ln.y1, it.b.y + it.b.h); }
    else out.push({ strokes: [it.s], y1: it.b.y + it.b.h, bars: [] });
    if (flatBar(it.b) && it.b.w > H * 0.9) out.at(-1).bars.push(it.b);
  }
  return out.map(l => l.strokes);
}
// Characters on one line: strokes that overlap horizontally belong together (the two bars of "=", the dot on "i"),
// and so do strokes that cross ("+") or a stem that touches a bowl (a, b, d, p, q).
function chars(strokes) {
  const items = strokes.map(s => ({ s, b: boxOf([s]) })).sort((a, b) => a.b.x - b.b.x), out = [];
  const H = Math.max(...items.map(i => i.b.h), 1);
  for (const it of items) {
    const g = out.at(-1), ov = g ? Math.min(g.x1, it.b.x + it.b.w) - Math.max(g.x0, it.b.x) : -1;
    const narrow = g ? Math.min(g.x1 - g.x0, it.b.w) : 0;
    const vov = g ? Math.min(g.y1, it.b.y + it.b.h) - Math.max(g.y0, it.b.y) : -1;
    const stem = g && (it.b.w < H * 0.2 || g.x1 - g.x0 < H * 0.2) && ov > -H * 0.08 && vov > H * 0.3;
    const cross = g && ov >= 0 && vov >= 0 && it.b.x >= g.x0 - 1 && it.b.x + it.b.w <= g.x1 + 1;
    if (g && (stem || cross || ov >= Math.max(1, Math.min(narrow * 0.35, 12)))) {
      g.strokes.push(it.s); g.x0 = Math.min(g.x0, it.b.x); g.x1 = Math.max(g.x1, it.b.x + it.b.w); g.y0 = Math.min(g.y0, it.b.y); g.y1 = Math.max(g.y1, it.b.y + it.b.h);
    } else out.push({ strokes: [it.s], x0: it.b.x, x1: it.b.x + it.b.w, y0: it.b.y, y1: it.b.y + it.b.h });
  }
  return out.map(g => ({ strokes: g.strokes, box: boxOf(g.strokes) }));
}
// Fraction bars on a line: long flat strokes with ink wholly above and wholly below them, inside their width.
// Returns the bars with their numerator and denominator strokes, and the strokes left over.
function fractions(strokes) {
  const items = strokes.map(s => ({ s, b: boxOf([s]) }));
  const H = median(items.map(i => Math.max(i.b.w, i.b.h))) || 1, taken = new Set(), out = [];
  const bars = items.filter(i => flatBar(i.b) && i.b.w > H * 0.9).sort((a, b) => b.b.w - a.b.w);
  for (const bar of bars) {
    if (taken.has(bar)) continue;
    const inside = items.filter(o => o !== bar && !taken.has(o) && o.b.x + o.b.w / 2 > bar.b.x && o.b.x + o.b.w / 2 < bar.b.x + bar.b.w);
    const num = inside.filter(o => o.b.y + o.b.h <= bar.b.y + 2), den = inside.filter(o => o.b.y >= bar.b.y + bar.b.h - 2);
    if (!num.length || !den.length) continue;
    for (const o of [bar, ...num, ...den]) taken.add(o);
    out.push({ bar: bar.b, barStroke: bar.s, num: num.map(o => o.s), den: den.map(o => o.s) });
  }
  return { fracs: out, rest: items.filter(i => !taken.has(i)).map(i => i.s) };
}
const TEX = { '·': '\\cdot ', '√': '\\sqrt', '%': '\\%' };
// Read strokes: { text, tex, mode, groups: [{ box, strokes, cands }] } in reading order. The groups are the
// characters the text is made of (a fraction bar counts as one), for learn(). mode: 'text', 'math', or 'auto' (the
// one the result looks like).
export function read(strokes, { learned = [], mode = 'auto' } = {}) {
  strokes = (strokes || []).filter(s => Array.isArray(s) && s.length && s.every(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])));
  if (!strokes.length) return { text: '', tex: '', mode: mode === 'math' ? 'math' : 'text', groups: [] };
  if (mode === 'auto') {
    const first = read(strokes, { learned, mode: 'text' });
    return first.score.math >= first.score.letters ? Object.assign(read(strokes, { learned, mode: 'math' }), { mode: 'math' }) : Object.assign(first, { mode: 'text' });
  }
  const groups = [], textLines = [], texLines = [], score = { math: 0, letters: 0 };
  for (const lineStrokes of lines(strokes)) {
    const { fracs, rest } = fractions(lineStrokes);
    const gs = chars(rest);
    const all = [...gs, ...fracs.flatMap(f => [...chars(f.num), ...chars(f.den)])];
    const H = median(all.map(g => g.box.h).filter(h => h > 0)) || 1;
    const bottom = Math.max(...all.map(g => g.box.y + g.box.h));
    const read1 = g => {
      if (Math.max(g.box.w, g.box.h) < H * 0.3) {
        if (g.strokes.length === 2) return [{ ch: ':', d: 0 }];
        const cy = g.box.y + g.box.h / 2;
        return [{ ch: mode === 'math' || cy < bottom - H * 0.25 ? '·' : '.', d: 0 }, { ch: '.', d: 0.1 }, { ch: ',', d: 0.2 }];
      }
      return classify(g.strokes, { learned, mode });
    };
    const one = g => { const cands = read1(g), ch = cands[0].ch; groups.push({ box: g.box, strokes: g.strokes, cands }); if (KIND[ch] === 'd' || KIND[ch] === 'o' || ch === '·') score.math++; else if (KIND[ch] === 'l') score.letters++; return ch; };
    // units in reading order: characters and whole fractions
    const units = [...gs.map(g => ({ g, box: g.box })), ...fracs.map(f => ({ f, box: f.bar }))].sort((a, b) => a.box.x - b.box.x);
    const gaps = units.slice(1).map((u, i) => u.box.x - (units[i].box.x + units[i].box.w)).filter(d => d > 0);
    const space = Math.max(H * 0.45, (median(gaps) || 0) * 2.2);
    let text = '', tex = '', prev = null;
    for (const u of units) {
      if (prev && u.box.x - (prev.box.x + prev.box.w) > space) { text += ' '; tex += '\\ '; }
      if (u.f) {
        const side = list => chars(list).map(one).join('');
        const n = side(u.f.num), d = side(u.f.den);
        groups.push({ box: u.f.bar, strokes: [u.f.barStroke], cands: [{ ch: '/', d: 0 }] });
        text += `(${n})/(${d})`; tex += `\\frac{${n}}{${d}}`; score.math += 2;
      } else {
        const g = u.g, ch = one(g), p = prev && prev.g;
        // an exponent: smaller than the character before it, with its bottom above that character's middle
        const sup = p && !/[=+\-<>]/.test(text.slice(-1)) && g.box.h < p.box.h * 0.75 && g.box.y + g.box.h < p.box.y + p.box.h * 0.6 && !/[.·:]/.test(ch);
        if (sup) { text += '^' + ch; tex += `^{${TEX[ch] || ch}}`; score.math++; }
        else { text += ch; tex += TEX[ch] || ch; }
      }
      prev = u;
    }
    textLines.push(text); texLines.push(tex.trim());
  }
  return { text: textLines.join('\n'), tex: texLines.join(' \\\\ '), mode, groups, score };
}

// The plain reading (as shown, and as the user may correct it) as TeX for a formula: (a)/(b) is a fraction, ^ raises
// the next character (or run of digits), · multiplies, √ is a root; spaces go, lines are joined with \\.
export function toTex(text) {
  return String(text || '').split('\n').map(l => l.replace(/\s+/g, '')
    .replace(/\(([^()]*)\)\/\(([^()]*)\)/g, (_, a, b) => `\\frac{${a}}{${b}}`)
    .replace(/\^([0-9]+|[^\s{])/g, (_, x) => `^{${x}}`)
    .replace(/·/g, '\\cdot ').replace(/√/g, '\\sqrt').trim()).filter(Boolean).join(' \\\\ ');
}
