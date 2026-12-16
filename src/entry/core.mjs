// Always-loaded part of the whiteboard packs: the registry with every pack's name and tools. Pack code is added later
// with PingPacks.load(id) (hosted: a script file; portable: embedded text), which calls PingPacks.define.
import { createRegistry } from '../packs/registry.mjs';
import { registerManifests } from '../packs/manifests.mjs';
import { read, learn, cleanLearned, toTex } from '../ink/recognize.mjs';

const registry = registerManifests(createRegistry());
// handwriting recognition works in every theme, so it is in the always-loaded part
registry.setHelper('ink.read', { read, learn, cleanLearned, toTex });
const defined = new Set();
globalThis.PingPacks = {
  registry,
  has: id => defined.has(id),
  // called by a pack's own bundle once it has loaded
  define(id, register) { if (defined.has(id)) return; register(registry); defined.add(id); },
};
