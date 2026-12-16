// The code highlighter: it must give back the text exactly, colour the usual things right, and never hang or throw.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, parseLines, guessLang, LANGS } from '../src/code/highlight.mjs';

const join = lines => lines.map(l => l.map(t => t.s).join('')).join('\n');
const types = (src, lang) => tokenize(src, lang).flat().filter(t => t.s.trim()).map(t => t.t + ':' + t.s);
const has = (src, lang, ...want) => { const got = types(src, lang); for (const w of want) assert.ok(got.includes(w), `${w} not in ${got.join(' ')}`); };

describe('the text comes back exactly', () => {
  const samples = {
    js: 'const re = /a\\/b[/]c/gi, n = 0x1F + 3.5e-2;\n// note\nlet s = `multi\nline ${x}`; a / b / c;\n/* block\ncomment */ fn(1)',
    ts: 'interface User { id: number; name?: string }\n@Component({})\nexport type T = Record<string, User>;',
    py: 'def f(x: int) -> str:\n    """doc\n    string"""\n    return f"{x}" + r\'\\d\'  # comment\n@decorator\nclass A(B): pass',
    java: 'public class Main {\n  @Override public static void main(String[] args) { System.out.println("hi"); }\n}',
    cs: 'using System;\nnamespace App { public record Point(int X, int Y); }',
    c: '#include <stdio.h>\n  #define MAX 10\nint main(void) { char c = \'x\'; return a#b; }',
    go: 'package main\nfunc main() { s := `raw\nstring`; fmt.Println(s, nil) }',
    sql: "SELECT id, name FROM users WHERE name LIKE 'A%' -- comment\n/* c */ ORDER BY id DESC;",
    json: '{\n  "name": "Pinglapp",\n  "n": -1.5e3, "ok": true, "x": null\n}',
    html: '<!-- c -->\n<div class="a" data-x=\'1\' hidden>Hi &amp; bye</div>\n<br/>',
    css: '/* c */\n.btn:hover, #id > a { color: #fff; margin: 0 1.5rem; --x: calc(100% - 2px) !important; }\n@media (max-width: 600px) { a { b: c } }',
    sh: '#!/bin/bash\necho "Hi $USER" ${HOME} # comment\nexport A=1; ls a#b',
    plain: 'just text\n\twith tabs',
  };
  for (const [lang, src] of Object.entries(samples)) test(lang, () => { assert.equal(join(tokenize(src, lang)), src); assert.equal(tokenize(src, lang).length, src.split('\n').length); });
  test('CRLF becomes LF; null and numbers are text', () => { assert.equal(join(tokenize('a\r\nb\rc', 'js')), 'a\nb\nc'); assert.equal(join(tokenize(null, 'js')), ''); assert.equal(join(tokenize(42, 'py')), '42'); });
  test('unknown language is plain', () => { assert.deepEqual(tokenize('x = 1', 'cobol'), [[{ t: 'plain', s: 'x = 1' }]]); });
});

