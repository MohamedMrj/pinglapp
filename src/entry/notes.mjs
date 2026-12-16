// The notes editor (src/notes/), always loaded with the page: window.PingNotes.
import { createNoteEditor, parseMarkdown, serializeMarkdown } from '../notes/editor.mjs';

globalThis.PingNotes = { createNoteEditor, parseMarkdown, serializeMarkdown };
