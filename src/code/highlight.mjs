// A small, dependency-free syntax highlighter for code on the whiteboard. It never runs the code: it only splits the
// text into coloured pieces. tokenize(src, lang) → lines, each an array of { t: type, s: text } whose texts joined
// give back the line exactly. Types: kw, type, fn, str, num, com, op, meta, tag, attr, var, plain.
const set = s => new Set(s.split(' '));

const JS_KW = set('break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch this throw try typeof var void while with yield async await as get set true false null undefined NaN Infinity');
const TS_EXTRA = 'interface type enum implements private protected public readonly abstract declare namespace keyof infer is satisfies';
const PY_KW = set('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case True False None self');
const PY_TYPES = set('int float str bool list dict set tuple bytes object type range Exception');
const JAVA_KW = set('abstract assert break case catch class const continue default do else enum extends final finally for goto if implements import instanceof interface native new package private protected public return static strictfp super switch synchronized this throw throws transient try volatile while var record true false null');
const CS_KW = set('abstract as base break case catch checked class const continue default delegate do else enum event explicit extern finally fixed for foreach goto if implicit in interface internal is lock namespace new operator out override params private protected public readonly ref return sealed sizeof stackalloc static struct switch this throw try typeof unchecked unsafe using virtual void volatile while async await var record get set init true false null');
const C_KW = set('auto break case const continue default do else enum extern for goto if inline register restrict return sizeof static struct switch typedef union volatile while class namespace template typename public private protected virtual override new delete this nullptr true false using operator friend constexpr');
const C_TYPES = set('void char short int long float double signed unsigned bool size_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t string boolean byte decimal object dynamic');
const GO_KW = set('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil iota');
const GO_TYPES = set('bool byte complex64 complex128 error float32 float64 int int8 int16 int32 int64 rune string uint uint8 uint16 uint32 uint64 uintptr any');
const SQL_KW = set('select from where and or not insert into values update set delete create table view index drop alter add column primary key foreign references join inner left right full outer on as group by order having limit offset distinct union all exists in is null like between case when then else end asc desc default unique check constraint if begin commit rollback transaction with returning cascade true false count sum avg min max');
const SQL_TYPES = set('int integer bigint smallint serial bigserial decimal numeric real float double precision varchar char text boolean bool date time timestamp timestamptz interval uuid json jsonb bytea');
const SH_KW = set('if then else elif fi for while until do done case esac in function return exit break continue export local readonly declare set unset shift source alias echo cd ls cat grep sed awk git npm node sudo');

export const LANGS = ['plain', 'js', 'ts', 'py', 'java', 'cs', 'c', 'go', 'sql', 'json', 'html', 'css', 'sh'];
export const LANG_NAMES = { plain: 'Text', js: 'JavaScript', ts: 'TypeScript', py: 'Python', java: 'Java', cs: 'C#', c: 'C / C++', go: 'Go', sql: 'SQL', json: 'JSON', html: 'HTML / XML', css: 'CSS', sh: 'Shell' };

const CLIKE = {
  js: { kw: JS_KW, types: set('Array Object String Number Boolean Map Set Promise Date RegExp Error JSON Math Symbol BigInt'), line: ['//'], block: [['/*', '*/']], quotes: ['"', "'", '`'], multi: '`', caps: true, deco: false, regex: true },
  ts: { kw: new Set([...JS_KW, ...TS_EXTRA.split(' ')]), types: set('string number boolean any unknown never void object Array Record Partial Readonly Promise Map Set Date Error'), line: ['//'], block: [['/*', '*/']], quotes: ['"', "'", '`'], multi: '`', caps: true, deco: true, regex: true },
  py: { kw: PY_KW, types: PY_TYPES, line: ['#'], block: [], quotes: ['"', "'"], triple: true, caps: true, deco: true, prefixes: /[rbfuRBFU]{1,2}$/ },
  java: { kw: JAVA_KW, types: C_TYPES, line: ['//'], block: [['/*', '*/']], quotes: ['"', "'"], caps: true, deco: true },
  cs: { kw: CS_KW, types: C_TYPES, line: ['//'], block: [['/*', '*/']], quotes: ['"', "'"], caps: true, deco: false, attrs: true },
  c: { kw: C_KW, types: C_TYPES, line: ['//'], block: [['/*', '*/']], quotes: ['"', "'"], caps: true, pre: true },
  go: { kw: GO_KW, types: GO_TYPES, line: ['//'], block: [['/*', '*/']], quotes: ['"', "'", '`'], multi: '`', caps: false },
  sql: { kw: SQL_KW, types: SQL_TYPES, line: ['--'], block: [['/*', '*/']], quotes: ["'", '"'], nocase: true },
  sh: { kw: SH_KW, types: new Set(), line: ['#'], block: [], quotes: ['"', "'"], vars: true },
};

