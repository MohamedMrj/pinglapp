// The Planning pack: a Gantt chart and a month calendar written as text, and a checklist with progress.
import * as gantt from '../../plan/gantt.mjs';
import * as cal from '../../plan/calendar.mjs';
import { ymd, iso, isoWeek, weekday, today, MONTHS, DAYS } from '../../plan/dates.mjs';

const L = (en, sv) => ({ en, sv });
const str = (v, n) => typeof v === 'string' && v.length <= n;
const hex = v => v == null || /^#[0-9a-f]{6}$/i.test(v);
const intIn = (v, a, b) => v == null || (Number.isInteger(v) && v >= a && v <= b);
const bool = v => v == null || typeof v === 'boolean';
const MAX_TEXT = 8000;
const lang = ctx => (ctx.locale === 'sv' ? 'sv' : 'en');

function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
function font(c, px, ctx, style = '') { c.font = `${style ? style + ' ' : ''}${px}px ${ctx.font}`; }
function say(c, s, x, y, color, align = 'left', base = 'middle') { c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y); }
const card = (c, it, ctx) => { c.fillStyle = ctx.bg; c.strokeStyle = ctx.col('#ced4da'); c.lineWidth = 1.2; rrect(c, it.x, it.y, it.w, it.h, 8); c.fill(); c.stroke(); };
// text cut with "…" to fit a width
function fitText(c, s, w) {
  s = String(s); if (w <= 0) return ''; if (c.measureText(s).width <= w) return s;
  let lo = 0, hi = s.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (c.measureText(s.slice(0, mid) + '…').width <= w) lo = mid; else hi = mid - 1; }
  return lo ? s.slice(0, lo) + '…' : '';
}
const now = ctx => (ctx.now != null ? ctx.now : Date.now());
const ERR = {
  en: { 'no dates': 'no dates', 'no name': 'no name', 'no start date': 'no start date', 'ends before it starts': 'ends before it starts', 'too long': 'too long', 'too many rows': 'too many rows' },
  sv: { 'no dates': 'inga datum', 'no name': 'inget namn', 'no start date': 'inget startdatum', 'ends before it starts': 'slutar innan den börjar', 'too long': 'för lång', 'too many rows': 'för många rader' },
};
const errText = (e, ctx) => {
  const l = lang(ctx), [k, ...rest] = e.msg.split(': '), map = { 'unknown task': ['unknown task', 'okänd uppgift'], 'not understood': ['not understood', 'förstås inte'] };
  const head = map[k] ? map[k][l === 'sv' ? 1 : 0] : (ERR[l][k] || k);
  return (l === 'sv' ? `Rad ${e.line}: ` : `Line ${e.line}: `) + head + (rest.length ? ': ' + rest.join(': ') : '');
};

