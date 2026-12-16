// Sequence diagrams from plain text (a small, Mermaid-like language), for the Software & Systems pack.
//   title: Log in
//   actor U as User
//   participant API
//   U -> API: POST /login          solid line, filled head (a call)
//   API --> U: 200 OK              dashed line (a reply)
//   U ->> API: event               open head (async);  -->> dashed async
//   API -> API: check password     a message to itself
//   note over U, API: text         also: note left of X: / note right of X:
//   == Section ==                  a divider;   ...  a pause
//   # or // or %% start a comment. "\n" in a text starts a new line.
// parse() never throws: lines it doesn't understand are reported in `errors` (with their line number) and skipped.
export const LIMITS = { participants: 30, steps: 300, text: 200 };
const ARROW = /^(.+?)\s*(-->>|->>|-->|->)\s*(.+?)\s*(?::\s?(.*))?$/;
const cut = s => String(s).trim().slice(0, LIMITS.text);
const lines = s => cut(s).split('\\n').map(x => x.trim());

export function parse(text) {
  const out = { title: '', participants: [], steps: [], errors: [] }, byId = new Map();
  const err = (n, msg) => { if (out.errors.length < 50) out.errors.push({ line: n, msg }); };
  const who = (name, n, kind) => {
    let id = cut(name).replace(/^["']|["']$/g, '').trim(); let label = id;
    const as = /^(.+?)\s+as\s+(.+)$/.exec(id); if (as) { id = as[1].trim(); label = as[2].trim().replace(/^["']|["']$/g, ''); }
    if (!id) return null;
    let p = byId.get(id);
    if (!p) {
      if (out.participants.length >= LIMITS.participants) { err(n, 'too many participants'); return null; }
      p = { id, label, kind: kind || 'participant' }; byId.set(id, p); out.participants.push(p);
    } else if (kind) { p.kind = kind; if (as) p.label = label; }
    return p;
  };
  const step = (n, s) => { if (out.steps.length >= LIMITS.steps) { err(n, 'too many steps'); return; } out.steps.push(s); };
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    const n = k + 1, line = raw.trim();
    if (!line || /^(#|\/\/|%%)/.test(line)) return;
    let m;
    if ((m = /^title\s*:?\s+(.*)$/i.exec(line)) || (m = /^title:(.*)$/i.exec(line))) { out.title = cut(m[1]); return; }
    if ((m = /^(participant|actor)\s+(.+)$/i.exec(line))) { who(m[2], n, m[1].toLowerCase()); return; }
    if ((m = /^note\s+(over|left of|right of)\s+([^:]+?)\s*:\s*(.*)$/i.exec(line))) {
      const pos = m[1].toLowerCase().split(' ')[0], targets = m[2].split(',').map(s => who(s, n)).filter(Boolean);
      if (!targets.length) { err(n, 'note without a participant'); return; }
      step(n, { type: 'note', pos, targets: targets.slice(0, pos === 'over' ? 2 : 1).map(p => p.id), text: lines(m[3]) }); return;
    }
    if ((m = /^==+\s*(.*?)\s*==+$/.exec(line))) { step(n, { type: 'divider', text: cut(m[1]) }); return; }
    if (/^\.{3,}$/.test(line)) { step(n, { type: 'space' }); return; }
    if ((m = ARROW.exec(line))) {
      const a = who(m[1], n), b = who(m[3], n); if (!a || !b) return;
      step(n, { type: 'msg', from: a.id, to: b.id, text: lines(m[4] || ''), dashed: m[2].startsWith('--'), open: m[2].endsWith('>>') }); return;
    }
    err(n, 'not understood');
  });
  return out;
}

// Positions for everything, in units of the drawing (no canvas needed: `measure(text, px)` gives text widths).
export function layout(model, measure, size = 14) {
  const lh = Math.round(size * 1.35), boxH = Math.round(size * 2.6), P = model.participants, idx = new Map(P.map((p, i) => [p.id, i]));
  const tw = s => measure(s, size), widest = arr => Math.max(0, ...arr.map(tw));
  const cols = P.map(p => ({ id: p.id, label: p.label, kind: p.kind, w: Math.max(size * 5, tw(p.label) + size * 1.8) }));
  // the gap each pair of neighbours needs: their half boxes, and the labels of the messages between them
  const gap = cols.slice(1).map((c, i) => cols[i].w / 2 + c.w / 2 + size * 1.5);
  const selfRoom = cols.map(() => 0);
  for (const s of model.steps) {
    if (s.type === 'msg') {
      const a = idx.get(s.from), b = idx.get(s.to), need = widest(s.text) + size * 2.5;
      if (a === b) { selfRoom[a] = Math.max(selfRoom[a], need + size * 2); continue; }
      const lo = Math.min(a, b), hi = Math.max(a, b);
      let have = 0; for (let i = lo; i < hi; i++) have += gap[i];
      if (have < need) for (let i = lo; i < hi; i++) gap[i] += (need - have) / (hi - lo);
    } else if (s.type === 'note' && s.targets.length === 1 && s.pos !== 'over') {
      const i = idx.get(s.targets[0]), need = widest(s.text) + size * 2.5;
      if (s.pos === 'right') { if (i < gap.length) gap[i] = Math.max(gap[i], need + cols[i + 1].w / 2); else selfRoom[i] = Math.max(selfRoom[i], need); }
      else if (i > 0) gap[i - 1] = Math.max(gap[i - 1], need + cols[i - 1].w / 2);
    }
  }
  for (let i = 0; i < gap.length; i++) gap[i] = Math.max(gap[i], selfRoom[i] + cols[i + 1].w / 2);
  // left edge: room for the first box and for notes left of the first participant
  let left = (cols[0] ? cols[0].w / 2 : 0) + size;
  for (const s of model.steps) if (s.type === 'note' && s.pos === 'left' && idx.get(s.targets[0]) === 0) left = Math.max(left, widest(s.text) + size * 3);
  let x = left; cols.forEach((c, i) => { c.x = x; if (i < gap.length) x += gap[i]; });
  const lastC = cols[cols.length - 1];
  let right = lastC ? lastC.x + Math.max(lastC.w / 2, selfRoom[cols.length - 1]) + size : size * 10;
  const top = model.title ? lh * 2 : size * 0.5;
  let y = top + boxH + size * 1.4;
  const items = [];
  for (const s of model.steps) {
    const tl = s.text ? s.text.length : 0;
    if (s.type === 'msg') {
      const a = cols[idx.get(s.from)], b = cols[idx.get(s.to)], textH = (s.text.join('') ? tl : 0) * lh;
      if (a === b) { items.push({ type: 'self', x: a.x, y: y + textH, w: size * 2.6, h: size * 1.8, text: s.text, dashed: s.dashed, open: s.open }); y += textH + size * 1.8 + size * 1.4; }
      else { items.push({ type: 'msg', x1: a.x, x2: b.x, y: y + textH, text: s.text, dashed: s.dashed, open: s.open }); y += textH + size * 1.6; }
    } else if (s.type === 'note') {
      const ts = s.targets.map(id => cols[idx.get(id)]), w = widest(s.text) + size * 1.4, h = tl * lh + size * 0.8;
      let x0;
      if (s.pos === 'over') { const l = Math.min(...ts.map(c => c.x)), r = Math.max(...ts.map(c => c.x)); const ww = Math.max(w, r - l + size * 2); x0 = (l + r) / 2 - ww / 2; items.push({ type: 'note', x: x0, y, w: ww, h, text: s.text }); }
      else if (s.pos === 'left') { x0 = ts[0].x - size * 0.8 - w; items.push({ type: 'note', x: x0, y, w, h, text: s.text }); }
      else { x0 = ts[0].x + size * 0.8; items.push({ type: 'note', x: x0, y, w, h, text: s.text }); right = Math.max(right, x0 + w + size); }
      y += h + size;
    } else if (s.type === 'divider') { items.push({ type: 'divider', y: y + size * 0.4, text: s.text }); y += size * 2.4; }
    else { items.push({ type: 'space', y }); y += size * 2; }
  }
  const h = y + size * 0.6;
  for (const c of cols) right = Math.max(right, c.x + c.w / 2 + size * 0.5);
  if (model.title) right = Math.max(right, tw(model.title) + size * 2);
  return { w: Math.ceil(right), h: Math.ceil(h), size, lh, boxH, top, title: model.title, cols, items };
}
