// The notes editor (src/notes/), always loaded with the page: window.PingNotes.
import { createNoteEditor, parseMarkdown, serializeMarkdown } from '../notes/editor.mjs';
import * as Folders from '../notes/folders.mjs';
import * as Boards from '../notes/boards.mjs';

globalThis.PingNotes = { createNoteEditor, parseMarkdown, serializeMarkdown, Folders, Boards };