// ---------------------------------------------------------------- Gantt
const GANTT_DEFAULT = (() => {
  const mon = today() - weekday(today()), s = n => iso(mon + n);          // starts on this week's Monday
  return `title: Project plan\n## Plan\nInterviews: ${s(0)}, 1w, done\nSketches: after Interviews, 1w, 60%\n## Build\nPrototype: after Sketches, 2w\nTesting: after Prototype, 1w\nmilestone Launch: after Testing`;
})();
const COLORS = ['#4dabf7', '#69db7c', '#ffa94d', '#da77f2', '#ff8787', '#38d9a9'];
function ganttGeo(d, measure, w) {
  const size = d.size || 13, rowH = Math.round(size * 2.1), head = Math.round(size * 3.6), m = gantt.parse(d.text);
  const errs = Math.min(3, m.errors.length), titleH = m.title ? Math.round(size * 2.2) : 0;
  const labelW = Math.min(w * 0.4, Math.max(size * 5, ...m.rows.map(r => measure(r.name, size, false) + size * (r.type === 'section' ? 1 : 1.8))));
  return { m, size, rowH, head, titleH, labelW, h: titleH + head + Math.max(1, m.rows.length) * rowH + size * 0.8 + errs * size * 1.5 };
}
const ganttKind = {
  id: 'plan.gantt', pack: 'plan', version: 1, label: L('Gantt chart', 'Gantt-schema'),
  defaults: () => ({ w: 760, h: 320, data: { text: GANTT_DEFAULT, size: 13, todayLine: true } }),
  fields: [
    { row: 0, key: 'text', type: 'textarea', maxLength: MAX_TEXT, code: true, rows: 8, label: L('Tasks: "Name: start, length" or "after Task"', 'Uppgifter: "Namn: start, längd" eller "efter Uppgift"') },
    { row: 1, key: 'size', type: 'number', min: 9, max: 24, int: true, slider: true, label: L('Size', 'Storlek') },
    { row: 1, key: 'todayLine', type: 'bool', label: L('Show today', 'Visa idag') },
  ],
  validate: d => (d.text == null || str(d.text, MAX_TEXT)) && intIn(d.size, 9, 24) && bool(d.todayLine),
  fitKeys: ['text', 'size'], fitAnchor: 'topleft',
  fit(it, measure) { const g = ganttGeo(it.data, measure || ((s, px) => String(s).length * px * 0.55), it.w); return { w: it.w, h: Math.ceil(Math.max(90, g.h)) }; },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), ms = (s, px) => { font(c, px, ctx); return c.measureText(s).width; };
    const g = ganttGeo(d, ms, it.w), { m, size, rowH, head, titleH, labelW } = g, ink = ctx.col('#212529'), mid = ctx.col('#868e96'), faint = ctx.col('#f1f3f5');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    if (m.title) { font(c, Math.round(size * 1.25), ctx, '700'); say(c, m.title, it.x + size, it.y + titleH / 2 + 2, ink); }
    const top = it.y + titleH, x0 = it.x + labelW, x1 = it.x + it.w - size;
    if (m.min == null) {
      font(c, size, ctx); say(c, l === 'sv' ? 'Skriv uppgifter, t.ex. "Skisser: 2027-01-19, 2v"' : 'Write tasks, e.g. "Sketches: 2027-01-19, 2w"', it.x + size, top + head, mid);
    } else {
      const lo = m.min - 1, hi = Math.max(m.max + 1, lo + 7), dayW = (x1 - x0) / (hi - lo), X = n => x0 + (n - lo) * dayW, sc = gantt.scale(dayW);
      const bodyTop = top + head, bodyBot = bodyTop + m.rows.length * rowH;
      // weekends, then the grid and the two header rows (months; weeks or days)
      if (dayW >= 3) { c.fillStyle = faint; for (let n = lo; n < hi; n++) if (weekday(n) >= 5) c.fillRect(X(n), bodyTop, dayW, bodyBot - bodyTop); }
      c.strokeStyle = ctx.col('#dee2e6'); c.lineWidth = 1;
      font(c, Math.round(size * 0.9), ctx, '600');
      let prevMonth = -1; const monthAt = [];
      for (let n = lo; n <= hi; n++) {
        const [yy, mm, dd] = ymd(n);
        if (mm !== prevMonth && n < hi) {
          const name = MONTHS[l][mm - 1], label = (dd === 1 || n === lo ? name.charAt(0).toUpperCase() + name.slice(1) : '') + (mm === 1 || n === lo ? ' ' + yy : '');
          if (label.trim()) { const s = fitText(c, label.trim(), Math.max(0, x1 - X(n) - 4)); say(c, s, X(n) + 3, top + head * 0.28, ink); monthAt.push([X(n), X(n) + c.measureText(s).width + 10]); }
          if (dd === 1) { c.beginPath(); c.moveTo(X(n), top + 4); c.lineTo(X(n), bodyBot); c.stroke(); }
          prevMonth = mm;
        }
      }
      font(c, Math.round(size * 0.8), ctx);
      for (let n = lo; n < hi; n++) {
        if (sc === 'day') {
          say(c, String(ymd(n)[2]), X(n) + dayW / 2, top + head * 0.72, weekday(n) >= 5 ? mid : ink, 'center');
          // week numbers on Mondays, next to the month names (not on top of them)
          const wx = X(n) + 3, wl = (l === 'sv' ? 'v' : 'W') + isoWeek(n);
          if (weekday(n) === 0 && !monthAt.some(([a, b]) => wx < b && wx + c.measureText(wl).width + 4 > a)) say(c, wl, wx, top + head * 0.28, mid);
        }
        else if (sc === 'week' && weekday(n) === 0) { say(c, (l === 'sv' ? 'v' : 'W') + isoWeek(n), X(n) + 2, top + head * 0.72, mid); c.save(); c.strokeStyle = faint; c.beginPath(); c.moveTo(X(n), top + head * 0.5); c.lineTo(X(n), bodyBot); c.stroke(); c.restore(); }
      }
      c.beginPath(); c.moveTo(it.x, bodyTop); c.lineTo(it.x + it.w, bodyTop); c.stroke();
      // rows
      let colorI = -1;
      m.rows.forEach((r, i) => {
        const y = bodyTop + i * rowH, cy = y + rowH / 2;
        if (r.type === 'section') {
          colorI++; c.fillStyle = ctx.col('#f8f9fa'); c.fillRect(it.x + 1, y, it.w - 2, rowH);
          font(c, size, ctx, '700'); say(c, fitText(c, r.name, it.w - size * 2), it.x + size * 0.6, cy, ink); return;
        }
        font(c, size, ctx); say(c, fitText(c, r.name, labelW - size * 1.4), it.x + size * 1.2, cy, ink);
        const col = ctx.col(COLORS[Math.max(0, colorI) % COLORS.length]);
        if (r.type === 'milestone') {
          const mx = X(r.start), k = rowH * 0.3; c.fillStyle = ctx.col('#212529'); c.beginPath(); c.moveTo(mx, cy - k); c.lineTo(mx + k, cy); c.lineTo(mx, cy + k); c.lineTo(mx - k, cy); c.closePath(); c.fill();
          font(c, Math.round(size * 0.8), ctx); say(c, iso(r.start).slice(5).replace('-', '/'), mx + k + 4, cy, mid);
        } else {
          const bx = X(r.start), bw = Math.max(2, (r.end - r.start) * dayW), bh = rowH * 0.56;
          c.save(); c.globalAlpha = 0.35; c.fillStyle = col; rrect(c, bx, cy - bh / 2, bw, bh, 4); c.fill(); c.restore();
          if (r.progress) { c.fillStyle = col; rrect(c, bx, cy - bh / 2, bw * r.progress / 100, bh, 4); c.fill(); }
          c.strokeStyle = col; c.lineWidth = 1.2; rrect(c, bx, cy - bh / 2, bw, bh, 4); c.stroke();
          if (r.progress && bw > size * 3) { font(c, Math.round(size * 0.75), ctx, '600'); say(c, r.progress + ' %', bx + bw - 4, cy, ink, 'right'); }
        }
      });
      const t = today(now(ctx));
      if (d.todayLine !== false && t >= lo && t <= hi) {
        const tx = X(t) + dayW / 2; c.strokeStyle = ctx.col('#e03131'); c.lineWidth = 1.5; c.setLineDash([4, 3]);
        c.beginPath(); c.moveTo(tx, top + head * 0.5); c.lineTo(tx, bodyBot); c.stroke(); c.setLineDash([]);
      }
    }
    if (m.errors.length) {
      font(c, 12, ctx); const red = ctx.col('#e03131');
      m.errors.slice(0, 3).forEach((e, i) => say(c, fitText(c, errText(e, ctx), it.w - 20), it.x + 10, it.y + it.h - 10 - (Math.min(3, m.errors.length) - 1 - i) * size * 1.5, red));
    }
    c.restore();
  },
};

