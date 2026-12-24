// The buttons and menus on the bar.
import { Editor, Platform } from "obsidian";
import { insertDiagram, insertDiff, insertDivider, insertFootnote, insertLog, pickCodeBlock, wrapInKbd } from "./inserts";
import type LitbarPlugin from "./main";

// Has a menu, runs an Obsidian command, or runs an action.
export interface Item {
  label: string;
  icon: string;
  syntax?: string;
  menu?: (Item | null)[];
  command?: string;
  action?: (editor: Editor, plugin: LitbarPlugin) => void;
  hotkey?: string;
}

export const FLOWCHART = `flowchart TD
  A[Start] --> B{Works?}
  B -->|Yes| C[Done]
  B -->|No| D[Fix it]
  D --> B`;

const SEQUENCE = `sequenceDiagram
  participant Client
  participant Server
  Client->>Server: Request
  Server-->>Client: Response`;

const TIMELINE = `timeline
  title Project plan
  January : Design
  February : Build
  March : Release`;

// Menu entries run either a built-in Obsidian command or one of the functions
// in inserts.ts. null draws a divider. syntax is what makes an entry light up.
const HEADING_MENU: (Item | null)[] = [
  { label: "Heading 1", icon: "heading-1", command: "editor:set-heading-1", syntax: "heading-1" },
  { label: "Heading 2", icon: "heading-2", command: "editor:set-heading-2", syntax: "heading-2" },
  { label: "Heading 3", icon: "heading-3", command: "editor:set-heading-3", syntax: "heading-3" },
  { label: "Normal text", icon: "pilcrow", command: "editor:set-heading-0" },
];

const INSERT_MENU: (Item | null)[] = [
  { label: "Table", icon: "table", command: "editor:insert-table", syntax: "table" },
  { label: "Callout", icon: "info", command: "editor:insert-callout", syntax: "callout" },
  { label: "Embed", icon: "image", command: "editor:insert-embed", syntax: "embed" },
  { label: "Comment", icon: "message-square", command: "editor:toggle-comments", syntax: "comment" },
  { label: "Footnote", icon: "superscript", action: insertFootnote, syntax: "footnote" },
  { label: "Divider", icon: "minus", action: insertDivider, syntax: "divider" },
];

const CODE_MENU: (Item | null)[] = [
  { label: "Code block...", icon: "file-code", action: pickCodeBlock, syntax: "code-block" },
  { label: "Diff block", icon: "diff", action: insertDiff, syntax: "diff" },
  { label: "Collapsible log", icon: "bug", action: insertLog, syntax: "log" },
  { label: "Keyboard key", icon: "keyboard", action: wrapInKbd, syntax: "kbd" },
  null,
  { label: "Flowchart", icon: "workflow", action: (editor) => insertDiagram(editor, FLOWCHART), syntax: "flowchart" },
  { label: "Sequence diagram", icon: "arrow-left-right", action: (editor) => insertDiagram(editor, SEQUENCE), syntax: "sequence" },
  { label: "Timeline", icon: "clock", action: (editor) => insertDiagram(editor, TIMELINE), syntax: "timeline" },
];

// Edit this list to add, remove or reorder buttons. null adds a small gap.
// Icon names come from https://lucide.dev
export const BUTTONS: (Item | null)[] = [
  { icon: "heading", label: "Heading", menu: HEADING_MENU, syntax: "heading" },
  null,
  { icon: "bold", label: "Bold", command: "editor:toggle-bold", syntax: "bold" },
  { icon: "italic", label: "Italic", command: "editor:toggle-italics", syntax: "italic" },
  { icon: "strikethrough", label: "Strikethrough", command: "editor:toggle-strikethrough", syntax: "strikethrough" },
  { icon: "highlighter", label: "Highlight", command: "editor:toggle-highlight", syntax: "highlight" },
  { icon: "code", label: "Inline code", command: "editor:toggle-code", syntax: "inline-code" },
  null,
  { icon: "list", label: "Bullet list", command: "editor:toggle-bullet-list", syntax: "bullet" },
  { icon: "list-ordered", label: "Numbered list", command: "editor:toggle-numbered-list", syntax: "numbered" },
  { icon: "list-checks", label: "Checklist", command: "editor:toggle-checklist-status", syntax: "checklist" },
  { icon: "quote", label: "Quote", command: "editor:toggle-blockquote", syntax: "quote" },
  null,
  { icon: "link", label: "Link", command: "editor:insert-link", syntax: "link" },
  { icon: "brackets", label: "Note link", command: "editor:insert-wikilink", syntax: "note-link" },
  null,
  { icon: "plus", label: "Insert", menu: INSERT_MENU },
  { icon: "terminal", label: "Code tools", menu: CODE_MENU },
];

// Optional, and always at the far left. They don't scroll with the others.
// They aren't Obsidian commands, so their shortcuts are written out here.
export const HISTORY_BUTTONS: Item[] = [
  { icon: "undo-2", label: "Undo", action: (editor) => editor.undo(), hotkey: Platform.isMacOS ? "⌘ Z" : "Ctrl + Z" },
  { icon: "redo-2", label: "Redo", action: (editor) => editor.redo(), hotkey: Platform.isMacOS ? "⌘ ⇧ Z" : "Ctrl + Y" },
];
