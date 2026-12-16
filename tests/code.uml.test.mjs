// UML class boxes and database tables from text.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parseClass, parseTable, layoutClass, layoutTable } from '../src/code/uml.mjs';

const measure = (s, px, italic, bold) => String(s).length * px * (bold ? 0.62 : 0.55);
const texts = m => m.sections.map(sec => sec.map(x => x.text));

describe('class', () => {
  test('name, stereotype, compartments split by ---', () => {
    const m = parseClass('<<interface>> Shape\n---\n+ name: string\n---\n+ area(): number');
    assert.equal(m.name, 'Shape'); assert.equal(m.stereo, 'interface'); assert.deepEqual(texts(m), [['+ name: string'], ['+ area(): number']]);
    assert.equal(m.sections[0][0].vis, 'public');
  });
  test('without separators, methods and attributes are sorted out', () => {
    const m = parseClass('User\n- id: int\n+ login(pw): bool\n# name: string');
    assert.deepEqual(texts(m), [['- id: int', '# name: string'], ['+ login(pw): bool']]);
    assert.deepEqual(m.sections.flat().map(x => x.vis), ['private', 'protected', 'public']);
  });
  test('static and abstract', () => {
    const m = parseClass('abstract Animal\n+ static count: int\n+ legs: int $\n+ abstract speak(): void\n+ *move()*');
    assert.ok(m.abstract); assert.equal(m.name, 'Animal');
    const all = m.sections.flat(); assert.deepEqual(all.map(x => [x.text, x.static, x.abstract]), [['+ count: int', true, false], ['+ legs: int', true, false], ['+ speak(): void', false, true], ['+ move()', false, true]]);
    assert.ok(parseClass('*Base*').abstract); assert.equal(parseClass('«enum» Color').stereo, 'enum');
  });
  test('empty compartments: "---" twice leaves the attributes empty', () => {
    assert.deepEqual(texts(parseClass('A\n---\n---\n+ m()')), [[], ['+ m()']]);
    assert.deepEqual(texts(parseClass('A')), [[], []]);
  });
  test('blank lines and junk never throw; limits hold', () => {
    for (const s of [null, '', '\n\n', '---', '<<>>', '<<x', '+', '- ', '*', 'A\n' + '---\n'.repeat(50)]) assert.doesNotThrow(() => layoutClass(parseClass(s), measure), String(s));
    const big = parseClass('A\n' + Array(200).fill('+ x: int').join('\n')); assert.equal(big.sections.flat().length, 80);
    assert.equal(parseClass('A\n+ ' + 'x'.repeat(500)).sections[0][0].text.length <= 160, true);
    assert.equal(parseClass('').name, '?');
  });
  test('the box fits the longest line and grows with each line', () => {
    const a = layoutClass(parseClass('A\n+ x'), measure), b = layoutClass(parseClass('A\n+ ' + 'x'.repeat(50) + '\n+ y\n+ z'), measure);
    assert.ok(b.w > a.w && b.h > a.h); assert.ok(b.w >= measure('+ ' + 'x'.repeat(50), 14));
  });
});

describe('table', () => {
  test('columns, types and flags', () => {
    const m = parseTable('users\nid uuid PK\nteam_id uuid FK\nemail text uq nn\ncreated timestamp with time zone');
    assert.equal(m.name, 'users');
    assert.deepEqual(m.cols.map(c => [c.name, c.type, c.pk, c.fk, c.flags.join()]), [['id', 'uuid', true, false, ''], ['team_id', 'uuid', false, true, ''], ['email', 'text', false, false, 'UQ,NN'], ['created', 'timestamp with time zone', false, false, '']]);
  });
  test('a lone word is a column without type, even if it looks like a flag', () => { assert.deepEqual(parseTable('t\npk').cols.map(c => [c.name, c.pk]), [['pk', false]]); });
  test('limits and junk', () => {
    assert.equal(parseTable('t\n' + Array(200).fill('a int').join('\n')).cols.length, 80);
    for (const s of [null, '', 't', '---', 't\n---\n\n']) assert.doesNotThrow(() => layoutTable(parseTable(s), measure));
  });
  test('layout: wide enough for name, type and the key column', () => {
    const g = layoutTable(parseTable('orders\nid bigint PK\ncustomer_reference_number varchar(64) NN'), measure);
    assert.ok(g.w >= g.key + measure('customer_reference_number', 14) + measure('varchar(64) NN', 14 * 0.9));
    assert.equal(g.h, Math.ceil(g.lh + g.pad + 2 * g.lh + g.pad / 2));
  });
});