// ---------------------------------------------------------------- month calendar
const thisMonth = () => { const [y, m] = ymd(today()); return cal.monthKey(y, m); };
const calendarKind = {
  id: 'plan.calendar', pack: 'plan', version: 1, label: L('Month calendar', 'Månadskalender'),
  defaults: () => ({ w: 600, h: 470, data: { month: thisMonth(), events: '', weeks: true, sundayFirst: false } }),
  fields: [
    { row: 0, key: 'prev', type: 'button', label: L('◀ Previous', '◀ Föregående') },
    { row: 0, key: 'month', type: 'text', maxLength: 7, label: L('Month (YYYY-MM)', 'Månad (ÅÅÅÅ-MM)') },
    { row: 0, key: 'next', type: 'button', label: L('Next ▶', 'Nästa ▶') },
    { row: 0, key: 'now', type: 'button', label: L('This month', 'Denna månad') },
    { row: 1, key: 'events', type: 'textarea', maxLength: MAX_TEXT, rows: 6, label: L('Events, e.g. "19: Meeting" or "19-21: Trip"', 'Händelser, t.ex. "19: Möte" eller "19-21: Resa"') },
    { row: 2, key: 'weeks', type: 'bool', label: L('Week numbers', 'Veckonummer') },
    { row: 2, key: 'sundayFirst', type: 'bool', label: L('Week starts on Sunday', 'Veckan börjar på söndag') },
  ],
  validate: d => cal.parseMonth(d.month) != null && (d.events == null || str(d.events, MAX_TEXT)) && bool(d.weeks) && bool(d.sundayFirst),
  change(it, key) {
    if (key === 'prev') it.data.month = cal.addMonths(it.data.month, -1);
    else if (key === 'next') it.data.month = cal.addMonths(it.data.month, 1);
    else if (key === 'now') it.data.month = thisMonth();
  },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, l = lang(ctx), p = cal.parseMonth(d.month) || cal.parseMonth(thisMonth()), g = cal.grid(p.y, p.m, !!d.sundayFirst);
    const { events, errors } = cal.parseEvents(d.events, p.y, p.m), ink = ctx.col('#212529'), mid = ctx.col('#868e96'), t = today(now(ctx));
    const pad = 12, wk = d.weeks !== false ? 30 : 0, titleH = 40, headH = 22, errH = errors.length ? 18 : 0;
    const gx = it.x + pad + wk, gy = it.y + titleH + headH, cw = (it.w - pad * 2 - wk) / 7, ch = (it.h - titleH - headH - pad - errH) / 6;
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    const name = MONTHS[l][p.m - 1]; font(c, 18, ctx, '700'); say(c, name.charAt(0).toUpperCase() + name.slice(1) + ' ' + p.y, it.x + pad, it.y + titleH / 2 + 2, ink);
    const names = d.sundayFirst ? [DAYS[l][6], ...DAYS[l].slice(0, 6)] : DAYS[l];
    font(c, 12, ctx, '600'); names.forEach((n, i) => say(c, n, gx + cw * (i + 0.5), it.y + titleH + headH / 2, mid, 'center'));
    if (wk) say(c, l === 'sv' ? 'v.' : 'wk', it.x + pad + wk / 2, it.y + titleH + headH / 2, mid, 'center');
    c.strokeStyle = ctx.col('#e9ecef'); c.lineWidth = 1;
    const lineH = Math.max(15, Math.min(20, ch / 3.4)), fs = Math.round(lineH * 0.7);
    g.weeks.forEach((w, r) => {
      const y = gy + r * ch;
      if (wk) { font(c, 11, ctx); say(c, String(w.week), it.x + pad + wk / 2, y + 12, mid, 'center'); }
      w.days.forEach((n, i) => {
        const x = gx + i * cw, inMonth = n >= g.first && n <= g.last;
        c.strokeRect(x, y, cw, ch);
        if (!inMonth) { c.save(); c.globalAlpha = 0.5; c.fillStyle = ctx.col('#f8f9fa'); c.fillRect(x + 0.5, y + 0.5, cw - 1, ch - 1); c.restore(); }
        const day = String(ymd(n)[2]);
        if (n === t) { c.fillStyle = ctx.col('#1971c2'); c.beginPath(); c.arc(x + cw - 13, y + 12, 10, 0, Math.PI * 2); c.fill(); font(c, 12, ctx, '700'); say(c, day, x + cw - 13, y + 12, ctx.col('#ffffff'), 'center'); }
        else { font(c, 12, ctx, inMonth ? '600' : ''); say(c, day, x + cw - 6, y + 12, inMonth ? (weekday(n) === 6 ? ctx.col('#c92a2a') : ink) : mid, 'right'); }
        const evs = cal.onDay(events, n), room = Math.max(0, Math.floor((ch - 24) / lineH));
        font(c, fs, ctx);
        evs.slice(0, room).forEach((e, k) => {
          const ey = y + 22 + k * lineH, multi = e.last > e.first;
          c.fillStyle = ctx.col(multi ? '#d0ebff' : '#fff3bf'); rrect(c, x + 2, ey, cw - 4, lineH - 2, 3); c.fill();
          say(c, fitText(c, e.text || '•', cw - 10), x + 5, ey + (lineH - 2) / 2, ink);
        });
        if (evs.length > room) { font(c, 11, ctx, '700'); say(c, '+' + (evs.length - room), x + 5, y + 12, ctx.col('#1971c2')); }      // the ones that don't fit: counted by the day number
      });
    });
    if (errors.length) { font(c, 11, ctx); say(c, (l === 'sv' ? 'Förstås inte, rad ' : 'Not understood, line ') + errors.slice(0, 6).map(e => e.line).join(', '), it.x + pad, it.y + it.h - 10, ctx.col('#e03131')); }
    c.restore();
  },
};

