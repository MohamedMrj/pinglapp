// UML class boxes and database tables from plain text, for the Software & Systems pack.
//
// Class:                         Table (entity):
//   <<interface>> Shape            users
//   ---                            id uuid PK
//   + area(): number               team_id uuid FK
//   + name: string                 email text UQ NN
//   - count: int $  (static)       created timestamptz
// Without "---" lines, members with "(" go to the methods compartment and the rest to the attributes.
// "abstract" (or *Name*) makes a name italic; "static" (or a trailing $) underlines a member.
const MAX_LINES = 80, MAX_LEN = 160;
const VIS = { '+': 'public', '-': 'private', '#': 'protected', '~': 'package' };
const clean = s => String(s).replace(/\t/g, ' ').trim().slice(0, MAX_LEN);
const isSep = s => /^(-{2,}|={2,}|_{2,})$/.test(s.trim());
const textLines = text => String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').slice(0, MAX_LINES + 20);

export function parseClass(text) {
  const rows = textLines(text);
  let i = 0; while (i < rows.length && !rows[i].trim()) i++;
  let head = clean(rows[i] || ''), stereo = '', abstract = false;
  const st = /^(?:<<\s*([^>]*?)\s*>>|«\s*([^»]*?)\s*»)\s*(.*)$/.exec(head);
  if (st) { stereo = clean(st[1] ?? st[2]); head = st[3].trim(); }
  if (/^abstract\s+/i.test(head)) { abstract = true; head = head.replace(/^abstract\s+/i, ''); }
  const it = /^\*(.+)\*$/.exec(head); if (it) { abstract = true; head = it[1].trim(); }
  const sections = [[]]; let explicit = false, count = 0;
  for (const raw of rows.slice(i + 1)) {
    if (isSep(raw)) { explicit = true; if (sections.length < 8) sections.push([]); continue; }
    const s = clean(raw); if (!s) continue;
    if (++count > MAX_LINES) break;
    sections[sections.length - 1].push(member(s));
  }
  // "---" right after the name opens the first compartment; it doesn't add an empty one before it
  if (explicit && sections[0].length === 0) sections.shift();
  let out = sections;
  if (!explicit) { const all = sections.flat(); out = [all.filter(m => !m.method), all.filter(m => m.method)]; }
  while (out.length < 2) out.push([]);
  return { name: head || '?', stereo, abstract, sections: out.slice(0, 6) };
}
function member(s) {
  let text = s, vis = '', isStatic = false, isAbstract = false;
  if (VIS[text[0]] && text.length > 1) { vis = VIS[text[0]]; text = text[0] + ' ' + text.slice(1).trim(); }
  if (/(^|\s)static\s+/.test(text)) { isStatic = true; text = text.replace(/(^|\s)static\s+/, '$1'); }
  if (/\s*\$$/.test(text)) { isStatic = true; text = text.replace(/\s*\$$/, ''); }
  if (/(^|\s)abstract\s+/.test(text)) { isAbstract = true; text = text.replace(/(^|\s)abstract\s+/, '$1'); }
  const it = /^([+\-#~]\s)?\*(.+)\*$/.exec(text); if (it) { isAbstract = true; text = (it[1] || '') + it[2]; }
  return { text: text.trim(), vis, static: isStatic, abstract: isAbstract, method: /\(/.test(text) };
}

const FLAGS = new Set(['PK', 'FK', 'UQ', 'NN', 'AI']);
export function parseTable(text) {
  const rows = textLines(text);
  let i = 0; while (i < rows.length && !rows[i].trim()) i++;
  const name = clean(rows[i] || '') || '?', cols = [];
  for (const raw of rows.slice(i + 1)) {
    if (isSep(raw)) continue;
    const s = clean(raw); if (!s) continue;
    if (cols.length >= MAX_LINES) break;
    const words = s.split(/\s+/), flags = [];
    while (words.length > 1 && FLAGS.has(words[words.length - 1].toUpperCase())) flags.unshift(words.pop().toUpperCase());
    const [col, ...type] = words;
    cols.push({ name: col, type: type.join(' '), pk: flags.includes('PK'), fk: flags.includes('FK'), flags: flags.filter(f => f !== 'PK' && f !== 'FK') });
  }
  return { name, cols };
}

// Sizes of the box, measured with `measure(text, px, italic, bold)`.
export function layoutClass(model, measure, size = 14) {
  const lh = Math.round(size * 1.45), pad = Math.round(size * 0.7);
  const headLines = (model.stereo ? 1 : 0) + 1;
  const wHead = Math.max(model.stereo ? measure('«' + model.stereo + '»', size * 0.85) : 0, measure(model.name, size, model.abstract, true));
  const wRows = Math.max(0, ...model.sections.flat().map(m => measure(m.text, size, m.abstract)));
  const w = Math.ceil(Math.max(size * 7, wHead, wRows) + pad * 2);
  const headH = headLines * lh + pad, secH = model.sections.map(sec => Math.max(sec.length * lh, size * 0.6) + pad);
  return { w, h: Math.ceil(headH + secH.reduce((a, b) => a + b, 0)), lh, pad, headH, secH };
}
export function layoutTable(model, measure, size = 14) {
  const lh = Math.round(size * 1.55), pad = Math.round(size * 0.7), key = Math.round(size * 1.6);
  const wName = Math.max(0, ...model.cols.map(c => measure(c.name, size, false, c.pk)));
  const wType = Math.max(0, ...model.cols.map(c => measure([c.type, ...c.flags].filter(Boolean).join(' '), size * 0.9)));
  const w = Math.ceil(Math.max(size * 8, measure(model.name, size, false, true) + pad * 2, key + wName + size * 1.2 + wType + pad * 2));
  return { w, h: Math.ceil(lh + pad + Math.max(1, model.cols.length) * lh + pad / 2), lh, pad, key, nameW: wName };
}
