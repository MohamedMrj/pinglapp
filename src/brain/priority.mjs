// A priority chart (e.g. value against effort) for the Brainstorming pack: ideas written as "Name: x, y", drawn as dots.
//   Dark mode: 8, 3          (x = 8, y = 3)
//   Offline sync: 6,5; 9     (decimal comma: separate the two numbers with ";" or ", ")
// Scores go from 0 to `max` (10 by default). Lines that don't read are reported.
export const MAX_ITEMS = 60;
const num = s => { const t = String(s).trim().replace(/\s/g, ''); if (!/^-?\d+([.,]\d+)?$/.test(t)) return null; return Number(t.replace(',', '.')); };

export function parse(text, max = 10) {
  const items = [], errors = [];
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    const line = raw.trim(); if (!line || /^(#|\/\/)/.test(line)) return;
    if (items.length >= MAX_ITEMS) return;
    const c = line.lastIndexOf(':');
    const parts = c > 0 ? line.slice(c + 1).trim().split(/\s*;\s*|,\s+|\s+/).filter(Boolean) : [];
    if (parts.length === 1 && /^\d+,\d+$/.test(parts[0])) parts.splice(0, 1, ...parts[0].split(','));      // "8,3": one number can't be a point, so it is two
    const x = parts.length === 2 ? num(parts[0]) : null, y = parts.length === 2 ? num(parts[1]) : null;
    if (x == null || y == null || x < 0 || y < 0 || x > max || y > max) { if (errors.length < 50) errors.push({ line: k + 1 }); return; }
    items.push({ name: line.slice(0, c).trim().slice(0, 60), x, y, line: k + 1 });
  });
  return { items, errors };
}

// Which quadrant (0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right) a score falls in; the middle counts as high.
export const quadrant = (x, y, max = 10) => (y >= max / 2 ? 0 : 2) + (x >= max / 2 ? 1 : 0);

// Ready-made charts: axis names and the four quadrants' names, in English and Swedish.
export const PRESETS = {
  value: { en: { x: 'Effort', y: 'Value', q: ['Quick wins', 'Big bets', 'Fill-ins', 'Money pits'] }, sv: { x: 'Insats', y: 'Värde', q: ['Snabba vinster', 'Stora satsningar', 'Utfyllnad', 'Tidstjuvar'] } },
  urgent: { en: { x: 'Urgency', y: 'Importance', q: ['Plan', 'Do now', 'Drop', 'Delegate'] }, sv: { x: 'Brådska', y: 'Vikt', q: ['Planera', 'Gör nu', 'Släpp', 'Delegera'] } },
  risk: { en: { x: 'Likelihood', y: 'Impact', q: ['Watch', 'Act', 'Accept', 'Reduce'] }, sv: { x: 'Sannolikhet', y: 'Konsekvens', q: ['Bevaka', 'Agera', 'Acceptera', 'Minska'] } },
};
