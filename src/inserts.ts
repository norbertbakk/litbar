// What the menu entries put in the note.
import { App, Editor, EditorPosition, Notice, SuggestModal } from "obsidian";
import type LitbarPlugin from "./main";
import { scanBlocks } from "./syntax";

// Languages offered for code blocks. The ones you use move to the top, and you
// can also type any other name in the picker.
export const LANGUAGES = [
  "javascript", "typescript", "python", "bash", "powershell", "json", "yaml",
  "sql", "html", "css", "java", "csharp", "cpp", "go", "rust", "php", "docker", "text",
];

// Puts a block on its own lines, with a blank line on each side. Replaces the
// selection, or goes below the current line if nothing is selected. selectFrom
// and selectTo are positions inside the block to select afterwards.
function insertBlock(editor: Editor, block: string, selectFrom = block.length, selectTo = selectFrom) {
  if (!canInsertBlock(editor)) return;
  let { from, to } = blockRange(editor);
  const before = editor.getLine(from.line).slice(0, from.ch);
  const after = editor.getLine(to.line).slice(to.ch);
  const isBlank = (line: number) => line >= 0 && line < editor.lineCount() && !editor.getLine(line).trim();

  let prefix = "";
  if (before) prefix = "\n\n";
  else if (from.line > 0 && !isBlank(from.line - 1)) prefix = "\n";

  let suffix = "";
  if (after) suffix = "\n\n";
  else if (!isBlank(to.line + 1)) suffix = "\n";

  const start = editor.posToOffset(from) + prefix.length;
  editor.replaceRange(prefix + block + suffix, from, to);
  editor.setSelection(editor.offsetToPos(start + selectFrom), editor.offsetToPos(start + selectTo));
}

// The text insertBlock will replace. Spaces around a selection count as part of
// it, so selecting an indented line from its first letter takes the whole line.
function blockRange(editor: Editor) {
  let from = editor.getCursor("from");
  let to = editor.getCursor("to");
  const lineEnd = (line: number) => ({ line, ch: editor.getLine(line).length });

  if (!editor.somethingSelected()) {
    const isEmptyLine = !editor.getLine(from.line).trim();
    return { from: isEmptyLine ? { line: from.line, ch: 0 } : lineEnd(from.line), to: lineEnd(from.line) };
  }
  if (to.ch === 0 && to.line > from.line) to = lineEnd(to.line - 1);
  if (!editor.getLine(from.line).slice(0, from.ch).trim()) from = { line: from.line, ch: 0 };
  if (!editor.getLine(to.line).slice(to.ch).trim()) to = lineEnd(to.line);
  return { from, to };
}

// A block put inside a table, code block or properties would break them.
function canInsertBlock(editor: Editor) {
  // The extra line shows whether a code block is still open at the end.
  const blocks = scanBlocks([...editor.getValue().split("\n"), ""]);
  const splits = ({ line, ch }: EditorPosition) => {
    const atEnd = ch > 0 && ch === editor.getLine(line).length;
    return (!atEnd && blocks[line].continues) || (ch > 0 && blocks[line + 1].continues);
  };
  const { from, to } = blockRange(editor);
  if (!splits(from) && !splits(to)) return true;
  new Notice("Can't insert this inside a table, code block or properties.");
  return false;
}

function selectedBlockText(editor: Editor) {
  if (!editor.somethingSelected()) return "";
  const { from, to } = blockRange(editor);
  return editor.getRange(from, to);
}

// Uses a longer fence when the text already contains one.
function fenceFor(text: string) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  return "`".repeat(longest + 1);
}

export function insertFence(editor: Editor, language: string, text: string) {
  const fence = fenceFor(text);
  const opening = `${fence}${language}\n`;
  insertBlock(editor, `${opening}${text}\n${fence}`, opening.length + text.length);
}

export function pickCodeBlock(editor: Editor, plugin: LitbarPlugin) {
  if (!canInsertBlock(editor)) return;
  const languages = [...new Set([...plugin.settings.recentLanguages, ...LANGUAGES])];
  new LanguageModal(plugin.app, languages, (language) => {
    editor.focus();
    insertFence(editor, language, selectedBlockText(editor));
    void plugin.rememberLanguage(language);
  }).open();
}

// Selected lines become the "before" and are copied as the "after" to edit.
export function insertDiff(editor: Editor) {
  const text = selectedBlockText(editor);
  const mark = (sign: string, body: string) => body.split("\n").map((line) => `${sign} ${line}`).join("\n");
  const fence = fenceFor(text);
  const head = `${fence}diff\n${mark("-", text || "old line")}\n`;
  const added = mark("+", text || "new line");
  insertBlock(editor, `${head}${added}\n${fence}`, head.length + 2, head.length + added.length);
}

export function insertLog(editor: Editor) {
  const text = selectedBlockText(editor);
  const fence = fenceFor(text);
  const quoted = text.split("\n").map((line) => `> ${line}`).join("\n");
  const head = `> [!bug]- Log\n> ${fence}\n${quoted}`;
  insertBlock(editor, `${head}\n> ${fence}`, head.length);
}

// Templates go below a selection instead of replacing it.
export function insertDiagram(editor: Editor, template: string) {
  editor.setCursor(blockRange(editor).to);
  insertFence(editor, "mermaid", template);
}

export function insertDivider(editor: Editor) {
  editor.setCursor(blockRange(editor).to);
  insertBlock(editor, "---\n\n");
}

export function wrapInKbd(editor: Editor) {
  const text = editor.getSelection();
  const start = editor.posToOffset(editor.getCursor("from")) + "<kbd>".length;
  editor.replaceSelection(`<kbd>${text}</kbd>`);
  editor.setCursor(editor.offsetToPos(start + text.length + (text ? "</kbd>".length : 0)));
}

// Adds the next free number at the cursor and its note at the end of the file.
export function insertFootnote(editor: Editor) {
  const used = [...editor.getValue().matchAll(/\[\^(\d+)\]/g)].map((match) => Number(match[1]));
  const mark = `[^${Math.max(0, ...used) + 1}]`;
  editor.replaceRange(mark, editor.getCursor("to"));

  const lastLine = editor.lineCount() - 1;
  const lastText = editor.getLine(lastLine);
  const textAbove = lastText || (editor.getLine(lastLine - 1) ?? "");
  const needsBlank = textAbove.trim() && !/^\[\^[^\]]+\]:/.test(textAbove);
  const gap = (lastText ? "\n" : "") + (needsBlank ? "\n" : "");
  editor.replaceRange(`${gap}${mark}: `, { line: lastLine, ch: lastText.length });
  const end = editor.lineCount() - 1;
  editor.setCursor({ line: end, ch: editor.getLine(end).length });
}

export class LanguageModal extends SuggestModal<string> {
  constructor(app: App, private languages: string[], private onChoose: (language: string) => void) {
    super(app);
    this.setPlaceholder("Pick or type a language");
  }

  getSuggestions(query: string) {
    const typed = query.trim().toLowerCase().replace(/[\s`]/g, "");
    const matches = this.languages.filter((name) => name.includes(typed));
    if (!typed) return matches;
    if (!matches.includes(typed)) return [...matches, typed];
    return [typed, ...matches.filter((name) => name !== typed)]; // Enter picks the first
  }

  renderSuggestion(language: string, el: HTMLElement) {
    el.setText(language);
  }

  onChooseSuggestion(language: string) {
    this.onChoose(language);
  }
}
