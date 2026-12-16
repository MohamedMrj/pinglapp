// Story structures: the tension curve of a template and the beats written as text, placed along it.
//   Ordinary world: Frodo in the Shire      a beat, placed evenly after the one before
//   25% Inciting incident                   or at a place in the story (0-100 %)
//   @ The call to adventure                 a line starting with "@" or "!" is a turning point (drawn bigger)
const S = (en, sv, at) => ({ en, sv, at });
export const TEMPLATES = {
  // tension (0-1) at points along the story (0-1); stages with where they start
  three: { curve: [[0, 0.15], [0.25, 0.35], [0.5, 0.55], [0.75, 0.9], [0.88, 0.6], [1, 0.2]],
    stages: [S('Act 1: Setup', 'Akt 1: Presentation', 0), S('Act 2: Confrontation', 'Akt 2: Konfrontation', 0.25), S('Act 3: Resolution', 'Akt 3: Upplösning', 0.75)] },
  freytag: { curve: [[0, 0.15], [0.15, 0.2], [0.5, 0.9], [0.8, 0.35], [1, 0.25]],
    stages: [S('Exposition', 'Exposition', 0), S('Rising action', 'Stigande handling', 0.15), S('Climax', 'Klimax', 0.42), S('Falling action', 'Fallande handling', 0.55), S('Resolution', 'Upplösning', 0.82)] },
  hero: { curve: [[0, 0.3], [0.15, 0.35], [0.25, 0.5], [0.45, 0.25], [0.6, 0.1], [0.72, 0.85], [0.85, 0.55], [1, 0.3]],
    stages: [S('Ordinary world', 'Vardagen', 0), S('Call to adventure', 'Kallelsen', 0.12), S('Crossing the threshold', 'Över tröskeln', 0.25), S('Tests and allies', 'Prövningar och vänner', 0.33),
      S('The ordeal', 'Den stora prövningen', 0.55), S('Reward', 'Belöningen', 0.65), S('The road back', 'Vägen tillbaka', 0.75), S('Return', 'Hemkomsten', 0.9)] },
  free: { curve: [[0, 0.2], [0.5, 0.6], [1, 0.4]], stages: [] },
};
export const MAX_BEATS = 30;

// The curve's height at t (0-1): a smooth (monotone cubic) curve through the template's points.
export function tension(template, t) {
  const c = (TEMPLATES[template] || TEMPLATES.three).curve; t = Math.max(0, Math.min(1, t));
  let i = 0; while (i < c.length - 2 && t > c[i + 1][0]) i++;
  const [x0, y0] = c[i], [x1, y1] = c[i + 1], u = (t - x0) / (x1 - x0 || 1), s = u * u * (3 - 2 * u);   // smoothstep between points
  return y0 + (y1 - y0) * s;
}

export function parseBeats(text) {
  const beats = [];
  for (const raw of String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n')) {
    let line = raw.trim(); if (!line || /^(#|\/\/)/.test(line)) continue;
    if (beats.length >= MAX_BEATS) break;
    let at = null, key = false, m;
    // "! 25% Beat" and "25% ! Beat" both work
    if ((m = /^[@!]\s*(.*)$/.exec(line))) { key = true; line = m[1]; }
    if ((m = /^(\d{1,3}(?:[.,]\d+)?)\s*%\s*(.*)$/.exec(line))) { at = Math.min(100, Number(m[1].replace(',', '.'))) / 100; line = m[2]; }
    if (!key && (m = /^[@!]\s*(.*)$/.exec(line))) { key = true; line = m[1]; }
    let title = line, note = '';
    if ((m = /^([^:]{1,60}):\s+(.+)$/.exec(line))) { title = m[1]; note = m[2]; }
    beats.push({ title: title.trim().slice(0, 60), note: note.trim().slice(0, 120), at, key });
  }
  // beats without a place are spread evenly between the fixed ones
  const n = beats.length; let i = 0;
  while (i < n) {
    if (beats[i].at != null) { i++; continue; }
    let j = i; while (j < n && beats[j].at == null) j++;
    const prev = i > 0 ? beats[i - 1].at : null, next = j < n ? beats[j].at : null, count = j - i;
    for (let k = 0; k < count; k++) {
      let at;
      if (prev == null && next == null) at = count === 1 ? 0.5 : 0.05 + 0.9 * k / (count - 1);           // nothing fixed: spread over the story
      else if (prev == null) { const a = Math.min(0.05, next); at = a + (next - a) * k / count; }         // before the first fixed beat
      else if (next == null) { const b = Math.max(prev, 0.95); at = prev + (b - prev) * (k + 1) / count; } // after the last one
      else at = prev + (next - prev) * (k + 1) / (count + 1);                                              // between two
      beats[i + k].at = at;
    }
    i = j;
  }
  return beats.map(b => ({ ...b, at: Math.max(0, Math.min(1, b.at)) }));
}
