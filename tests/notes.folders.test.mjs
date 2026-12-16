// Folders for notes: the pure path rules (src/notes/folders.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, normPath, parentOf, nameOf, depthOf, inside, renamePath, movedPath, folderList, folderCounts, nameTaken } from '../src/notes/folders.mjs';

test('names and paths are tidied: no slashes in a name, single spaces, at most 60 characters', () => {
  assert.equal(cleanName('  Arbete  och   fritid '), 'Arbete och fritid');
  assert.equal(cleanName('a/b\\c'), 'a b c');
  assert.equal(cleanName('x'.repeat(80)).length, 60);
  assert.equal(normPath(' Arbete // Projekt /'), 'Arbete/Projekt');
  assert.equal(normPath(undefined), '');
  assert.equal(normPath(42), '');
  assert.equal(parentOf('A/B/C'), 'A/B'); assert.equal(parentOf('A'), '');
  assert.equal(nameOf('A/B/C'), 'C'); assert.equal(nameOf('A'), 'A');
  assert.equal(depthOf('A/B/C'), 2); assert.equal(depthOf('A'), 0); assert.equal(depthOf(''), 0);
});

test('inside: a folder holds its own folders, but not one that only starts with the same letters', () => {
  assert.ok(inside('A/B', 'A'));
  assert.ok(inside('A', 'A'));
  assert.ok(!inside('AB', 'A'));
  assert.ok(inside('anything', ''));
  assert.ok(!inside('', 'A'));
});

test('renaming and moving a folder carries its notes and its own folders along', () => {
  assert.equal(renamePath('A/B/C', 'A/B', 'A/X'), 'A/X/C');
  assert.equal(renamePath('A/B', 'A/B', 'Top'), 'Top');
  assert.equal(renamePath('AB/C', 'A', 'Z'), 'AB/C', 'only paths inside');
  assert.equal(renamePath('A/B/C', 'A/B', 'A'), 'A/C', 'removing a folder lifts what was in it into its parent');
  assert.equal(renamePath('A/B', 'A/B', ''), '', 'and a note right in it goes to the top level');
  assert.equal(movedPath('A/B', ''), 'B');
  assert.equal(movedPath('A/B', 'C'), 'C/B');
  assert.equal(movedPath('A', 'A/B'), null, 'not into its own folder');
  assert.equal(movedPath('A', 'A'), null);
  assert.equal(movedPath('A/B', 'A'), null, 'already there');
});

test('the folder list has every parent, in tree order, in Swedish alphabetical order', () => {
  const sv = new Intl.Collator('sv', { sensitivity: 'base', numeric: true }).compare;
  assert.deepEqual(folderList(['Öst/x', 'Arbete/Projekt 10', 'Arbete/Projekt 2', '', 'Zeta', 'Ärenden'], sv),
    ['Arbete', 'Arbete/Projekt 2', 'Arbete/Projekt 10', 'Zeta', 'Ärenden', 'Öst', 'Öst/x']);
  assert.deepEqual(folderList(['b', 'B']), ['B', 'b'], 'both kept, in a fixed order');
});

test('counts include the notes of folders inside; names are compared without case', () => {
  assert.deepEqual(folderCounts(['A/B', 'A', '', undefined, 'C']), { '': 5, A: 2, 'A/B': 1, C: 1 });
  assert.ok(nameTaken(['Arbete', 'Arbete/Projekt'], 'Arbete', 'projekt'));
  assert.ok(!nameTaken(['Arbete', 'Arbete/Projekt'], '', 'Projekt'));
  assert.ok(nameTaken(['Arbete'], '', ' arbete '));
});
