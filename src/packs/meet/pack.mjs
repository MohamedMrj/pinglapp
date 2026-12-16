// The Meetings & Workshops pack: an agenda with timeboxes that follows the clock, decisions and action points, and a quick poll.
import * as ag from '../../meet/agenda.mjs';
import { ymd, today, MONTHS } from '../../plan/dates.mjs';

const L = (en, sv) => ({ en, sv });
const str = (v, n) => typeof v === 'string' && v.length <= n;
const intIn = (v, a, b) => v == null || (Number.isInteger(v) && v >= a && v <= b);
const bool = v => v == null || typeof v === 'boolean';
const MAX_TEXT = 6000;
const lang = ctx => (ctx.locale === 'sv' ? 'sv' : 'en');
function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
function font(c, px, ctx, style = '') { c.font = `${style ? style + ' ' : ''}${px}px ${ctx.font}`; }
function say(c, s, x, y, color, align = 'left', base = 'middle') { c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y); }
const card = (c, it, ctx) => { c.fillStyle = ctx.bg; c.strokeStyle = ctx.col('#ced4da'); c.lineWidth = 1.2; rrect(c, it.x, it.y, it.w, it.h, 8); c.fill(); c.stroke(); };
function fitText(c, s, w) {
  s = String(s); if (w <= 0) return ''; if (c.measureText(s).width <= w) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (c.measureText(s.slice(0, mid) + '…').width <= w) lo = mid; else hi = mid - 1; }
  return lo ? s.slice(0, lo) + '…' : '';
}
const nowMs = ctx => (ctx.now != null ? ctx.now : Date.now());
const minuteOfDay = ms => { const t = new Date(ms); return t.getHours() * 60 + t.getMinutes() + t.getSeconds() / 60; };
const dur = (m, l) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}` : `${m} min`).replace(' h', l === 'sv' ? ' tim' : ' h');

// ---------------------------------------------------------------- agenda
const AGENDA_DEFAULT = '5 Welcome and check-in\n15 Status round (Anna)\n10 Paus\n25 Workshop: next steps — Bo\n5 Decisions and actions';
const agendaKind = {
  id: 'meet.agenda', pack: 'meet', version: 1, label: L('Agenda', 'Dagordning'),
  defaults: () => ({ w: 380, h: 250, data: { title: 'Agenda', start: '09:00', text: AGENDA_DEFAULT, live: true } }),
  fields: [
    { row: 0, key: 'title', type: 'text', maxLength: 80, label: L('Title', 'Rubrik') },
    { row: 0, key: 'start', type: 'text', maxLength: 5, label: L('Starts', 'Börjar') },
    { row: 0, key: 'live', type: 'bool', label: L('Follow the clock', 'Följ klockan') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 7, label: L('Items: "10 Title (owner)", one a line', 'Punkter: "10 Rubrik (ansvarig)", en per rad') },
  ],
  validate: d => (d.title == null || str(d.title, 80)) && (d.start == null || str(d.start, 5)) && (d.text == null || str(d.text, MAX_TEXT)) && bool(d.live),
  fitKeys: ['text', 'title'], fitAnchor: 'topleft',
  fit(it) { const a = ag.parseAgenda(it.data.text, ag.parseClock(it.data.start) ?? 540); return { w: it.w, h: 74 + Math.max(1, a.rows.length) * 30 + Math.min(3, a.errors.length) * 18 }; },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), start = ag.parseClock(d.start), a = ag.parseAgenda(d.text, start ?? 540);
    const ink = ctx.col('#212529'), mid = ctx.col('#868e96'), accent = ctx.col('#1971c2'), now = minuteOfDay(nowMs(ctx));
    const cur = d.live !== false ? ag.current(a, now) : -1;
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    font(c, 17, ctx, '700'); say(c, fitText(c, d.title || '', it.w - 150), it.x + 14, it.y + 22, ink);
    font(c, 12, ctx); say(c, start == null ? (l === 'sv' ? 'Starttid? t.ex. 09:00' : 'Start time? e.g. 09:00') : `${ag.clock(a.start)}–${ag.clock(a.end)} · ${dur(a.total, l)}`, it.x + it.w - 14, it.y + 22, start == null ? ctx.col('#c92a2a') : mid, 'right');
    const rowH = 30, top = it.y + 44;
    a.rows.forEach((r, i) => {
      const y = top + i * rowH, past = d.live !== false && now >= r.end;
      if (i === cur) {
        c.fillStyle = ctx.col('#e7f5ff'); c.fillRect(it.x + 1, y, it.w - 2, rowH);
        const p = (now - r.start) / r.mins; c.fillStyle = ctx.col('#a5d8ff'); c.fillRect(it.x + 1, y + rowH - 3, (it.w - 2) * p, 3);
        c.fillStyle = accent; c.fillRect(it.x + 1, y, 4, rowH);
      }
      const col = i === cur ? accent : past ? mid : r.pause ? ctx.col('#2b8a3e') : ink;
      font(c, 12, ctx, '600'); say(c, ag.clock(r.start), it.x + 14, y + rowH / 2, i === cur ? accent : mid);
      // the item going on now shows the minutes left in place of its length
      const left = Math.max(0, Math.ceil(r.end - now)), when = i === cur ? (l === 'sv' ? `${left} min kvar` : `${left} min left`) : r.mins + ' min';
      font(c, 12, ctx, i === cur ? '700' : ''); const right = fitText(c, (r.owner ? r.owner + ' · ' : '') + when, Math.max(50, it.w * 0.4)), rw = c.measureText(right).width;
      say(c, right, it.x + it.w - 14, y + rowH / 2, i === cur ? accent : mid, 'right');
      font(c, 14, ctx, i === cur ? '700' : '');
      say(c, fitText(c, (r.pause ? '☕ ' : '') + r.title, it.w - 64 - 14 - rw - 10), it.x + 64, y + rowH / 2, col);
    });
    if (!a.rows.length) { font(c, 13, ctx); say(c, l === 'sv' ? 'Skriv punkter i rutan nedan' : 'Write the items in the box below', it.x + 14, top + 14, mid); }
    font(c, 11, ctx); a.errors.slice(0, 3).forEach((e, k) => say(c, (l === 'sv' ? `Rad ${e.line}: ingen tid (t.ex. "10 Rubrik")` : `Line ${e.line}: no time (e.g. "10 Title")`), it.x + 14, top + Math.max(1, a.rows.length) * rowH + 12 + k * 18, ctx.col('#c92a2a')));
    c.restore();
  },
};

// ---------------------------------------------------------------- decisions and actions
const ACTIONS_DEFAULT = 'Decision: We go with plan B\nAnna: Send the minutes, 2027-01-20\n[x] Bo: Book the room\nPrepare the demo';
const dateText = (n, l, thisYear) => { const [y, m, d] = ymd(n); return `${d} ${MONTHS[l][m - 1].slice(0, 3)}${y !== thisYear ? ' ' + y : ''}`; };
const actionsKind = {
  id: 'meet.actions', pack: 'meet', version: 1, label: L('Decisions & actions', 'Beslut & åtgärder'),
  defaults: () => ({ w: 400, h: 220, data: { text: ACTIONS_DEFAULT } }),
  fields: [{ row: 0, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 7, label: L('"Decision: …", "Owner: task, date", "[x]" when done', '"Beslut: …", "Ansvarig: uppgift, datum", "[x]" när klar') }],
  validate: d => d.text == null || str(d.text, MAX_TEXT),
  fitKeys: ['text'], fitAnchor: 'topleft',
  fit(it) { const n = ag.parseActions(it.data.text).length; return { w: it.w, h: 52 + Math.max(1, n) * 28 }; },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const l = lang(ctx), ms = nowMs(ctx), list = ag.parseActions(it.data.text, new Date(ms).getFullYear()), day = today(ms);
    const ink = ctx.col('#212529'), mid = ctx.col('#868e96'), red = ctx.col('#c92a2a');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    const acts = list.filter(x => x.type === 'action'), open = acts.filter(x => !x.done).length;
    font(c, 15, ctx, '700'); say(c, l === 'sv' ? 'Beslut & åtgärder' : 'Decisions & actions', it.x + 14, it.y + 20, ink);
    font(c, 12, ctx); say(c, acts.length ? (l === 'sv' ? `${open} av ${acts.length} öppna` : `${open} of ${acts.length} open`) : '', it.x + it.w - 14, it.y + 20, mid, 'right');
    const rowH = 28, top = it.y + 40;
    list.forEach((x, i) => {
      const y = top + i * rowH + rowH / 2;
      if (x.type === 'decision') {
        c.fillStyle = ctx.col('#7048e8'); c.beginPath(); c.moveTo(it.x + 20, y - 7); c.lineTo(it.x + 27, y); c.lineTo(it.x + 20, y + 7); c.lineTo(it.x + 13, y); c.closePath(); c.fill();
        font(c, 14, ctx, '600'); say(c, fitText(c, x.text, it.w - 54), it.x + 38, y, ctx.col('#5f3dc4')); return;
      }
      c.strokeStyle = x.done ? ctx.col('#2b8a3e') : mid; c.lineWidth = 1.6; rrect(c, it.x + 13, y - 7, 14, 14, 3); c.stroke();
      if (x.done) { c.beginPath(); c.moveTo(it.x + 16, y); c.lineTo(it.x + 19.5, y + 3.5); c.lineTo(it.x + 24.5, y - 4); c.stroke(); }
      const late = !x.done && x.due != null && x.due < day, soon = !x.done && x.due != null && x.due === day;
      font(c, 12, ctx, late ? '700' : ''); const dueS = x.due == null ? '' : (late ? '⚠ ' : '') + dateText(x.due, l, ymd(day)[0]);
      const dueW = dueS ? c.measureText(dueS).width + 8 : 0;
      if (dueS) say(c, dueS, it.x + it.w - 14, y, late ? red : soon ? ctx.col('#e67700') : mid, 'right');
      let tx = it.x + 38;
      if (x.owner) { font(c, 12, ctx, '700'); const ow = fitText(c, x.owner, 90), w = c.measureText(ow).width + 14; c.fillStyle = ctx.col('#e7f5ff'); rrect(c, tx, y - 10, w, 20, 10); c.fill(); say(c, ow, tx + 7, y, ctx.col('#1864ab')); tx += w + 8; }
      font(c, 14, ctx); const s = fitText(c, x.text, it.x + it.w - 14 - dueW - tx); say(c, s, tx, y, x.done ? mid : ink);
      if (x.done) { const sw = c.measureText(s).width; c.strokeStyle = mid; c.lineWidth = 1; c.beginPath(); c.moveTo(tx, y); c.lineTo(tx + sw, y); c.stroke(); }
    });
    if (!list.length) { font(c, 13, ctx); say(c, l === 'sv' ? 'Skriv beslut och åtgärder i rutan nedan' : 'Write decisions and actions in the box below', it.x + 14, top + 14, mid); }
    c.restore();
  },
};

// ---------------------------------------------------------------- poll
// Fist of five (0-5 fingers), yes/no/unsure, or a 1-5 scale. Everyone with edit rights can click; the counts are stored on the board.
// In a shared board the host counts every click (a guest's click is done on the host's copy), so no vote is lost.
// The vote buttons are marked vote: true, so viewers, who may vote but not edit, can press them (and only them).
// lastBy remembers each person's last vote, so "Undo my vote" takes back your own vote, not whoever voted last.
export const POLL = {
  fist: { n: 6, labels: ['✊ 0', '☝ 1', '✌ 2', '3', '4', '🖐 5'] },
  yesno: { n: 3, labels: { en: ['👍 Yes', '👎 No', '🤷 Unsure'], sv: ['👍 Ja', '👎 Nej', '🤷 Osäker'] } },
  scale: { n: 5, labels: ['1', '2', '3', '4', '5'] },
};
const pollLabels = (mode, l) => { const p = POLL[mode] || POLL.fist; return Array.isArray(p.labels) ? p.labels : p.labels[l]; };
const MAX_VOTES = 9999, MAX_VOTERS = 200;
const voteFields = [];
for (const mode of Object.keys(POLL)) for (let i = 0; i < POLL[mode].n; i++) {
  voteFields.push({ row: 1, key: 'b' + i, type: 'button', vote: true, when: { mode: [mode] }, label: L(pollLabels(mode, 'en')[i], pollLabels(mode, 'sv')[i]) });
}
const pollKind = {
  id: 'meet.poll', pack: 'meet', version: 1, label: L('Quick poll', 'Snabbomröstning'),
  defaults: () => ({ w: 340, h: 230, data: { question: 'How confident are we in the plan?', mode: 'fist', counts: [0, 0, 0, 0, 0, 0], hide: false } }),
  fields: [
    { row: 0, key: 'question', type: 'text', maxLength: 140, label: L('Question', 'Fråga') },
    { row: 0, key: 'mode', type: 'select', options: Object.keys(POLL), labels: { en: { fist: 'Fist of five', yesno: 'Yes / no', scale: 'Scale 1-5' }, sv: { fist: 'Fem fingrar', yesno: 'Ja / nej', scale: 'Skala 1-5' } }, label: L('Kind', 'Typ') },
    { row: 0, key: 'hide', type: 'bool', label: L('Hide results', 'Dölj resultat') },
    ...voteFields,
    { row: 1, key: 'undo', type: 'button', vote: true, label: L('Undo my vote', 'Ångra min röst') },
    { row: 1, key: 'reset', type: 'button', label: L('Clear', 'Nollställ') },
  ],
  validate: d => (d.question == null || str(d.question, 140)) && (d.mode == null || d.mode in POLL) && bool(d.hide) &&
    (d.counts == null || (Array.isArray(d.counts) && d.counts.length <= 6 && d.counts.every(n => intIn(n, 0, MAX_VOTES)))) && (d.last == null || intIn(d.last, 0, 5)) &&
    (d.lastBy == null || (typeof d.lastBy === 'object' && !Array.isArray(d.lastBy) && Object.keys(d.lastBy).length <= MAX_VOTERS && Object.entries(d.lastBy).every(([k, v]) => k.length <= 64 && Number.isInteger(v) && v >= 0 && v <= 5))),
  change(it, key, who) {
    const d = it.data, n = (POLL[d.mode] || POLL.fist).n, counts = Array.from({ length: 6 }, (_, i) => (i < n && Number.isInteger((d.counts || [])[i]) ? d.counts[i] : 0));
    const me = who && typeof who.cid === 'string' && who.cid && who.cid.length <= 64 ? who.cid : null;
    const by = Object.assign({}, d.lastBy && typeof d.lastBy === 'object' ? d.lastBy : null);
    const keep = () => { if (Object.keys(by).length) d.lastBy = by; else delete d.lastBy; };
    if (key === 'mode' || key === 'reset') { d.counts = new Array(6).fill(0); delete d.last; delete d.lastBy; return; }
    if (key === 'undo') {
      // your own last vote; a card from before lastBy (or a click with no person) uses the card's last vote
      const i = me && d.lastBy ? by[me] : d.last;
      if (Number.isInteger(i) && counts[i] > 0) counts[i]--;
      if (me) delete by[me];
      delete d.last; d.counts = counts; keep(); return;
    }
    const m = /^b([0-5])$/.exec(key); if (!m || +m[1] >= n) return;
    counts[+m[1]] = Math.min(MAX_VOTES, counts[+m[1]] + 1); d.counts = counts; d.last = +m[1];
    if (me) { delete by[me]; by[me] = +m[1]; const ks = Object.keys(by); for (const k of ks.slice(0, Math.max(0, ks.length - MAX_VOTERS))) delete by[k]; keep(); }
  },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), mode = POLL[d.mode] ? d.mode : 'fist', n = POLL[mode].n, labels = pollLabels(mode, l);
    const counts = Array.from({ length: n }, (_, i) => (Number.isInteger((d.counts || [])[i]) ? d.counts[i] : 0)), total = counts.reduce((a, b) => a + b, 0);
    const ink = ctx.col('#212529'), mid = ctx.col('#868e96'), max = Math.max(1, ...counts);
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    font(c, 15, ctx, '700'); say(c, fitText(c, d.question || '', it.w - 28), it.x + 14, it.y + 22, ink);
    const vs = total === 1 ? (l === 'sv' ? '1 röst' : '1 vote') : (l === 'sv' ? `${total} röster` : `${total} votes`);
    let avg = '';
    if (total && mode !== 'yesno' && !d.hide) { const base = mode === 'fist' ? 0 : 1, a = counts.reduce((s, v, i) => s + v * (i + base), 0) / total; avg = (l === 'sv' ? ' · snitt ' : ' · average ') + (l === 'sv' ? a.toFixed(1).replace('.', ',') : a.toFixed(1)); }
    font(c, 12, ctx); say(c, vs + avg, it.x + 14, it.y + 44, mid);
    const top = it.y + 62, bottom = it.y + it.h - 30, gap = 8, bw = (it.w - 28 - gap * (n - 1)) / n;
    const colors = mode === 'yesno' ? ['#40c057', '#fa5252', '#adb5bd'] : mode === 'fist' ? ['#fa5252', '#ff8787', '#ffa94d', '#ffd43b', '#94d82d', '#40c057'] : ['#fa5252', '#ffa94d', '#ffd43b', '#94d82d', '#40c057'];
    counts.forEach((v, i) => {
      const x = it.x + 14 + i * (bw + gap), h = d.hide ? 0 : (bottom - top - 16) * v / max;
      c.fillStyle = ctx.col('#f1f3f5'); rrect(c, x, top, bw, bottom - top, 6); c.fill();
      if (h > 0) { c.fillStyle = ctx.col(colors[i]); rrect(c, x, bottom - h, bw, h, 6); c.fill(); }
      font(c, 13, ctx, '700'); say(c, d.hide ? '?' : String(v), x + bw / 2, bottom - h - 9, ink, 'center');
      font(c, 12, ctx); say(c, fitText(c, labels[i], bw + gap), x + bw / 2, bottom + 14, mid, 'center');
    });
    c.restore();
  },
};

export const KINDS = [agendaKind, actionsKind, pollKind];
export function register(reg) { for (const k of KINDS) reg.registerKind(k); return reg; }
