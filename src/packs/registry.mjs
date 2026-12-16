// The whiteboard's registry of themes, tool packs and object kinds. Pure logic (no page, no canvas of its own), so it is
// tested in Node. The page supplies the canvas context when an object is drawn.
//
//   kind   one sort of board object, e.g. 'math.graph'. Stored on the board as { type: 'obj', kind, v, data, x, y, w, h, ... }.
//          spec: { id, pack, version, label: {en, sv}, defaults(), fields: [...], validate(data), draw(c, item, ctx), migrate?(data, from) }
//   pack   a set of tools and kinds that can be switched on for a board: { id, name, icon, tools: [{ id, key, kind, label, data? }] }
//   theme  a starting point for a board: which packs are on and in which order the tools show: { id, name, packs, tools }
//
// Objects of every pack live side by side on one board. A board remembers its theme and the extra packs that are on
// ({ theme, packs }); changing them never touches the objects. An object whose kind is not loaded is kept as it is and
// shown as a placeholder, so nothing is lost when a board meets an older or newer version of the app.

export const MAX_DATA_BYTES = 60000;
const ID = /^[a-z][a-z0-9-]{0,31}$/, KIND = /^[a-z][a-z0-9-]{0,31}\.[a-z][a-z0-9-]{0,47}$/;
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const clone = x => x == null ? x : JSON.parse(JSON.stringify(x));
const fin = v => typeof v === 'number' && isFinite(v);

