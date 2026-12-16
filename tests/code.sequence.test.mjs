// Sequence diagrams from text: the language, its limits, and the layout (nothing overlaps, everything fits).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse, layout, LIMITS } from '../src/code/sequence.mjs';

const measure = (s, px) => String(s).length * px * 0.55;
const plain = x => JSON.parse(JSON.stringify(x));

describe('parse', () => {
  test('participants in order, aliases, actors, the four arrows', () => {
    const m = parse('title: Log in\nactor U as "The user"\nparticipant API\nU -> API: POST /login\nAPI --> U: 200 OK\nU ->> Q: event\nQ -->> U: done');
    assert.equal(m.title, 'Log in');
    assert.deepEqual(plain(m.participants), [{ id: 'U', label: 'The user', kind: 'actor' }, { id: 'API', label: 'API', kind: 'participant' }, { id: 'Q', label: 'Q', kind: 'participant' }]);
    assert.deepEqual(m.steps.map(s => [s.from, s.to, s.text.join('|'), s.dashed, s.open]), [['U', 'API', 'POST /login', false, false], ['API', 'U', '200 OK', true, false], ['U', 'Q', 'event', false, true], ['Q', 'U', 'done', true, true]]);
    assert.deepEqual(m.errors, []);
  });
  test('no spaces, dashes in names, colons in the text, no text', () => {
    const m = parse('web-app->db:SELECT a:b\nA-->>B');
    assert.deepEqual(m.steps.map(s => [s.from, s.to, s.text.join('|')]), [['web-app', 'db', 'SELECT a:b'], ['A', 'B', '']]);
  });
  test('notes, dividers, pauses, comments, line breaks', () => {
    const m = parse('# comment\n// also\n%% and this\nA -> B: one\\ntwo\nnote over A, B: shared\nnote left of A: L\nnote right of B: R\n== Phase 2 ==\n...');
    assert.deepEqual(m.steps.map(s => s.type), ['msg', 'note', 'note', 'note', 'divider', 'space']);
    assert.deepEqual(m.steps[0].text, ['one', 'two']); assert.deepEqual(m.steps[1].targets, ['A', 'B']); assert.equal(m.steps[2].pos, 'left'); assert.equal(m.steps[4].text, 'Phase 2');
  });
  test('lines it does not understand are reported with their number, the rest still works', () => {
    const m = parse('A -> B: ok\nthis is nonsense\nnote over : x\nB -> A');
    assert.deepEqual(m.errors.map(e => e.line), [2, 3]); assert.equal(m.steps.length, 2);
  });
  test('limits: participants, steps, text length; never throws', () => {
    const many = Array.from({ length: 40 }, (_, i) => `P${i} -> P${i + 1}: x`).join('\n');
    const m = parse(many); assert.equal(m.participants.length, LIMITS.participants); assert.ok(m.errors.some(e => /participants/.test(e.msg)));
    const long = parse(Array(400).fill('A -> B: x').join('\n')); assert.equal(long.steps.length, LIMITS.steps); assert.ok(long.errors.length <= 50);
    assert.equal(parse('A -> B: ' + 'x'.repeat(1000)).steps[0].text[0].length, LIMITS.text);
    for (const s of [null, undefined, '', '->', ':', 'note', 'participant', '== ==', 'A ->', '-> B', 'title', '\r\n\r\n']) assert.doesNotThrow(() => layout(parse(s), measure), String(s));
  });
});

describe('layout', () => {
  const L = src => layout(parse(src), measure, 14);
  test('columns go left to right with room for the longest message between them', () => {
    const g = L('A -> B: ' + 'x'.repeat(60) + '\nB -> C: y');
    const [a, b, c] = g.cols; assert.ok(a.x < b.x && b.x < c.x);
    assert.ok(b.x - a.x >= measure('x'.repeat(60), 14), 'the long label fits'); assert.ok(c.x - b.x < b.x - a.x);
  });
  test('boxes never overlap, and everything is inside the size', () => {
    const g = L('participant Averyveryverylongname\nparticipant B\nA -> B: hi\nnote left of Averyveryverylongname: a note on the left\nnote right of B: and one on the right\nB -> B: self call with a long label');
    for (let i = 1; i < g.cols.length; i++) assert.ok(g.cols[i].x - g.cols[i].w / 2 >= g.cols[i - 1].x + g.cols[i - 1].w / 2, 'no overlap');
    for (const c of g.cols) assert.ok(c.x - c.w / 2 >= 0 && c.x + c.w / 2 <= g.w);
    for (const it of g.items.filter(i => i.type === 'note')) assert.ok(it.x >= 0 && it.x + it.w <= g.w + 0.5, JSON.stringify(it));
    const self = g.items.find(i => i.type === 'self'); assert.ok(self.x + self.w + measure('self call with a long label', 14) <= g.w + 1);
  });
  test('steps go down the page; multi-line labels take more room', () => {
    const g = L('A -> B: one\nA -> B: one\\ntwo\\nthree\nA -> B: x');
    const ys = g.items.map(i => i.y); assert.ok(ys[0] < ys[1] && ys[1] < ys[2]); assert.ok(ys[1] - ys[0] > ys[2] - ys[1], 'the three-line label pushes its arrow down');
    assert.ok(g.h > ys[2]);
  });
  test('a title makes room at the top and widens the drawing if needed', () => {
    const g = L('title: ' + 'T'.repeat(80) + '\nA -> B'); assert.ok(g.top > 14); assert.ok(g.w >= measure('T'.repeat(80), 14));
  });
  test('the drawing grows with the font size', () => { const a = layout(parse('A -> B: hi'), measure, 12), b = layout(parse('A -> B: hi'), measure, 24); assert.ok(b.w > a.w && b.h > a.h); });
  test('an empty diagram still has a size', () => { const g = L(''); assert.ok(g.w > 0 && g.h > 0); assert.deepEqual(g.cols, []); });
});