const ID_START = /[A-Za-z_$À-￿]/, ID = /[\w$À-￿]/;
const NUM = /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.\d[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?)[a-zA-Z]*/;

function scanClike(src, L) {
  const out = []; let i = 0, prevSig = '';      // prevSig: the last non-space token type+text (to tell a regex from a division)
  const push = (t, s) => { if (!s) return; out.push({ t, s }); if (!/^\s+$/.test(s)) prevSig = t + ':' + s; };
  const startsAt = (s, k) => src.startsWith(s, k);
  while (i < src.length) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { let j = i; while (j < src.length && /[ \t\r\n]/.test(src[j])) j++; push('plain', src.slice(i, j)); i = j; continue; }
    const bc = L.block.find(([a]) => startsAt(a, i));
    if (bc) { const e = src.indexOf(bc[1], i + bc[0].length), j = e < 0 ? src.length : e + bc[1].length; push('com', src.slice(i, j)); i = j; continue; }
    if (L.line.some(a => startsAt(a, i)) && !(L.vars && ch === '#' && i > 0 && !/\s/.test(src[i - 1]))) {
      let j = src.indexOf('\n', i); if (j < 0) j = src.length; push('com', src.slice(i, j)); i = j; continue;
    }
    if (L.pre && ch === '#' && /^[ \t]*$/.test(src.slice(src.lastIndexOf('\n', i - 1) + 1, i))) {          // a preprocessor line: # first on its line
      let j = src.indexOf('\n', i); if (j < 0) j = src.length; push('meta', src.slice(i, j)); i = j; continue;
    }
    if (L.triple && (startsAt('"""', i) || startsAt("'''", i))) {
      const q = src.slice(i, i + 3), e = src.indexOf(q, i + 3), j = e < 0 ? src.length : e + 3; push('str', src.slice(i, j)); i = j; continue;
    }
    if (L.quotes.includes(ch)) {
      let j = i + 1;
      while (j < src.length && src[j] !== ch) { if (src[j] === '\\') j++; else if (src[j] === '\n' && ch !== L.multi) break; j++; }
      j = Math.min(src.length, src[j] === ch ? j + 1 : j);
      push('str', src.slice(i, j)); i = j; continue;
    }
    if (L.vars && ch === '$') { const m = /^\$(?:\{[^}\n]*\}?|\w+|[@#?*!$-])/.exec(src.slice(i)); if (m) { push('var', m[0]); i += m[0].length; continue; } }
    if ((L.deco || L.attrs) && ch === '@' && ID_START.test(src[i + 1] || '')) { let j = i + 1; while (j < src.length && (ID.test(src[j]) || src[j] === '.')) j++; push('meta', src.slice(i, j)); i = j; continue; }
    if (L.regex && ch === '/' && regexAllowed(prevSig)) {
      let j = i + 1, cls = false;
      while (j < src.length && src[j] !== '\n') { if (src[j] === '\\') j += 2; else { if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '/' && !cls) break; j++; } }
      if (src[j] === '/') { j++; while (j < src.length && /[a-z]/.test(src[j])) j++; push('str', src.slice(i, j)); i = j; continue; }
    }
    if (/\d/.test(ch) || (ch === '.' && /\d/.test(src[i + 1] || ''))) {
      if (i === 0 || !ID.test(src[i - 1])) { const m = NUM.exec(src.slice(i, i + 80)); if (m) { push('num', m[0]); i += m[0].length; continue; } }
    }
    if (ID_START.test(ch)) {
      let j = i + 1; while (j < src.length && ID.test(src[j])) j++;
      const w = src.slice(i, j), key = L.nocase ? w.toLowerCase() : w;
      // a Python string prefix (r"…", f'…') belongs to the string
      if (L.prefixes && L.prefixes.test(w) && w.length <= 2 && L.quotes.includes(src[j])) { const q = src[j]; let k = j + 1; while (k < src.length && src[k] !== q && src[k] !== '\n') { if (src[k] === '\\') k++; k++; } k = Math.min(src.length, src[k] === q ? k + 1 : k); push('str', src.slice(i, k)); i = k; continue; }
      let k = j; while (src[k] === ' ') k++;
      const t = L.kw.has(key) ? 'kw' : L.types.has(key) ? 'type' : src[k] === '(' ? 'fn' : L.caps && /^[A-Z](?:\w*[a-z]\w*)?$/.test(w) ? 'type' : 'plain';
      push(t, w); i = j; continue;
    }
    push(/[{}()[\];,.]/.test(ch) ? 'plain' : 'op', ch); i++;
  }
  return out;
}
function regexAllowed(prev) {
  if (!prev) return true;
  const [t, s] = [prev.slice(0, prev.indexOf(':')), prev.slice(prev.indexOf(':') + 1)];
  if (t === 'num' || t === 'str' || t === 'type' || t === 'fn') return false;
  if (t === 'plain') return /^[(,;[{!&|?:=]$/.test(s) || /^(?:return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)$/.test(s);
  if (t === 'kw') return !/^(?:this|super|true|false|null|undefined)$/.test(s);
  return t === 'op';
}

function scanJson(src) {
  const out = []; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"') {
      let j = i + 1; while (j < src.length && src[j] !== '"' && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      j = Math.min(src.length, src[j] === '"' ? j + 1 : j);
      let k = j; while (src[k] === ' ' || src[k] === '\t') k++;
      out.push({ t: src[k] === ':' ? 'attr' : 'str', s: src.slice(i, j) }); i = j; continue;
    }
    const m = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(src.slice(i, i + 60)) || /^(?:true|false|null)\b/.exec(src.slice(i, i + 6));
    if (m && (i === 0 || !/\w/.test(src[i - 1]))) { out.push({ t: /\d/.test(m[0]) ? 'num' : 'kw', s: m[0] }); i += m[0].length; continue; }
    let j = i + 1; while (j < src.length && !/["\-\dtfn]/.test(src[j])) j++;
    out.push({ t: 'plain', s: src.slice(i, j) }); i = j;
  }
  return out;
}

function scanHtml(src) {
  const out = []; let i = 0;
  const push = (t, s) => { if (s) out.push({ t, s }); };
  while (i < src.length) {
    if (src.startsWith('<!--', i)) { const e = src.indexOf('-->', i + 4), j = e < 0 ? src.length : e + 3; push('com', src.slice(i, j)); i = j; continue; }
    if (src[i] === '<' && /[!/?A-Za-z]/.test(src[i + 1] || '')) {
      const m = /^<[/!?]?[\w:.-]*/.exec(src.slice(i, i + 80)); push('tag', m[0]); i += m[0].length;
      while (i < src.length && src[i] !== '>' && !(src[i] === '<')) {
        const ws = /^\s+/.exec(src.slice(i)); if (ws) { push('plain', ws[0]); i += ws[0].length; continue; }
        if (src[i] === '"' || src[i] === "'") { const q = src[i], e = src.indexOf(q, i + 1), j = e < 0 ? src.length : e + 1; push('str', src.slice(i, j)); i = j; continue; }
        const a = /^[^\s=>"'/<]+/.exec(src.slice(i)); if (a) { push('attr', a[0]); i += a[0].length; continue; }
        push('op', src[i]); i++;
      }
      if (src[i] === '>') { push('tag', '>'); i++; }
      continue;
    }
    if (src[i] === '&') { const m = /^&#?\w+;/.exec(src.slice(i, i + 12)); if (m) { push('num', m[0]); i += m[0].length; continue; } }
    let j = i + 1; while (j < src.length && src[j] !== '<' && src[j] !== '&') j++;
    push('plain', src.slice(i, j)); i = j;
  }
  return out;
}

function scanCss(src) {
  const out = []; let i = 0, depth = 0;
  const push = (t, s) => { if (s) out.push({ t, s }); };
  while (i < src.length) {
    const ch = src[i];
    if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i + 2), j = e < 0 ? src.length : e + 2; push('com', src.slice(i, j)); i = j; continue; }
    if (ch === '"' || ch === "'") { let j = i + 1; while (j < src.length && src[j] !== ch && src[j] !== '\n') { if (src[j] === '\\') j++; j++; } j = Math.min(src.length, src[j] === ch ? j + 1 : j); push('str', src.slice(i, j)); i = j; continue; }
    if (ch === '{') { depth++; push('plain', ch); i++; continue; }
    if (ch === '}') { depth = Math.max(0, depth - 1); push('plain', ch); i++; continue; }
    if (ch === '@') { const m = /^@[\w-]+/.exec(src.slice(i)); if (m) { push('kw', m[0]); i += m[0].length; continue; } }
    if (depth > 0) {
      const prop = /^(--[\w-]+|-?[a-zA-Z][\w-]*)(\s*)(?=:)/.exec(src.slice(i));
      if (prop && (i === 0 || /[\s{;]/.test(src[i - 1]))) { push('attr', prop[1]); push('plain', prop[2]); i += prop[0].length; continue; }
      const hex = /^#[\da-fA-F]{3,8}\b/.exec(src.slice(i)); if (hex) { push('num', hex[0]); i += hex[0].length; continue; }
      const num = /^-?(?:\d+\.?\d*|\.\d+)(?:%|[a-zA-Z]+)?/.exec(src.slice(i)); if (num && (i === 0 || !/[\w-]/.test(src[i - 1]))) { push('num', num[0]); i += num[0].length; continue; }
      const fn = /^[a-zA-Z-]+(?=\()/.exec(src.slice(i)); if (fn) { push('fn', fn[0]); i += fn[0].length; continue; }
      if (src.startsWith('!important', i)) { push('kw', '!important'); i += 10; continue; }
    } else {
      const sel = /^[.#][\w-]+|^::?[\w-]+/.exec(src.slice(i)); if (sel) { push(sel[0][0] === ':' ? 'kw' : 'type', sel[0]); i += sel[0].length; continue; }
      const tag = /^[a-zA-Z][\w-]*/.exec(src.slice(i)); if (tag) { push('tag', tag[0]); i += tag[0].length; continue; }
    }
    let j = i + 1; while (j < src.length && !/[/"'{}@#.:\w-]/.test(src[j]) && !(depth > 0 && /[\d#]/.test(src[j]))) j++;
    push('plain', src.slice(i, j)); i = j;
  }
  return out;
}

// The tokens split into lines (a token spanning lines, e.g. a block comment, is cut at each newline).
export function tokenize(src, lang = 'plain') {
  src = String(src == null ? '' : src).replace(/\r\n?/g, '\n');
  let toks;
  if (lang === 'json') toks = scanJson(src);
  else if (lang === 'html') toks = scanHtml(src);
  else if (lang === 'css') toks = scanCss(src);
  else if (CLIKE[lang]) toks = scanClike(src, CLIKE[lang]);
  else toks = [{ t: 'plain', s: src }];
  const lines = [[]];
  for (const tk of toks) {
    const parts = tk.s.split('\n');
    parts.forEach((p, k) => { if (k) lines.push([]); if (p) lines[lines.length - 1].push({ t: tk.t, s: p }); });
  }
  return lines;
}

// Which lines to highlight, from text like "3, 5-7". 1-based line numbers; at most `max` lines.
export function parseLines(spec, max = 2000) {
  const out = new Set();
  for (const part of String(spec || '').split(/[,;\s]+/)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part); if (!m) continue;
    let a = +m[1], b = m[2] ? +m[2] : a; if (b < a) [a, b] = [b, a];
    for (let n = Math.max(1, a); n <= Math.min(b, max); n++) out.add(n);
  }
  return out;
}

// A guess at the language when the user hasn't picked one (only used for pasted code).
export function guessLang(src) {
  const s = String(src || '').slice(0, 2000);
  if (/^\s*[{[]/.test(s) && /"\s*:/.test(s) && !/;\s*$/m.test(s)) return 'json';
  if (/^\s*</.test(s) && /<\/?[a-z][\w-]*[\s>]/i.test(s)) return 'html';
  if (/^\s*(select|insert|update|delete|create|alter|with)\b/i.test(s)) return 'sql';
  if (/^\s*(def |class \w+(\(.*\))?:|import \w+$|from \w+ import|print\()/m.test(s)) return 'py';
  if (/^#!.*\b(ba)?sh\b/.test(s) || /^\s*(echo|cd|export|sudo|npm|git) /m.test(s)) return 'sh';
  if (/^\s*package \w+\s*$/m.test(s) && /\bfunc\b/.test(s)) return 'go';
  if (/\b(public|private) (static )?(class|void)\b/.test(s) && /System\.out|String\[\]/.test(s)) return 'java';
  if (/\busing System|namespace \w+|Console\.Write/.test(s)) return 'cs';
  if (/#include\s*[<"]/.test(s)) return 'c';
  if (/^[\s\S]*[.#]?[\w-]+\s*\{[^}]*:[^}]*;/.test(s) && !/\b(function|const|let|var|=>)\b/.test(s)) return 'css';
  if (/:\s*(string|number|boolean)\b|\binterface \w+|\btype \w+ =/.test(s)) return 'ts';
  if (/\b(function|const|let|var|=>|console\.)/.test(s)) return 'js';
  return 'plain';
}
