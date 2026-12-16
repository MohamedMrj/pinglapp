// Probability trees (src/math/tree.mjs and the math.tree kind): branches as indented text, exact products, marked events.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseTree, prob, parsePatterns, marked, TreeError } from '../src/math/tree.mjs';

const URN = 'Röd: 3/5\n  Röd: 2/4\n  Blå: ?\nBlå: 2/5\n  Röd: 3/4\n  Blå 1/4';
const why = src => { try { parseTree(src); return 'no error'; } catch (e) { assert.ok(e instanceof TreeError, String(e)); return `${e.line}:${e.code}${e.arg != null ? ':' + e.arg : ''}`; } };

describe('reading a tree', () => {
  test('probabilities as fractions, decimals with either sign, and percentages', () => {
    assert.deepEqual(['3/5', '0,25', '0.25', '.5', '60%', '12,5 %', '1', '0'].map(s => prob(s).text()), ['3/5', '1/4', '1/4', '1/2', '3/5', '1/8', '1', '0']);
    assert.equal(prob('?'), 'rest');
    for (const s of ['x', '1/0', '-1/2', '', '3/5/2']) assert.equal(prob(s), null, s);
  });
  test('indentation makes the levels; every outcome is the product along its path, exactly', () => {
    const t = parseTree(URN);
    assert.deepEqual(t.leaves.map(l => [l.path.join(' '), l.raws.join(' · '), l.p.text()]),
      [['Röd Röd', '3/5 · 2/4', '3/10'], ['Röd Blå', '3/5 · 1/2', '3/10'], ['Blå Röd', '2/5 · 3/4', '3/10'], ['Blå Blå', '2/5 · 1/4', '1/10']]);
    assert.ok(t.total.eq(1)); assert.deepEqual(t.warnings, []);
  });
  test('tabs, bullets, "|" and comments are fine; uneven trees too', () => {
    const t = parseTree('# a coin, then a die only after heads\n- Krona: 1/2\n\t- Sexa | 1/6\n\t- Inte sexa | ?\n- Klave: 50 %');
    assert.deepEqual(t.leaves.map(l => [l.path.join(' '), l.p.text()]), [['Krona Sexa', '1/12'], ['Krona Inte sexa', '5/12'], ['Klave', '1/2']]);
  });
  test('three levels', () => {
    const coin = 'H: 1/2\n  H: 1/2\n    H: 1/2\n    T: 1/2\n  T: 1/2\n    H: 1/2\n    T: 1/2\nT: 1/2\n  H: 1/2\n    H: 1/2\n    T: 1/2\n  T: 1/2\n    H: 1/2\n    T: 1/2';
    const t = parseTree(coin);
    assert.equal(t.leaves.length, 8); assert.ok(t.leaves.every(l => l.p.text() === '1/8'));
    assert.equal(marked(t, 'H * *').p.text(), '1/2'); assert.equal(marked(t, 'H H H; T T T').p.text(), '1/4');
  });
  test('branches that do not add up to 1 are a warning, with the line and the sum', () => {
    const t = parseTree('A: 0,3\nB: 0,6\n  C: 1/2\n  D: 1/3');
    assert.deepEqual(t.warnings.map(w => `${w.line}:${w.arg}`), ['1:9/10', '3:5/6']);
    assert.equal(t.total.text(), '4/5');                                        // 0,3 + 0,6 · 5/6
  });
  test('mistakes are named with their line', () => {
    assert.equal(why(''), '0:empty'); assert.equal(why('# nothing'), '0:empty');
    assert.equal(why('A: x'), '1:prob:x'); assert.equal(why('A: 2/1'), '1:range:2/1'); assert.equal(why('A: ?\nB: ?'), '2:rests');
    assert.equal(why('A: 0,7\nB: 0,5\nC: ?'), '3:over:6/5'); assert.equal(why('A: 1\nnolabel'), '2:syntax:nolabel');
    assert.equal(why(Array.from({ length: 6 }, (_, i) => ' '.repeat(i * 2) + 'A: 1').join('\n')), '6:deep:5');
    assert.equal(why(Array.from({ length: 61 }, () => 'A: 0').join('\n')), '61:many:60');
  });
});

describe('marking outcomes', () => {
  test('patterns: label by label, * for any, case ignored, quotes or _ for spaces', () => {
    const t = parseTree(URN);
    assert.equal(marked(t, 'röd röd; BLÅ BLÅ').p.text(), '2/5');
    assert.equal(marked(t, 'Röd *').p.text(), '3/5');
    assert.equal(marked(t, '* Röd').p.text(), '3/5');
    assert.deepEqual(marked(t, 'Röd').hit, [false, false, false, false]);           // a pattern must be as long as the path
    assert.deepEqual(parsePatterns('"Inte sexa" Krona; Inte_sexa, Klave'), [['inte sexa', 'krona'], ['inte sexa', 'klave']]);
    const m = marked(t, ''); assert.equal(m.any, false); assert.equal(m.p.text(), '0');
  });
});

