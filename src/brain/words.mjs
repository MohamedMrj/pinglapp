// Word clouds for the Brainstorming pack: count the words people wrote (Swedish and English small words left out)
// and place them without overlaps, largest first, on a spiral from the centre. Same input, same picture.
const STOP = new Set(('a an and are as at be but by for from has have i if in into is it its of on or so that the their them then there these ' +
  'they this to was we were what when where which who will with you your our not no yes do does did can could should would just also ' +
  'än och att det som en ett är på för med av till den de om har inte men var så jag vi ni du han hon man kan ska skulle när vad vilka vilken ' +
  'eller också bara från vid efter under över mot sig sin sitt sina mig dig oss er dem detta denna dessa här där hur varför alla allt mycket ' +
  'mer mest mindre nu då ju nog väl ingen inget inga någon något några blir bli blev varit vara hade får fick ha göra gör gjorde sedan än ' +
  'the och ett utan samt per via').split(/\s+/));

// [{ word, n }] most frequent first (ties: alphabetical), at most `max`. The most common spelling of each word is kept.
export function count(texts, { max = 60, min = 2, stop = true } = {}) {
  const counts = new Map(), forms = new Map();
  for (const t of texts) {
    for (const raw of String(t || '').split(/[^\p{L}\p{N}'’-]+/u)) {
      const w = raw.replace(/^['’-]+|['’-]+$/g, '');
      if (w.length < min || /^\d+([.,]\d+)?$/.test(w)) continue;
      const key = w.toLocaleLowerCase('sv');
      if (stop && STOP.has(key)) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
      const f = forms.get(key) || new Map(); f.set(w, (f.get(w) || 0) + 1); forms.set(key, f);
    }
  }
  const best = key => [...forms.get(key)].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).slice(0, max).map(([k, n]) => ({ word: best(k), n }));
}

// Positions for the words inside w × h: [{ word, n, size, x, y, w, h }] (x, y: the centre). Words that don't fit are left out.
export function layout(words, measure, w, h, { minSize = 12, maxSize = 56 } = {}) {
  if (!words.length || w < 10 || h < 10) return [];
  const top = words[0].n, low = words[words.length - 1].n, placed = [];
  const fit = Math.min(1, Math.sqrt((w * h) / 90000));                          // smaller boxes get smaller words
  const sizeOf = n => Math.round((minSize + (maxSize - minSize) * (top === low ? 0.6 : Math.sqrt((n - low) / (top - low)))) * Math.max(0.45, fit));
  const hits = (a) => placed.some(b => Math.abs(a.x - b.x) * 2 < a.w + b.w + 4 && Math.abs(a.y - b.y) * 2 < a.h + b.h + 2);
  const inside = a => a.x - a.w / 2 >= 2 && a.x + a.w / 2 <= w - 2 && a.y - a.h / 2 >= 2 && a.y + a.h / 2 <= h - 2;
  for (const it of words) {
    const size = sizeOf(it.n), box = { word: it.word, n: it.n, size, w: measure(it.word, size) + 4, h: size * 1.1 };
    if (box.w > w - 4) continue;
    // an Archimedean spiral, a little wider than tall (most boards are)
    for (let t = 0; t < 900; t++) {
      const a = t * 0.35, r = 2.2 * a;
      box.x = w / 2 + r * Math.cos(a) * 1.4; box.y = h / 2 + r * Math.sin(a);
      if (inside(box) && !hits(box)) { placed.push(Object.assign({}, box)); break; }
      if (r * 1.4 > w && r > h) break;
    }
  }
  return placed;
}