describe('colours', () => {
  test('JavaScript', () => {
    has('const x = 1; function f() { return "s"; } // c', 'js', 'kw:const', 'num:1', 'kw:function', 'fn:f', 'kw:return', 'str:"s"', 'com:// c');
    has('a = b / c / d', 'js', 'op:/'); has('x = /ab+c/g.test(s)', 'js', 'str:/ab+c/g'); has('new Map()', 'js', 'kw:new', 'type:Map');
  });
  test('regex after return, division after a number or a name', () => { has('return /x/', 'js', 'str:/x/'); assert.ok(!types('n / 2 / 3', 'js').some(t => t.startsWith('str'))); assert.ok(!types('arr[0] / 2', 'js').some(t => t.startsWith('str'))); });
  test('template strings span lines; normal strings do not', () => {
    const l = tokenize('a = `x\ny`', 'js'); assert.equal(l[1][0].t, 'str');
    const m = tokenize('a = "x\ny"', 'js'); assert.equal(m[1][0].t, 'plain');
  });
  test('TypeScript', () => { has('interface A { b: string }', 'ts', 'kw:interface', 'type:A', 'type:string'); has('@Input() x', 'ts', 'meta:@Input'); });
  test('Python', () => {
    has('def f(self): return None  # c', 'py', 'kw:def', 'fn:f', 'kw:self', 'kw:return', 'kw:None', 'com:# c');
    has('x = f"a{b}" + rb\'c\'', 'py', 'str:f"a{b}"', "str:rb'c'");
    const l = tokenize('"""a\nb"""\nx', 'py'); assert.equal(l[0][0].t, 'str'); assert.equal(l[1][0].t, 'str'); assert.equal(l[2][0].t, 'plain');
  });
  test('C preprocessor only at the start of a line', () => { has('#include <x>\n  #if A', 'c', 'meta:#include <x>', 'meta:#if A'); assert.ok(!types('a #b', 'c').some(t => t.startsWith('meta'))); });
  test('SQL ignores case', () => { has('select Id from T where x is NULL', 'sql', 'kw:select', 'kw:from', 'kw:where', 'kw:is', 'kw:NULL'); has('id UUID primary key', 'sql', 'type:UUID', 'kw:primary'); });
  test('JSON keys and values', () => { has('{"a": "b", "c": 1, "d": false}', 'json', 'attr:"a"', 'str:"b"', 'num:1', 'kw:false'); });
  test('HTML', () => { has('<a href="x">t</a><!-- c -->', 'html', 'tag:<a', 'attr:href', 'str:"x"', 'tag:>', 'tag:</a', 'com:<!-- c -->'); });
  test('CSS', () => { has('.a { color: #ff0000; width: 10px; } @media x {}', 'css', 'type:.a', 'attr:color', 'num:#ff0000', 'num:10px', 'kw:@media'); });
  test('Shell variables and comments, # inside a word is not a comment', () => { has('echo $HOME ${X} # c', 'sh', 'var:$HOME', 'var:${X}', 'com:# c'); assert.ok(!types('a#b', 'sh').some(t => t.startsWith('com'))); });
  test('numbers inside names are not numbers', () => { assert.ok(!types('x1 = a2b', 'js').some(t => t.startsWith('num'))); has('1_000n 0b1010 .5', 'js', 'num:1_000n', 'num:0b1010', 'num:.5'); });
  test('unterminated comments and strings run to the end without throwing', () => {
    for (const lang of LANGS) for (const s of ['/* x', '"abc', "'", '`', '"""', '<!--', '<a href="', '${', '@', '#', '/', '\\']) assert.equal(join(tokenize(s, lang)), s);
  });
});

describe('robustness', () => {
  test('fuzz: random code-ish text in every language comes back exactly', () => {
    const bits = ['a', 'Z', '1', '.', '"', "'", '`', '/', '*', '#', '\n', ' ', '\t', '<', '>', '=', '$', '{', '}', '(', ')', '@', '-', '\\', 'é', '😀', ';', ':', '!', '[', ']'];
    let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    for (let k = 0; k < 600; k++) {
      let s = ''; const n = rnd(60); for (let i = 0; i < n; i++) s += bits[rnd(bits.length)];
      for (const lang of LANGS) assert.equal(join(tokenize(s, lang)), s, JSON.stringify([lang, s]));
    }
  });
  test('large input stays fast', () => {
    const big = ('function f(a, b) { return a / b + "x" + `y`; } // c\n').repeat(400);
    const t0 = Date.now(); for (const lang of LANGS) tokenize(big, lang); assert.ok(Date.now() - t0 < 1500, 'took ' + (Date.now() - t0) + ' ms');
    const nasty = '/'.repeat(5000) + '"'.repeat(5000) + '<'.repeat(5000);
    const t1 = Date.now(); for (const lang of LANGS) tokenize(nasty, lang); assert.ok(Date.now() - t1 < 1500, 'took ' + (Date.now() - t1) + ' ms');
  });
});

describe('helpers', () => {
  test('parseLines', () => {
    assert.deepEqual([...parseLines('3, 5-7')], [3, 5, 6, 7]); assert.deepEqual([...parseLines('7-5')], [5, 6, 7]);
    assert.deepEqual([...parseLines('x, 0, -1, 2')], [2]); assert.equal(parseLines('1-999999', 100).size, 100); assert.equal(parseLines(null).size, 0);
  });
  test('guessLang', () => {
    assert.equal(guessLang('{"a": 1}'), 'json'); assert.equal(guessLang('<div>x</div>'), 'html'); assert.equal(guessLang('SELECT * FROM t'), 'sql');
    assert.equal(guessLang('def f():\n  pass'), 'py'); assert.equal(guessLang('#include <stdio.h>'), 'c'); assert.equal(guessLang('const x = () => 1'), 'js');
    assert.equal(guessLang('let x: number = 1; interface A {}'), 'ts'); assert.equal(guessLang('.a { color: red; }'), 'css'); assert.equal(guessLang('hello there'), 'plain');
  });
});
