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
