// Strategy canvases: fixed boxes (SWOT, PESTLE, Business Model Canvas, Lean Canvas) filled from one text with headings.
//   ## Strengths          a heading names a box, in English or Swedish, or by its short key ("## S")
//   - Strong brand        the lines under it are its notes ("-", "*" and "•" are taken away)
const B = (key, en, sv, col, row, w = 1, h = 1, tint = null) => ({ key, en, sv, col, row, w, h, tint });
export const TEMPLATES = {
  swot: { cols: 2, rows: 2, boxes: [B('s', 'Strengths', 'Styrkor', 0, 0, 1, 1, '#d3f9d8'), B('w', 'Weaknesses', 'Svagheter', 1, 0, 1, 1, '#ffe3e3'),
    B('o', 'Opportunities', 'Möjligheter', 0, 1, 1, 1, '#d0ebff'), B('t', 'Threats', 'Hot', 1, 1, 1, 1, '#fff3bf')] },
  pestle: { cols: 3, rows: 2, boxes: [B('p', 'Political', 'Politiska', 0, 0), B('e', 'Economic', 'Ekonomiska', 1, 0), B('s', 'Social', 'Sociala', 2, 0),
    B('t', 'Technological', 'Teknologiska', 0, 1), B('l', 'Legal', 'Juridiska', 1, 1), B('en', 'Environmental', 'Miljömässiga', 2, 1)] },
  bmc: { cols: 10, rows: 3, boxes: [B('kp', 'Key partners', 'Nyckelpartner', 0, 0, 2, 2), B('ka', 'Key activities', 'Nyckelaktiviteter', 2, 0, 2, 1), B('kr', 'Key resources', 'Nyckelresurser', 2, 1, 2, 1),
    B('vp', 'Value propositions', 'Erbjudande', 4, 0, 2, 2, '#fff3bf'), B('cr', 'Customer relationships', 'Kundrelationer', 6, 0, 2, 1), B('ch', 'Channels', 'Kanaler', 6, 1, 2, 1),
    B('cs', 'Customer segments', 'Kundsegment', 8, 0, 2, 2), B('co', 'Cost structure', 'Kostnadsstruktur', 0, 2, 5, 1, '#ffe3e3'), B('rs', 'Revenue streams', 'Intäktsströmmar', 5, 2, 5, 1, '#d3f9d8')] },
  lean: { cols: 10, rows: 3, boxes: [B('pr', 'Problem', 'Problem', 0, 0, 2, 2), B('so', 'Solution', 'Lösning', 2, 0, 2, 1), B('km', 'Key metrics', 'Nyckeltal', 2, 1, 2, 1),
    B('uv', 'Unique value proposition', 'Unikt värdeerbjudande', 4, 0, 2, 2, '#fff3bf'), B('ua', 'Unfair advantage', 'Orättvis fördel', 6, 0, 2, 1), B('ch', 'Channels', 'Kanaler', 6, 1, 2, 1),
    B('cs', 'Customer segments', 'Kundsegment', 8, 0, 2, 2), B('co', 'Cost structure', 'Kostnadsstruktur', 0, 2, 5, 1, '#ffe3e3'), B('rs', 'Revenue streams', 'Intäktsströmmar', 5, 2, 5, 1, '#d3f9d8')] },
};
const norm = s => String(s).toLowerCase().replace(/[^a-zåäö0-9]+/g, '');

// The text with every box's heading and nothing under it, in the given language.
export const blank = (template, lang = 'en') => (TEMPLATES[template] || TEMPLATES.swot).boxes.map(b => `## ${b[lang === 'sv' ? 'sv' : 'en']}\n`).join('\n');
// Whether a text has no notes, only headings (so it can be swapped when the template changes).
export const isBlank = text => String(text || '').split(/\r?\n/).every(l => !l.trim() || /^#{1,3}\s/.test(l.trim()));

export function parseSections(text, template) {
  const t = TEMPLATES[template] || TEMPLATES.swot, notes = Object.fromEntries(t.boxes.map(b => [b.key, []])), errors = [];
  const find = h => { const n = norm(h); return t.boxes.find(b => norm(b.key) === n || norm(b.en) === n || norm(b.sv) === n || (n.length >= 4 && (norm(b.en).startsWith(n) || norm(b.sv).startsWith(n)))); };
  let cur = null;
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    const line = raw.trim(); if (!line) return;
    const h = /^#{1,3}\s*(.+)$/.exec(line);
    // an unknown heading is reported once; its notes are skipped quietly (cur = false), unlike notes before any heading (null)
    if (h) { const b = find(h[1]); cur = b ? b.key : false; if (!b && errors.length < 20) errors.push({ line: k + 1, heading: h[1].slice(0, 40) }); return; }
    if (cur === false) return;
    if (!cur) { if (errors.length < 20) errors.push({ line: k + 1 }); return; }
    if (notes[cur].length < 40) notes[cur].push(line.replace(/^[-*•]\s*/, '').slice(0, 200));
  });
  return { template: t, notes, errors };
}
