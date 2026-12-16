// Flashcards written as text, and a simple study session: cards you knew leave the pile, cards you missed come back later.
//   Hund :: Dog            front and back separated by "::", "|", a tab or " — "
//   H2O | water
//   # Chapter 2            a comment
export const MAX_CARDS = 300;
export function parseCards(text) {
  const cards = [], errors = [];
  String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').forEach((raw, k) => {
    const line = raw.trim(); if (!line || /^(#|\/\/)/.test(line)) return;
    const m = /^(.+?)\s*(?:::|\||\t|\s[—–]\s)\s*(.+)$/.exec(line);
    if (!m) { if (errors.length < 50) errors.push({ line: k + 1 }); return; }
    if (cards.length < MAX_CARDS) cards.push({ front: m[1].trim().slice(0, 200), back: m[2].trim().slice(0, 300) });
  });
  return { cards, errors };
}

// A session: `queue` holds the card numbers still to study (the first is shown), `done` those answered right, `missed`
// how many times each was wrong. All plain numbers, so it stores on the board and everyone sees the same card.
export function start(n, random = null) {
  const queue = Array.from({ length: Math.min(n, MAX_CARDS) }, (_, i) => i);
  if (random) for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)) % (i + 1); [queue[i], queue[j]] = [queue[j], queue[i]]; }
  return { queue, done: [], missed: [], flipped: false };
}
// Keep a stored session in step with the cards (some may have been removed or added).
export function clean(s, n) {
  s = s && typeof s === 'object' ? s : {};
  const ok = v => Number.isInteger(v) && v >= 0 && v < n, seen = new Set();
  const queue = (Array.isArray(s.queue) ? s.queue : []).filter(v => ok(v) && !seen.has(v) && seen.add(v));
  const done = (Array.isArray(s.done) ? s.done : []).filter(v => ok(v) && !seen.has(v) && seen.add(v));
  for (let i = 0; i < n; i++) if (!seen.has(i)) queue.push(i);                  // new cards join the pile
  const missed = (Array.isArray(s.missed) ? s.missed : []).filter(ok);
  return { queue, done, missed, flipped: !!s.flipped && queue.length > 0 };
}
export function answer(s, knew) {
  if (!s.queue.length) return s;
  const [card, ...rest] = s.queue;
  if (knew) return { queue: rest, done: [...s.done, card], missed: s.missed, flipped: false };
  // a missed card comes back after a few others (or last, if there are few left)
  const at = Math.min(rest.length, 3);
  return { queue: [...rest.slice(0, at), card, ...rest.slice(at)], done: s.done, missed: [...s.missed, card].slice(-1000), flipped: false };
}
// Right the first time = done and never missed.
export const firstTime = s => s.done.filter(c => !s.missed.includes(c)).length;
