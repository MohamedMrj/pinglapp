# Notes

How the notes editor works, for whoever changes it next.

## The editor (M18)

The note is one formatted page you type in. It is ProseMirror, bundled and pinned (no CDN):

| File | What it holds |
|---|---|
| `src/notes/schema.mjs` | What a note can contain: paragraphs, headings 1–6, quotes, dividers, code blocks (language and info), bulleted, numbered and checklists, tables, pictures (with a width), line breaks; bold, italic, strikethrough, links (http/https only) and code in the text. |
| `src/notes/markdown.mjs` | Reading and writing the app's Markdown. It has no browser code, so it is unit-tested in Node (`tests/notes.markdown.test.mjs`). |
| `src/notes/editor.mjs` | `createNoteEditor(mount, opts)`: keys, typed Markdown shortcuts, the `/` menu, the menu over selected text, the table bar, find, `#tags`, web addresses, code suggestions, code colours, diagrams, pictures. |
| `src/entry/notes.mjs` | Puts `PingNotes` on the page. Bundled to `packs/notes.js` by `node build-packs.mjs`. |
| `vendor/prosemirror.LICENSE.txt` | The licences of everything bundled (all MIT). |

`index.html` creates one editor, `NE`, in `noteEditorInit()` and passes it the app's own pieces through `opts`: the
words (`t`), code colours (`Hl`), diagrams (`flowHtml`), pictures (`imgCache`), the link dialog, reminders and the
read-only rule for shared notes.

### Notes stay Markdown

Notes are stored, synced, shared, merged and exported as Markdown text, as before. Nothing in the database changed.

- **Unchanged text is written back exactly as it was.** `parseMarkdown` remembers the original lines of every
  top-level block (a `WeakMap`), and `serializeMarkdown` writes an unchanged block with those lines and the original
  blank lines around it. So opening a note, or changing one line, never rewrites other lines. Shared notes depend on
  this: they are merged line by line (`merge3`).
- A randomised test changes random blocks in random notes and checks that what is written reads back as the same
  document.
- What the editor writes that the old notes did not: a picture width `![text|320](…)`, a line break in a list item
  (the next line indented by two spaces), and `\|` for a `|` inside a table cell. `renderMarkdown` (print, export,
  copy as formatted text) reads all three.

### Saving

Typing calls `noteChanged()`. About 120 ms later `noteSync()` writes `NE.getText()` into `curNote.text`. Anything
that reads `curNote.text` must call `noteSync()` first. `save()`, `flushNote()` and the shared-notes sync already do.
Text set from outside (opening a note, a merge, restoring an old version) uses `NE.setText(text, { keep: true })`. It is
marked `external`, so it is not counted as typing.

### Keys

Ctrl+A selects the whole note. Ctrl+B / I / E (code) / Shift+X (strikethrough) / K (link); Ctrl+Shift+7 / 8 / 9
(numbered, bulleted, checklist); Ctrl+Alt+0–3 (text, heading 1–3); Tab and Shift+Tab indent in code and move between
table cells; Enter in a table goes one row down, and out of the table from the last row; Shift+Enter is a line break;
Ctrl+Enter leaves a code block. Typing `# `, `- `, `1. `, `[ ] `, `> `, ` ``` `, `---`, `**x**`, `*x*`, `~~x~~` and
`` `x` `` formats as you type.

### Not done

- Attaching files that are not pictures. This waits for the owner, because of storage cost and what may be stored.

## Folders, sorting and views (M19)

- **A folder is a path on the note**: `n.folder = "Arbete/Projekt"`. It syncs with the note (file, account) like any
  other change to it, so a note never loses its place, even when two devices disagree about the list of folders.
- **Empty folders** are kept in `S.settings.noteFolders`, which syncs with the settings (`SHARED_SETTINGS`). An older
  app version drops that key when it saves the settings. Then only empty folders are lost, never a note's folder.
  `keepFolders()` keeps the list down to folders that have no notes.
- The path rules are in `src/notes/folders.mjs` (`PingNotes.Folders`), unit-tested in `tests/notes.folders.test.mjs`:
  no `/` in a name, at most 60 characters, and names compared without case within one parent folder.
- Renaming, moving or deleting a folder rewrites the paths of the notes inside it. Deleting a folder moves what was in it
  up one level; no note is ever deleted, and Ångra puts everything back.
- A folder shows its own notes and those of the folders inside it. A search looks in all folders. New notes go into
  the open folder. Shared notes can be put in a folder too, but only on this device (the folder is not shared).
- Notes are moved by dragging them onto a folder (`application/x-ping-note`), or with the 📁 button above the note,
  which also works on phones and with the keyboard. In the folder list, the arrow keys move between folders, right and
  left open and close one, Enter opens it, F2 renames it and the context-menu key opens its menu.
- Per device (localStorage): the open folder (`ping.noteFolder`), closed folders (`ping.noteShut`), the sort
  (`ping.noteSort`: changed, created, title), the view (`ping.noteView`: list, cards, compact) and whether the folders
  are shown (`ping.noteTree`). Pinned notes always come first.

## Notes and boards (M20)

- **A link to a board** is a line of its own in the note: `[Title](ping-board:ID)`. The editor shows it as a card
  (`board_ref` in `schema.mjs`): the board's own name as it is now, how much is on it, when it changed, a small
  drawing of it, and Open (double-click works too). The title in the text is only a fallback. Brackets in it turn
  round, so the link cannot break. A link inside a sentence stays text.
- The card's drawing (`boardThumb`) is an SVG made from the board's items after `Board.validItem` has checked them
  (numbers and `#colours` only), cached per board version.
- A deleted board, or one that is not on this device, leaves the card in place with a note that says so. Print and
  export show the board's name.
- **From a note**: More → Tavla…, or `/tavla`: link a board on this device, make a new board from the note, or make
  a new empty board. The note gets the card where the cursor is.
- **From a board**: the 📝 Anteckningar button counts the notes that link to the board and opens them. It can also
  link the board in another note (the card goes at the end), make a new note about the board, or save the board's
  text as a note. A guest in someone else's board can only save the text as a note, and only when the host allows
  export.
- **Turning one into the other** (`src/notes/boards.mjs`, unit-tested in `tests/notes.boards.test.mjs`):
  - Note → board: the first heading is the board's name. Each other heading makes a column, with a sticky note for
    each paragraph, list item, table row and code block. Ticked items are green. Pictures and board links are left
    out.
  - Board → note: the board's name, a link back to the board, each frame (a shape with text that holds other things)
    as a heading with what is in it, top to bottom, as a list. Frames inside frames become smaller headings. The rest
    goes under "Övrigt", connections between named shapes under "Kopplingar", and votes are counted.
- Board ids are the same on every device of an account, so links work wherever the board has synced.