export function createRegistry() {
  const kinds = new Map(), packs = new Map(), themes = new Map();
  const reg = {};

  // ---------------------------------------------------------------- registration (checked, so a broken pack fails loudly in tests)
  reg.registerKind = spec => {
    if (!spec || !KIND.test(spec.id)) throw new Error('bad kind id: ' + (spec && spec.id));
    if (kinds.has(spec.id)) throw new Error('kind registered twice: ' + spec.id);
    if (!ID.test(spec.pack || '') || spec.id.split('.')[0] !== spec.pack) throw new Error('kind ' + spec.id + ' must start with its pack id');
    if (!Number.isInteger(spec.version) || spec.version < 1) throw new Error('kind ' + spec.id + ' needs a version ≥ 1');
    if (typeof spec.defaults !== 'function' || typeof spec.draw !== 'function') throw new Error('kind ' + spec.id + ' needs defaults() and draw()');
    for (const f of spec.fields || []) {
      if (!/^[a-zA-Z][\w]{0,23}$/.test(f.key) || !['text', 'textarea', 'number', 'select', 'bool', 'color', 'button'].includes(f.type)) throw new Error('bad field in ' + spec.id + ': ' + JSON.stringify(f));
      if (f.type === 'select' && !(Array.isArray(f.options) && f.options.length)) throw new Error('select field without options in ' + spec.id);
    }
    kinds.set(spec.id, Object.freeze(Object.assign({ fields: [], validate: () => true }, spec)));
    return reg;
  };
  reg.registerPack = spec => {
    if (!spec || !ID.test(spec.id)) throw new Error('bad pack id');
    if (packs.has(spec.id)) throw new Error('pack registered twice: ' + spec.id);
    const toolIds = new Set();
    for (const t of spec.tools || []) {
      if (!ID.test(t.id) || toolIds.has(t.id)) throw new Error('bad or duplicate tool id in ' + spec.id + ': ' + t.id);
      toolIds.add(t.id);
    }
    packs.set(spec.id, Object.freeze(Object.assign({ tools: [] }, spec)));
    return reg;
  };
  reg.registerTheme = spec => {
    if (!spec || !ID.test(spec.id)) throw new Error('bad theme id');
    if (themes.has(spec.id)) throw new Error('theme registered twice: ' + spec.id);
    themes.set(spec.id, Object.freeze(Object.assign({ packs: [], tools: [] }, spec)));
    return reg;
  };
  // Extra things a pack offers the page besides its kinds (the symbol palette, the calculator keypad): name -> object.
  const helpers = new Map();
  reg.setHelper = (name, obj) => { if (!/^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/.test(name)) throw new Error('bad helper name: ' + name); helpers.set(name, obj); return reg; };
  reg.helper = name => helpers.get(name) || null;
  reg.kind = id => kinds.get(id) || null;
  reg.pack = id => packs.get(id) || null;
  reg.theme = id => themes.get(id) || null;
  reg.kinds = () => [...kinds.values()];
  reg.packs = () => [...packs.values()];
  reg.themes = () => [...themes.values()];

  // ---------------------------------------------------------------- what a board has switched on
  // Always returns something usable: an unknown theme becomes "general"; unknown packs are dropped from the list of
  // packs to show (they stay in the stored value, see `keep`), duplicates removed, at most 12.
  reg.boardMeta = board => {
    const theme = board && typeof board.theme === 'string' && themes.has(board.theme) ? board.theme : 'general';
    const stored = board && Array.isArray(board.packs) ? board.packs.filter(p => typeof p === 'string' && ID.test(p)) : [];
    const own = (themes.get(theme) || { packs: [] }).packs;
    const active = [...new Set([...own, ...stored])].filter(p => packs.has(p)).slice(0, 12);
    return { theme, stored: [...new Set(stored)].slice(0, 24), active };
  };
  // The fields to store on the board. Changing the theme keeps the extra packs the user chose.
  reg.setTheme = (board, theme) => {
    if (!themes.has(theme)) throw new Error('unknown theme: ' + theme);
    return { theme, packs: reg.boardMeta(board).stored };
  };
  reg.setPack = (board, pack, on) => {
    if (!packs.has(pack)) throw new Error('unknown pack: ' + pack);
    const m = reg.boardMeta(board), set = new Set(m.stored);
    if (on) set.add(pack); else set.delete(pack);
    return { theme: m.theme, packs: [...set] };
  };

  // ---------------------------------------------------------------- toolbar
  // Order: the theme's own tool order first, then the rest of the active packs' tools. A user's pinned tools come first
  // of all. prefs = { pinned: [toolId], hidden: [toolId] }. Tool ids are unique across packs as "pack.tool".
  reg.toolbar = (board, prefs = {}) => {
    const m = reg.boardMeta(board), theme = themes.get(m.theme) || { tools: [] };
    const all = [];
    for (const pid of m.active) for (const t of packs.get(pid).tools) all.push({ id: pid + '.' + t.id, pack: pid, tool: t });
    const byId = new Map(all.map(x => [x.id, x]));
    const order = [], seen = new Set();
    const add = id => { const x = byId.get(id); if (x && !seen.has(id)) { seen.add(id); order.push(x); } };
    for (const id of Array.isArray(prefs.pinned) ? prefs.pinned : []) add(id);
    for (const id of theme.tools) add(id);
    for (const x of all) add(x.id);
    const hidden = new Set(Array.isArray(prefs.hidden) ? prefs.hidden : []);
    return order.filter(x => !hidden.has(x.id) || (prefs.pinned || []).includes(x.id));
  };

  // ---------------------------------------------------------------- objects
  // New object of a kind, centred on (cx, cy). Extra fields override the defaults (checked like any other change).
  reg.create = (kindId, cx, cy, id, extra = {}) => {
    const k = kinds.get(kindId);
    if (!k) throw new Error('unknown kind: ' + kindId);
    const d = k.defaults(), w = d.w || 320, h = d.h || 220;
    const it = { id, type: 'obj', kind: k.id, v: k.version, x: cx - w / 2, y: cy - h / 2, w, h, data: clone(d.data) || {} };
    for (const [key, val] of Object.entries(extra)) if (key === 'data') Object.assign(it.data, clone(val)); else if (['z', 'author'].includes(key)) it[key] = val;
    return it;
  };
  const size = d => { try { return JSON.stringify(d).length; } catch (e) { return Infinity; } };
  // Whether an object's own parts are acceptable. Known kinds are checked by their pack; unknown kinds only for shape
  // and size (they're kept untouched). Used by the board's item check, so it also guards what other people send.
  reg.validObj = it => {
    if (!it || it.type !== 'obj' || typeof it.kind !== 'string' || !KIND.test(it.kind)) return false;
    if (!isObj(it.data) || size(it.data) > MAX_DATA_BYTES) return false;
    if (it.v != null && !(Number.isInteger(it.v) && it.v >= 1 && it.v < 1000)) return false;
    const k = kinds.get(it.kind);
    if (!k) return true;
    if (it.v != null && it.v > k.version) return true;           // made by a newer app: keep it, show it as a placeholder
    try { return k.validate(it.data) !== false; } catch (e) { return false; }
  };
  // Bring an object saved by an older version of its kind up to date. Unknown fields are kept.
  reg.migrate = it => {
    const k = it && kinds.get(it.kind);
    if (!k || !k.migrate || !(it.v < k.version)) return it;
    const out = clone(it); let v = out.v || 1;
    while (v < k.version) { out.data = k.migrate(out.data, v) || out.data; v++; }
    out.v = k.version; return out;
  };
  // Can this object be drawn by the loaded packs? Otherwise the page shows a labelled placeholder.
  reg.drawable = it => { const k = kinds.get(it.kind); return !!k && !(it.v > k.version); };

  // ---------------------------------------------------------------- editing an object's fields (the contextual toolbar)
  reg.fieldsOf = it => { const k = it && kinds.get(it.kind); return k && !(it.v > k.version) ? k.fields : []; };
  // The fields to show for this object now: a field with `when: { key: [values] }` shows only while the object's data matches
  // (e.g. the side c only for triangles). Fields may share a key with different labels for different cases.
  reg.visibleFields = it => {
    const fields = reg.fieldsOf(it); if (!fields.some(f => f.when)) return fields;
    const def = (kinds.get(it.kind).defaults().data) || {}, val = k => (it.data && it.data[k] != null ? it.data[k] : def[k]);
    return fields.filter(f => !f.when || Object.entries(f.when).every(([k, vals]) => vals.includes(val(k))));
  };
  // Returns a changed copy, or null when the value isn't allowed. Numbers are clamped, text is cut, selects are checked.
  // who = { cid } is the person making the change, when known (a poll uses it to undo that person's own vote).
  reg.setField = (it, key, value, who) => {
    const f = reg.fieldsOf(it).find(x => x.key === key);
    if (!f) return null;
    let v = value;
    if (f.type === 'number') { v = typeof v === 'string' ? Number(v.replace(',', '.')) : v; if (!fin(v)) return null; if (f.int) v = Math.round(v); if (fin(f.min)) v = Math.max(f.min, v); if (fin(f.max)) v = Math.min(f.max, v); }
    else if (f.type === 'text' || f.type === 'textarea') { if (typeof v !== 'string') return null; v = v.slice(0, f.maxLength || 500); }
    else if (f.type === 'bool') v = !!v;
    else if (f.type === 'color') { if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) return null; }
    else if (f.type === 'select') { if (!f.options.some(o => (o && o.value !== undefined ? o.value : o) === v)) return null; }
    const out = clone(it); if (f.type !== 'button') out.data[key] = v;          // a button stores nothing: the kind's change() acts on it
    const k = kinds.get(it.kind); if (k.change) k.change(out, key, who);     // a kind may adjust other fields (e.g. swap an example text)
    return reg.validObj(out) ? out : null;
  };

  // ---------------------------------------------------------------- points inside an object that can be dragged
  // A kind may offer handles(it) -> [{ id, x, y }] in board coordinates (e.g. the free points of a construction) and
  // moveHandle(it, id, x, y, opts) that changes its own data. moveHandle here returns a changed copy, or null.
  reg.handles = it => {
    const k = it && kinds.get(it.kind);
    if (!k || !k.handles || !reg.drawable(it) || !reg.validObj(it)) return [];
    try { return (k.handles(it) || []).filter(h => h && typeof h.id === 'string' && fin(h.x) && fin(h.y)).slice(0, 100); } catch (e) { return []; }
  };
  reg.moveHandle = (it, id, x, y, opts = {}) => {
    const k = it && kinds.get(it.kind);
    if (!k || !k.moveHandle || !reg.drawable(it) || !fin(x) || !fin(y)) return null;
    const out = clone(it);
    try { if (k.moveHandle(out, id, x, y, opts) === false) return null; } catch (e) { return null; }
    return reg.validObj(out) ? out : null;
  };

  // ---------------------------------------------------------------- user workspace: pinned tools and saved presets
  const sane = (v, max) => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/.test(x)) : []).slice(0, max);
  reg.cleanPrefs = p => {
    p = isObj(p) ? p : {};
    const presets = (Array.isArray(p.presets) ? p.presets : []).filter(x => isObj(x) && typeof x.name === 'string' && x.name.trim()).slice(0, 12)
      .map(x => ({ name: x.name.trim().slice(0, 40), theme: themes.has(x.theme) ? x.theme : 'general', packs: (Array.isArray(x.packs) ? x.packs : []).filter(id => packs.has(id)).slice(0, 12), pinned: sane(x.pinned, 40), hidden: sane(x.hidden, 80) }));
    return { pinned: sane(p.pinned, 40), hidden: sane(p.hidden, 80), presets };
  };
  // Pinning a tool shows it first (and un-hides it); hiding a tool takes it out of the toolbar (and un-pins it).
  reg.pin = (prefs, toolId, on) => {
    const p = reg.cleanPrefs(prefs), set = p.pinned.filter(x => x !== toolId);
    if (on) { set.push(toolId); p.hidden = p.hidden.filter(x => x !== toolId); }
    return Object.assign(p, { pinned: set.slice(0, 40) });
  };
  reg.hide = (prefs, toolId, on) => {
    const p = reg.cleanPrefs(prefs), set = p.hidden.filter(x => x !== toolId);
    if (on) { set.push(toolId); p.pinned = p.pinned.filter(x => x !== toolId); }
    return Object.assign(p, { hidden: set.slice(-80) });
  };
  // Every tool of the board's active packs with the user's choices, for the "customise tools" list (hidden ones included).
  reg.allTools = (board, prefs = {}) => {
    const p = reg.cleanPrefs(prefs), shown = reg.toolbar(board, Object.assign({}, p, { hidden: [] }));
    return shown.map(x => Object.assign({}, x, { pinned: p.pinned.includes(x.id), hidden: p.hidden.includes(x.id) && !p.pinned.includes(x.id) }));
  };
  reg.deletePreset = (prefs, name) => { const p = reg.cleanPrefs(prefs); p.presets = p.presets.filter(x => x.name !== name); return p; };
  reg.savePreset = (prefs, name, board) => {
    const p = reg.cleanPrefs(prefs), m = reg.boardMeta(board);
    name = String(name || '').trim().slice(0, 40);
    if (!name) return null;
    const preset = { name, theme: m.theme, packs: m.stored.filter(id => packs.has(id)), pinned: p.pinned, hidden: p.hidden };
    p.presets = p.presets.filter(x => x.name !== name).concat([preset]).slice(-12);
    return p;
  };
  // What applying a preset to a board and to the user's prefs gives. Objects on the board are never touched.
  reg.applyPreset = (prefs, name) => {
    const p = reg.cleanPrefs(prefs), preset = p.presets.find(x => x.name === name);
    if (!preset) return null;
    return { board: { theme: preset.theme, packs: preset.packs }, prefs: Object.assign({}, p, { pinned: preset.pinned, hidden: preset.hidden }) };
  };
  return reg;
}