// ---------------------------------------------------------------- the board object
import { createRegistry } from '../src/packs/registry.mjs';
import { register, KINDS } from '../src/packs/math/pack.mjs';
import { registerManifests } from '../src/packs/manifests.mjs';
function rec() {
  const calls = [], c = new Proxy({}, { get: (_, k) => k === 'calls' ? calls : k === 'measureText' ? s => ({ width: String(s).length * 7 }) : (...a) => { calls.push([k, ...a]); return undefined; }, set: (_, k, v) => { calls.push(['set:' + k, v]); return true; } });
  return c;
}
const reg = register(registerManifests(createRegistry())), TK = KINDS.find(k => k.id === 'math.tree');
const ctx = { col: x => x, ink: '#000', bg: '#fff', font: 'sans-serif', locale: 'en' };
const make = d => { const it = reg.create('math.tree', 300, 150, 't1'); Object.assign(it.data, d); return it; };
const words = (d, locale = 'en') => { const c = rec(); TK.draw(c, make(d), Object.assign({}, ctx, { locale })); return c.calls.filter(x => x[0] === 'fillText').map(x => x[1]); };

describe('the tree on the board', () => {
  test('branches, outcomes and the marked event, as fractions, decimals or percent', () => {
    const en = words({});
    for (const s of ['Probability tree', 'Red', 'Blue', '3/5', '2/4', '1/4', '3/5 · 2/4 = 3/10', 'Red, Red', 'All outcomes together: 1 ✓', 'P(marked outcomes) = 2/5']) assert.ok(en.includes(s), s + ' in ' + en.join('|'));
    const sv = words({ src: URN, mark: 'Röd Röd; Blå Blå', name: 'två lika', show: 'decimal' }, 'sv');
    for (const s of ['Träddiagram', '3/5 · 2/4 = 0,3', 'P(två lika) = 0,4', 'Alla utfall tillsammans: 1 ✓']) assert.ok(sv.includes(s), s + ' in ' + sv.join('|'));
    assert.ok(words({ src: 'A: 1/3\nB: ?', mark: 'A', show: 'percent' }).includes('P(marked outcomes) ≈ 33.33 %'));
    assert.ok(words({ src: 'A: 1/3\nB: ?' }).includes('2/3'));                       // the rest is worked out and shown on its branch
  });
  test('warnings and mistakes in the user\'s language', () => {
    const sv = words({ src: 'A: 0,3\nB: 0,6', mark: '' }, 'sv');
    assert.ok(sv.includes('Rad 1: grenarna från en punkt blir 9/10, inte 1'), sv.join('|'));
    assert.ok(sv.includes('Alla utfall tillsammans: 9/10'));
    assert.ok(words({ src: 'A: x' }, 'sv').includes('Rad 1: ”x” är ingen sannolikhet (skriv 3/5, 0,6 eller 60 %)'));
    assert.ok(words({ src: '' }).includes('Write branches, e.g. Red: 3/5 (indent the next step)'));
  });
  test('the card grows with the number of outcomes', () => {
    const h = d => TK.fit(make(d)).h;
    assert.ok(h({ src: 'H: 1/2\n  H: 1/2\n    H: 1/2\n    T: 1/2\n  T: 1/2\nT: 1/2' }) > h({ src: 'A: 1/2\nB: 1/2' }));
    assert.ok(h({ mark: 'Red Red' }) > h({ mark: '' }));
  });
  test('never throws', () => {
    for (const src of ['', 'A', 'A: 1', '  A: 1\nB: 0', 'A: 1/2\n    B: 1\n  C: 1\nD: 1/2', 'x: ?', Array.from({ length: 60 }, (_, i) => ' '.repeat((i % 5) * 2) + `N${i}: 1/2`).join('\n')])
      for (const show of ['fraction', 'decimal', 'percent']) for (const locale of ['en', 'sv']) {
        assert.doesNotThrow(() => TK.draw(rec(), make({ src, show, mark: '* *' }), Object.assign({}, ctx, { locale })), src);
        assert.doesNotThrow(() => TK.fit(make({ src })), src);
      }
  });
  test('validity', () => {
    for (const d of [{ src: 5 }, { src: 'x'.repeat(3001) }, { show: 'roman' }, { mark: 'x'.repeat(301) }, { name: 7 }]) assert.ok(!reg.validObj(make(d)), JSON.stringify(d));
    assert.ok(reg.validObj(make({})));
  });
});