// ---------------------------------------------------------------- checklist
export function parseChecklist(text) {
  const items = [];
  for (const raw of String(text == null ? '' : text).replace(/\r\n?/g, '\n').split('\n').slice(0, 300)) {
    const line = raw.trim(); if (!line) continue;
    let m;
    if ((m = /^#{1,3}\s*(.+)$/.exec(line))) items.push({ head: true, text: m[1].trim() });
    else if ((m = /^(?:[-*]\s*)?\[( |x|X|✓|✔)?\]\s*(.*)$/.exec(line))) items.push({ done: !!m[1] && m[1] !== ' ', text: m[2] });
    else items.push({ done: false, text: line.replace(/^[-*]\s+/, '') });
  }
  const tasks = items.filter(i => !i.head);
  return { items, done: tasks.filter(i => i.done).length, total: tasks.length };
}
const checklistKind = {
  id: 'plan.checklist', pack: 'plan', version: 1, label: L('Checklist', 'Checklista'),
  defaults: () => ({ w: 320, h: 230, data: { title: '', text: '[x] Book a room\n[ ] Send the agenda\n[ ] Prepare the slides', color: '#2f9e44' } }),
  fields: [
    { row: 0, key: 'title', type: 'text', maxLength: 80, label: L('Title', 'Rubrik') },
    { row: 0, key: 'color', type: 'color', label: L('Colour', 'Färg') },
    { row: 1, key: 'text', type: 'textarea', maxLength: MAX_TEXT, rows: 7, label: L('One item a line; [x] = done, # = heading', 'En punkt per rad; [x] = klar, # = rubrik') },
  ],
  validate: d => (d.title == null || str(d.title, 80)) && (d.text == null || str(d.text, MAX_TEXT)) && hex(d.color),
  fitKeys: ['text', 'title'], fitAnchor: 'topleft',
  fit(it) { const p = parseChecklist(it.data.text); return { w: it.w, h: Math.ceil(16 + (it.data.title ? 30 : 0) + 30 + Math.max(1, p.items.length) * 26 + 6) }; },
  draw(c, it, ctx) {
    card(c, it, ctx);
    const d = it.data, p = parseChecklist(d.text), ink = ctx.col('#212529'), mid = ctx.col('#868e96'), col = ctx.col(d.color || '#2f9e44');
    c.save(); c.beginPath(); c.rect(it.x, it.y, it.w, it.h); c.clip();
    let y = it.y + 16;
    if (d.title) { font(c, 16, ctx, '700'); say(c, fitText(c, d.title, it.w - 24), it.x + 12, y + 8, ink); y += 30; }
    // progress bar with "2/5 · 40 %"
    const pct = p.total ? Math.round(p.done / p.total * 100) : 0, bw = it.w - 24 - 90;
    c.fillStyle = ctx.col('#e9ecef'); rrect(c, it.x + 12, y + 4, Math.max(10, bw), 8, 4); c.fill();
    if (p.done) { c.fillStyle = col; rrect(c, it.x + 12, y + 4, Math.max(8, bw * p.done / p.total), 8, 4); c.fill(); }
    font(c, 12, ctx, '600'); say(c, `${p.done}/${p.total} · ${pct} %`, it.x + it.w - 12, y + 8, p.total && p.done === p.total ? col : mid, 'right');
    y += 30;
    for (const item of p.items) {
      if (y > it.y + it.h) break;
      if (item.head) { font(c, 13, ctx, '700'); say(c, fitText(c, item.text, it.w - 24), it.x + 12, y + 10, ink); y += 26; continue; }
      const bx = it.x + 12, by = y + 3;
      c.strokeStyle = item.done ? col : ctx.col('#adb5bd'); c.lineWidth = 1.6; rrect(c, bx, by, 15, 15, 3);
      if (item.done) { c.fillStyle = col; c.fill(); c.strokeStyle = ctx.col('#ffffff'); c.lineWidth = 2; c.beginPath(); c.moveTo(bx + 3.5, by + 7.5); c.lineTo(bx + 6.5, by + 10.5); c.lineTo(bx + 11.5, by + 4.5); c.stroke(); }
      else c.stroke();
      font(c, 14, ctx); const s = fitText(c, item.text, it.w - 48);
      say(c, s, bx + 24, y + 10, item.done ? mid : ink);
      if (item.done && s) { const w = c.measureText(s).width; c.strokeStyle = mid; c.lineWidth = 1; c.beginPath(); c.moveTo(bx + 24, y + 11); c.lineTo(bx + 24 + w, y + 11); c.stroke(); }
      y += 26;
    }
    c.restore();
  },
};

export const KINDS = [ganttKind, calendarKind, checklistKind];
export function register(reg) { for (const k of KINDS) reg.registerKind(k); return reg; }
