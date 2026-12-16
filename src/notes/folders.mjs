// Folders for notes (M19). A note's folder is a path on the note itself, "Arbete/Projekt", so it syncs with the
// note and two devices can never lose a note's place by disagreeing about a separate list of folders. The list of
// folders kept in the settings only remembers folders that have no notes yet.
// Pure functions: no browser code, unit-tested in Node (tests/notes.folders.test.mjs).

export const MAX_NAME = 60;

// One folder name: no slashes (they separate folders), single spaces, at most 60 characters.
export const cleanName = s => String(s == null ? '' : s).replace(/[/\\]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME).trim();
// A full path, tidied: "  Arbete // Projekt " -> "Arbete/Projekt". Anything that is not text is no folder ('').
export const normPath = p => typeof p === 'string' ? p.split('/').map(cleanName).filter(Boolean).join('/') : '';
export const parentOf = p => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
export const nameOf = p => p.slice(p.lastIndexOf('/') + 1);
export const depthOf = p => (p ? p.split('/').length - 1 : 0);
// Is path p the folder root, or inside it? Every path is inside the top level ('').
export const inside = (p, root) => !root || p === root || p.startsWith(root + '/');
// "Arbete/Projekt/X" with "Arbete/Projekt" renamed to "Jobb/P": "Jobb/P/X". Paths outside are left alone.
export const renamePath = (p, from, to) => (from && inside(p, from) ? normPath(to + p.slice(from.length)) : p);
// Where a folder lands when moved into another one (or to the top level, ''). null when it can't go there.
export function movedPath(from, toParent) {
  if (!from || inside(toParent, from)) return null;          // not into itself or one of its own folders
  const to = toParent ? toParent + '/' + nameOf(from) : nameOf(from);
  return to === from ? null : to;
}

const defaultCompare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
// Every folder, its parents included, in tree order: parents before their folders, names in order at each level.
export function folderList(paths, compare = defaultCompare) {
  const all = new Set();
  for (const raw of paths) for (let p = normPath(raw); p; p = parentOf(p)) all.add(p);
  return [...all].sort((a, b) => {
    const A = a.split('/'), B = b.split('/');
    for (let i = 0; i < Math.min(A.length, B.length); i++) { const c = compare(A[i], B[i]) || defaultCompare(A[i], B[i]); if (c) return c; }
    return A.length - B.length;
  });
}
// How many notes each folder holds, its own folders' notes included. Notes with no folder count under ''.
export function folderCounts(notePaths) {
  const out = { '': 0 };
  for (const raw of notePaths) {
    out[''] += 1;
    for (let p = normPath(raw); p; p = parentOf(p)) out[p] = (out[p] || 0) + 1;
  }
  return out;
}
// Does a folder with this name already exist in that parent? Names that differ only in case count as the same.
export function nameTaken(existing, parent, name) {
  const want = (parent ? parent + '/' : '') + cleanName(name);
  return existing.some(p => p.toLowerCase() === want.toLowerCase());
}
