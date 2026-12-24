"use strict";

const { MarkdownView, Menu, Modal, Notice, Platform, Plugin, PluginSettingTab, SettingGroup, SuggestModal, setIcon } = require("obsidian");
const { EditorView } = require("@codemirror/view");

const BAR_CLASS = "litbar";

// Optional changes to Obsidian's own look. Each is a switch in the settings that
// puts a class on the body, which Obsidian also copies to pop-out windows.
const LOOKS = [
  { key: "pillTabs", cls: "litbar-pill-tabs", name: "Pill tabs", desc: "Show Obsidian's tabs as separate rounded boxes." },
  { key: "shadedHeader", cls: "litbar-shaded-header", name: "Shaded note header", desc: "Make the header above the note slightly darker." },
];

// Languages offered for code blocks. The ones you use move to the top, and you
// can also type any other name in the picker.
const LANGUAGES = [
  "javascript", "typescript", "python", "bash", "powershell", "json", "yaml",
  "sql", "html", "css", "java", "csharp", "cpp", "go", "rust", "php", "docker", "text",
];

const FLOWCHART = `flowchart TD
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
// further down. null draws a divider. syntax is what makes an entry light up.
const HEADING_MENU = [
  { label: "Heading 1", icon: "heading-1", command: "editor:set-heading-1", syntax: "heading-1" },
  { label: "Heading 2", icon: "heading-2", command: "editor:set-heading-2", syntax: "heading-2" },
  { label: "Heading 3", icon: "heading-3", command: "editor:set-heading-3", syntax: "heading-3" },
  { label: "Normal text", icon: "pilcrow", command: "editor:set-heading-0" },
];

const INSERT_MENU = [
  { label: "Table", icon: "table", command: "editor:insert-table", syntax: "table" },
  { label: "Callout", icon: "info", command: "editor:insert-callout", syntax: "callout" },
  { label: "Embed", icon: "image", command: "editor:insert-embed", syntax: "embed" },
  { label: "Comment", icon: "message-square", command: "editor:toggle-comments", syntax: "comment" },
  { label: "Footnote", icon: "superscript", action: insertFootnote, syntax: "footnote" },
  { label: "Divider", icon: "minus", action: insertDivider, syntax: "divider" },
];

const CODE_MENU = [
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
const BUTTONS = [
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
const HISTORY_BUTTONS = [
  { icon: "undo-2", label: "Undo", action: (editor) => editor.undo(), hotkey: Platform.isMacOS ? "⌘ Z" : "Ctrl + Z" },
  { icon: "redo-2", label: "Redo", action: (editor) => editor.redo(), hotkey: Platform.isMacOS ? "⌘ ⇧ Z" : "Ctrl + Y" },
];

module.exports = class LitbarPlugin extends Plugin {
  async onload() {
    this.settings = {
      recentLanguages: [],
      pillTabs: false,
      shadedHeader: false,
      align: "center",
      history: false,
      textButtons: [], // labels of the buttons that show their name
      ...(await this.loadData()),
    };
    this.applyLooks();
    this.addSettingTab(new LitbarSettingTab(this.app, this));
    this.addCommand({
      id: "customize-toolbar",
      name: "Customize toolbar",
      callback: () => new ToolbarPanel(this.app, this).open(),
    });

    this.bars = new WeakMap(); // bar element -> its buttons and the syntax now lit

    const refresh = () => this.refreshBars();
    this.app.workspace.onLayoutReady(refresh);
    for (const event of ["layout-change", "active-leaf-change", "file-open"]) {
      this.registerEvent(this.app.workspace.on(event, refresh));
    }
    this.registerEditorExtension(
      EditorView.updateListener.of((update) => {
        if (update.docChanged || update.selectionSet || update.focusChanged) {
          this.followCursor(update.view);
        }
      })
    );
  }

  onunload() {
    document.body.classList.remove(...LOOKS.map((look) => look.cls));
    this.removeBars();
  }

  removeBars() {
    for (const { view } of this.app.workspace.getLeavesOfType("markdown")) {
      view.containerEl.querySelector(`.${BAR_CLASS}`)?.remove();
    }
  }

  refreshBars() {
    for (const { view } of this.app.workspace.getLeavesOfType("markdown")) {
      if (!(view instanceof MarkdownView)) continue; // background tab, not loaded yet

      // Obsidian hides this element in Reading view, so the bar hides with it.
      const editorEl = view.contentEl.querySelector(".markdown-source-view");
      if (!editorEl) continue;
      const bar = editorEl.querySelector(`:scope > .${BAR_CLASS}`) ?? this.buildBar(view, editorEl);

      const { editor } = view;
      const from = editor.posToOffset(editor.getCursor("from"));
      const to = editor.posToOffset(editor.getCursor("to"));
      this.lightUp(bar, activeSyntax(editor.getValue(), from, to));
    }
  }

  // Runs on every cursor move or edit, at most once per screen refresh.
  followCursor(editorView) {
    const editorEl = editorView.dom.closest(".markdown-source-view");
    const bar = editorEl?.querySelector(`:scope > .${BAR_CLASS}`);
    const state = this.bars.get(bar);
    if (!state) return;

    // Table cells have their own small editor. Follow the one being typed in.
    const focused = bar.ownerDocument.activeElement?.closest(".cm-editor");
    if (focused && focused !== editorView.dom && editorEl.contains(focused)) return;

    state.editorView = editorView;
    if (state.frame) return;
    state.frame = bar.ownerDocument.defaultView.requestAnimationFrame(() => {
      state.frame = 0;
      const { dom, state: editorState } = state.editorView;
      const { from, to } = editorState.selection.main;
      const inCell = dom.parentElement?.closest("table");
      const edge = inCell ? "|" : ""; // reads as part of a row, so "# 5" isn't a heading
      const active = activeSyntax(edge + editorState.doc.toString(), from + edge.length, to + edge.length);
      if (inCell) active.add("table");
      this.lightUp(bar, active);
    });
  }

  lightUp(bar, active) {
    const state = this.bars.get(bar);
    if (!state) return;
    state.active = active;
    for (const entry of state.buttons) {
      const { button, item } = entry;
      const isActive = active.has(item.syntax) || !!item.menu?.some((option) => active.has(option?.syntax));
      button.classList.toggle("is-active", isActive);
      if (!item.menu) button.setAttribute("aria-pressed", String(isActive));

      // The heading button shows the current level: H1, H2 and so on.
      const level = item.syntax === "heading" && [...active].find((name) => /^heading-\d$/.test(name));
      const icon = level || item.icon;
      if (icon !== entry.icon) {
        setIcon(button, icon);
        entry.icon = icon;
      }
    }
  }

  buildBar(view, editorEl) {
    const bar = editorEl.createDiv({
      cls: BAR_CLASS,
      attr: { role: "toolbar" },
      prepend: true,
    });

    // Keeps the cursor and selection in the note when a button is clicked.
    bar.addEventListener("mousedown", (event) => event.preventDefault());

    bar.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      this.app.workspace.setActiveLeaf(view.leaf, { focus: true }); // the panel opens under the active bar
      new Menu()
        .addItem((menuItem) =>
          menuItem
            .setTitle("Customize toolbar")
            .setIcon("sliders-horizontal")
            .onClick(() => new ToolbarPanel(this.app, this).open())
        )
        .showAtMouseEvent(event);
    });

    bar.classList.toggle("is-left", this.settings.align === "left");
    bar.classList.toggle("has-history", this.settings.history);
    if (this.settings.history) {
      const history = bar.createDiv({ cls: `${BAR_CLASS}-history` });
      for (const item of HISTORY_BUTTONS) this.addButton(view, bar, history, item);
    }
    const main = bar.createDiv({ cls: `${BAR_CLASS}-main` });
    const row = main.createDiv({ cls: `${BAR_CLASS}-row` });

    const buttons = [];
    for (const item of BUTTONS) {
      if (!item) {
        row.createDiv({ cls: `${BAR_CLASS}-gap` });
        continue;
      }
      const button = this.addButton(view, bar, row, item);
      if (this.settings.textButtons.includes(item.label)) {
        button.classList.add(`${BAR_CLASS}-text`);
        bar.classList.add("has-text");
      }
      buttons.push({ button, item, icon: item.icon });
    }
    this.addScrollButtons(main, row);
    this.bars.set(bar, { buttons, active: new Set() });
    return bar;
  }

  addButton(view, bar, parent, item) {
    const button = parent.createEl("button", {
      cls: `clickable-icon ${BAR_CLASS}-button`,
      attr: { type: "button", "data-label": item.label },
    });
    // Obsidian shows this when you hover. Set again each time, as shortcuts can change.
    const setTooltip = () => button.setAttribute("aria-label", this.tooltip(item));
    setTooltip();
    button.addEventListener("pointerenter", setTooltip);
    setIcon(button, item.icon);
    if (item.menu) button.setAttribute("aria-haspopup", "menu");
    button.addEventListener("click", () => {
      if (item.menu) this.openMenu(view, button, item.menu, this.bars.get(bar).active);
      else this.run(view, item);
    });
    return button;
  }

  // The button's name, with its shortcut if it has one: Bold (⌘ B).
  tooltip({ label, command, hotkey }) {
    const keys = hotkey || (command && this.app.hotkeyManager?.printHotkeyForCommand?.(command));
    return keys ? `${label} (${keys})` : label;
  }

  // An arrow at each end of the row, shown while there are more buttons that way.
  addScrollButtons(main, row) {
    const arrows = ["left", "right"].map((side) => {
      const arrow = main.createDiv({ cls: `${BAR_CLASS}-scroll is-${side}` });
      const button = arrow.createEl("button", {
        cls: `clickable-icon ${BAR_CLASS}-button`,
        // Tab skips the arrows, because it scrolls to each button anyway.
        attr: { type: "button", "aria-label": "Show more buttons", tabindex: "-1" },
      });
      setIcon(button, `chevron-${side}`);
      button.addEventListener("click", () => {
        row.scrollBy({ left: (side === "left" ? -0.5 : 0.5) * row.clientWidth });
      });
      return arrow;
    });
    const update = () => {
      const more = hiddenSides(row, getComputedStyle(row).direction === "rtl");
      arrows.forEach((arrow, i) => arrow.classList.toggle("is-visible", more[i]));
    };
    row.addEventListener("scroll", update);
    // Tabbing to a button that is partly hidden doesn't scroll to it by itself.
    row.addEventListener("focusin", (event) => event.target.scrollIntoView({ block: "nearest", inline: "nearest" }));
    new ResizeObserver(update).observe(row); // also runs once right away
  }

  openMenu(view, button, entries, active) {
    const menu = new Menu();
    for (const entry of entries) {
      if (!entry) {
        menu.addSeparator();
        continue;
      }
      menu.addItem((menuItem) => {
        menuItem
          .setTitle(entry.label)
          .setIcon(entry.icon)
          .onClick(() => this.run(view, entry));
        if (active.has(entry.syntax)) menuItem.setChecked(true);
      });
    }
    const rect = button.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom + 4 }, button.ownerDocument);
  }

  run(view, item) {
    // In a split layout, make sure the change lands in the pane that was clicked.
    const { workspace } = this.app;
    if (workspace.getActiveViewOfType(MarkdownView) !== view) {
      workspace.setActiveLeaf(view.leaf, { focus: true });
    }
    if (!view.editor.hasFocus()) view.editor.focus();

    if (item.action) {
      item.action(view.editor, this);
      return;
    }
    // Obsidian refuses some commands in table cells, but still reports them as done.
    const { commands } = this.app;
    const command = commands.findCommand?.(item.command);
    const refused = command?.checkCallback && !command.checkCallback(true);
    if (refused || !commands.executeCommandById(item.command)) {
      new Notice(`${item.label} isn't available here.`);
    }
  }

  async rememberLanguage(language) {
    const others = this.settings.recentLanguages.filter((name) => name !== language);
    this.settings.recentLanguages = [language, ...others].slice(0, 5);
    await this.saveData(this.settings);
  }

  applyLooks() {
    for (const { key, cls } of LOOKS) document.body.classList.toggle(cls, this.settings[key]);
  }
};

// Whether a scrolling row has more to show on its [left, right].
function hiddenSides({ scrollLeft, scrollWidth, clientWidth }, isRtl) {
  const max = scrollWidth - clientWidth;
  const left = isRtl ? max + scrollLeft : scrollLeft; // right-to-left counts down from 0
  return [left > 1, left < max - 1]; // zoomed screens can stop a fraction short
}

class LitbarSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    this.containerEl.empty();
    const { settings } = this.plugin;

    const header = new SettingGroup(this.containerEl).setHeading("Tabs and header");
    for (const { key, name, desc } of LOOKS) {
      header.addSetting((setting) =>
        setting
          .setName(name)
          .setDesc(desc)
          .setClass(`${BAR_CLASS}-look`)
          .addToggle((toggle) =>
            toggle.setValue(settings[key]).onChange(async (on) => {
              settings[key] = on;
              this.plugin.applyLooks();
              await this.plugin.saveData(settings);
            })
          )
      );
    }

    addToolbarSettings(new SettingGroup(this.containerEl).setHeading("Toolbar"), this.plugin);
  }
}

// The toolbar's own settings, for both the settings page and the panel.
function addToolbarSettings(group, plugin) {
  const { settings } = plugin;
  const saveBar = async () => {
    plugin.removeBars();
    plugin.refreshBars();
    await plugin.saveData(settings);
  };
  group.addSetting((setting) =>
    setting.setName("Alignment").setClass(`${BAR_CLASS}-compact`).addDropdown((dropdown) =>
      dropdown
        .addOptions({ center: "Center", left: "Left" })
        .setValue(settings.align)
        .onChange((align) => {
          settings.align = align;
          return saveBar();
        })
    )
  );
  group.addSetting((setting) =>
    setting.setName("Undo and redo buttons").setClass(`${BAR_CLASS}-compact`).addToggle((toggle) =>
      toggle.setValue(settings.history).onChange((on) => {
        settings.history = on;
        return saveBar();
      })
    )
  );
  group.addSetting((setting) => {
    setting.setName("Full-width buttons").setClass(`${BAR_CLASS}-picker`);
    setting.controlEl.setAttrs({ role: "group", "aria-label": "Full-width buttons" });
    for (const { icon, label } of BUTTONS.filter(Boolean)) {
      const chip = setting.controlEl.createEl("button", {
        cls: `${BAR_CLASS}-chip`,
        attr: { type: "button", "aria-pressed": String(settings.textButtons.includes(label)) },
      });
      setIcon(chip, icon);
      chip.appendText(label);
      chip.addEventListener("click", () => {
        const others = settings.textButtons.filter((name) => name !== label);
        const on = others.length === settings.textButtons.length;
        settings.textButtons = on ? [...others, label] : others;
        chip.setAttribute("aria-pressed", String(on));
        return saveBar();
      });
    }
  });
}

// The same settings right under the bar, to see each change as it's made.
class ToolbarPanel extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  open() {
    super.open();
    // Obsidian focuses the first setting, which looks as if it was picked. Tab still starts there.
    this.modalEl.tabIndex = -1;
    this.modalEl.focus();
  }

  onOpen() {
    this.setTitle("Customize toolbar");
    this.containerEl.addClass(`${BAR_CLASS}-panel`);
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const bar = view?.containerEl.querySelector(`.${BAR_CLASS}`)?.getBoundingClientRect();
    if (bar?.height) { // there's no bar in Reading view, so the panel stays in the middle
      this.containerEl.addClass("is-under-bar");
      this.containerEl.style.setProperty("--litbar-bottom", `${bar.bottom}px`);
    }
    addToolbarSettings(new SettingGroup(this.contentEl), this.plugin);
  }
}

class LanguageModal extends SuggestModal {
  constructor(app, languages, onChoose) {
    super(app);
    this.languages = languages;
    this.onChoose = onChoose;
    this.setPlaceholder("Pick or type a language");
  }

  getSuggestions(query) {
    const typed = query.trim().toLowerCase().replace(/[\s`]/g, "");
    const matches = this.languages.filter((name) => name.includes(typed));
    if (!typed) return matches;
    if (!matches.includes(typed)) return [...matches, typed];
    return [typed, ...matches.filter((name) => name !== typed)]; // Enter picks the first
  }

  renderSuggestion(language, el) {
    el.setText(language);
  }

  onChooseSuggestion(language) {
    this.onChoose(language);
  }
}

// Puts a block on its own lines, with a blank line on each side. Replaces the
// selection, or goes below the current line if nothing is selected. selectFrom
// and selectTo are positions inside the block to select afterwards.
function insertBlock(editor, block, selectFrom = block.length, selectTo = selectFrom) {
  if (!canInsertBlock(editor)) return;
  let { from, to } = blockRange(editor);
  const before = editor.getLine(from.line).slice(0, from.ch);
  const after = editor.getLine(to.line).slice(to.ch);
  const isBlank = (line) => line >= 0 && line < editor.lineCount() && !editor.getLine(line).trim();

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
function blockRange(editor) {
  let from = editor.getCursor("from");
  let to = editor.getCursor("to");
  const lineEnd = (line) => ({ line, ch: editor.getLine(line).length });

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
function canInsertBlock(editor) {
  // The extra line shows whether a code block is still open at the end.
  const blocks = scanBlocks([...editor.getValue().split("\n"), ""]);
  const splits = ({ line, ch }) => {
    const atEnd = ch > 0 && ch === editor.getLine(line).length;
    return (!atEnd && blocks[line].continues) || (ch > 0 && blocks[line + 1].continues);
  };
  const { from, to } = blockRange(editor);
  if (!splits(from) && !splits(to)) return true;
  new Notice("Can't insert this inside a table, code block or properties.");
  return false;
}

function selectedBlockText(editor) {
  if (!editor.somethingSelected()) return "";
  const { from, to } = blockRange(editor);
  return editor.getRange(from, to);
}

// Uses a longer fence when the text already contains one.
function fenceFor(text) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  return "`".repeat(longest + 1);
}

function insertFence(editor, language, text) {
  const fence = fenceFor(text);
  const opening = `${fence}${language}\n`;
  insertBlock(editor, `${opening}${text}\n${fence}`, opening.length + text.length);
}

function pickCodeBlock(editor, plugin) {
  if (!canInsertBlock(editor)) return;
  const languages = [...new Set([...plugin.settings.recentLanguages, ...LANGUAGES])];
  new LanguageModal(plugin.app, languages, (language) => {
    editor.focus();
    insertFence(editor, language, selectedBlockText(editor));
    plugin.rememberLanguage(language);
  }).open();
}

// Selected lines become the "before" and are copied as the "after" to edit.
function insertDiff(editor) {
  const text = selectedBlockText(editor);
  const mark = (sign, body) => body.split("\n").map((line) => `${sign} ${line}`).join("\n");
  const fence = fenceFor(text);
  const head = `${fence}diff\n${mark("-", text || "old line")}\n`;
  const added = mark("+", text || "new line");
  insertBlock(editor, `${head}${added}\n${fence}`, head.length + 2, head.length + added.length);
}

function insertLog(editor) {
  const text = selectedBlockText(editor);
  const fence = fenceFor(text);
  const quoted = text.split("\n").map((line) => `> ${line}`).join("\n");
  const head = `> [!bug]- Log\n> ${fence}\n${quoted}`;
  insertBlock(editor, `${head}\n> ${fence}`, head.length);
}

// Templates go below a selection instead of replacing it.
function insertDiagram(editor, template) {
  editor.setCursor(blockRange(editor).to);
  insertFence(editor, "mermaid", template);
}

function insertDivider(editor) {
  editor.setCursor(blockRange(editor).to);
  insertBlock(editor, "---\n\n");
}

function wrapInKbd(editor) {
  const text = editor.getSelection();
  const start = editor.posToOffset(editor.getCursor("from")) + "<kbd>".length;
  editor.replaceSelection(`<kbd>${text}</kbd>`);
  editor.setCursor(editor.offsetToPos(start + text.length + (text ? "</kbd>".length : 0)));
}

// Adds the next free number at the cursor and its note at the end of the file.
function insertFootnote(editor) {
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

// ---------------------------------------------------------------------------
// Syntax detection: which formatting is the cursor or selection inside?
// ---------------------------------------------------------------------------

let lastScan = { text: null, lines: [], blocks: [] };

// For a selection, a format counts only if it covers all of the selected text.
function activeSyntax(text, from, to) {
  if (text !== lastScan.text) {
    const lines = text.split("\n");
    lastScan = { text, lines, blocks: scanBlocks(lines) };
  }
  const { lines, blocks } = lastScan;

  let result = null;
  let lineStart = 0;
  for (let i = 0; i < lines.length && (lineStart <= to || !result); i++) {
    const line = lines[i];
    const lineEnd = lineStart + line.length;
    const touched = from <= lineEnd && (to > lineStart || from >= lineStart);
    const skipBlank = from !== to && !line.trim();
    if (touched && !skipBlank) {
      const block = blocks[i];
      if (block.lonePair && from === to) {
        const pair = emptyPair(line.slice(0, from - lineStart), line.slice(from - lineStart));
        if (pair.length) return new Set([...block.lonePair, ...pair]);
      }
      const found = new Set(block.tags);
      if (block.inline) {
        const start = Math.max(from - lineStart, 0);
        const end = Math.min(to - lineStart, line.length);
        for (const name of inlineSyntax(line, block.start, start, end)) found.add(name);
      }
      result = result ? new Set([...result].filter((name) => found.has(name))) : found;
      if (!result.size) break;
    }
    lineStart = lineEnd + 1;
  }
  return result ?? new Set();
}

// Describes each line: its block-level syntax, where its own text starts, and
// whether inline formatting works there (it doesn't in code, maths or comments).
// continues marks lines that belong to a table, code block or properties above.
function scanBlocks(lines) {
  const blocks = [];
  let i = 0;
  if (lines[0] === "---") {
    const end = lines.findIndex((line, n) => n > 0 && /^(---|\.\.\.)\s*$/.test(line));
    for (; i <= end; i++) blocks.push({ tags: [], start: 0, inline: false, continues: i > 0 }); // properties
  }

  let fence = null; // open code block
  let hidden = null; // open "%%" comment or "$$" maths block
  let lists = []; // list items the line is nested in
  let callout = [];
  let lastDepth = 0;
  let inTable = false;
  let inIndentedCode = false;
  let afterBlank = true;

  for (; i < lines.length; i++) {
    const quote = quotePrefix(lines[i], fence ? fence.depth : Infinity);
    const body = lines[i].slice(quote.length);
    const depth = quote.split(">").length - 1;
    if (fence && depth < fence.depth) fence = null;

    if (depth !== lastDepth) {
      if (!fence) lists = [];
      afterBlank = true;
      inTable = false;
    }
    if (!depth) callout = [];
    else if (depth > lastDepth) {
      const type = body.match(/^\s*\[!([^\]]+)\](-?)/);
      if (type) callout = type[1].toLowerCase() === "bug" && type[2] ? ["callout", "log"] : ["callout"];
    }
    lastDepth = depth;
    const outer = depth ? ["quote", ...callout] : [];

    if (fence) {
      blocks.push({ tags: [...outer, ...fence.tags], start: 0, inline: false, continues: true });
      if (fence.closes.test(body)) fence = null;
      continue;
    }
    if (hidden) {
      blocks.push({ tags: hidden === "%%" ? [...outer, "comment"] : outer, start: 0, inline: false });
      if (body.includes(hidden)) hidden = null;
      continue;
    }
    if (!body.trim()) {
      blocks.push({ tags: outer, start: quote.length, inline: true });
      afterBlank = true;
      inTable = false;
      continue;
    }

    const indent = widthOf(body.match(/^\s*/)[0]);
    inIndentedCode = indent >= 4 && !lists.length && (afterBlank || inIndentedCode);
    afterBlank = false;
    if (inIndentedCode) {
      blocks.push({ tags: [...outer, "code-block"], start: 0, inline: false });
      continue;
    }
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(body)) {
      lists = [];
      blocks.push({ tags: [...outer, "divider"], start: 0, inline: false, lonePair: isLonePair(body) && outer });
      continue;
    }

    const marker = body.match(/^\s*([-*+]|\d+[.)])\s+(\[.\]\s)?/);
    if (marker) {
      lists = lists.filter((item) => item.indent < indent);
      const tags = [];
      if (/\d/.test(marker[1])) tags.push("numbered");
      else if (!marker[2]) tags.push("bullet");
      if (marker[2]) tags.push("checklist");
      lists.push({ indent, tags });
    } else {
      lists = lists.filter((item) => item.indent + 2 <= indent);
    }
    const tags = [...outer, ...(lists.at(-1)?.tags ?? [])];
    let start = quote.length + (marker?.[0].length ?? 0);
    const rest = lines[i].slice(start);

    const opening = rest.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (opening && !(opening[1][0] === "`" && opening[2].includes("`"))) {
      const [, ticks, info] = opening;
      fence = {
        depth,
        closes: new RegExp(`^\\s*${ticks[0]}{${ticks.length},}\\s*$`),
        tags: [...tags, codeKind(info, lines[i + 1])],
      };
      blocks.push({ tags: fence.tags, start: 0, inline: false, lonePair: isLonePair(rest) && tags });
      continue;
    }

    const heading = rest.match(/^\s{0,3}(#{1,6})\s+/);
    if (heading) {
      tags.push("heading", `heading-${heading[1].length}`);
      start += heading[0].length;
    }
    if (/^\s*\[\^[^\]]+\]:/.test(rest)) tags.push("footnote");

    const isDelimiterRow = body.includes("|") && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(body);
    if (isDelimiterRow && !inTable && lines[i - 1]?.includes("|")) {
      inTable = true;
      blocks[i - 1].tags.push("table");
    }
    if (inTable) tags.push("table");

    blocks.push({ tags, start, inline: true, continues: inTable });

    const visible = rest.replace(/(`+)[^`]*\1/g, "");
    hidden = ["%%", "$$"].find((mark) => visible.split(mark).length % 2 === 0) ?? null;
  }
  return blocks;
}

function quotePrefix(line, maxDepth) {
  let end = 0;
  for (let depth = 0; depth < maxDepth; depth++) {
    const next = line.slice(end).match(/^\s*>\s?/);
    if (!next) break;
    end += next[0].length;
  }
  return line.slice(0, end);
}

function widthOf(space) {
  return space.replace(/\t/g, "    ").length;
}

function codeKind(info, firstLine = "") {
  const language = info.trim().split(/[\s{]/)[0].toLowerCase();
  if (language === "diff") return "diff";
  if (language === "mermaid") {
    const type = firstLine.replace(/^[\s>]+/, "").match(/^\w+/)?.[0];
    const kinds = { flowchart: "flowchart", graph: "flowchart", sequenceDiagram: "sequence", timeline: "timeline" };
    if (Object.hasOwn(kinds, type)) return kinds[type];
  }
  return "code-block";
}

// Inline formats around start..end, given as positions in the line.
function inlineSyntax(line, textStart, start, end) {
  const spans = inlineSpans(line, textStart);
  if (start === end) {
    const names = spans.filter((span) => span.from < start && start < span.to).map((span) => span.name);
    return names.length ? names : emptyPair(line.slice(textStart, start), line.slice(start));
  }
  // Ignore list markers and spaces at the edges of the selection.
  start = Math.max(start, textStart);
  while (start < end && /\s/.test(line[start])) start++;
  while (end > start && /\s/.test(line[end - 1])) end--;
  if (start >= end) return [];
  return spans.filter((span) => span.from <= start && end <= span.to).map((span) => span.name);
}

// Pressing Bold with nothing selected gives **|**, which isn't bold text yet.
function emptyPair(before, after) {
  const mark = before.match(/(\*+|_+|~~|==|`)$/)?.[0];
  if (!mark || !after.startsWith(mark) || after[mark.length] === mark[0]) return [];
  if (mark === "~~") return ["strikethrough"];
  if (mark === "==") return ["highlight"];
  if (mark === "`") return ["inline-code"];
  return [["italic"], ["bold"], ["bold", "italic"]][mark.length - 1] ?? [];
}

// Alone on a line, those same marks look like a divider or a code block.
const isLonePair = (text) => /^\s*(\*{4}|\*{6}|_{4}|_{6}|~{4})\s*$/.test(text);

const INLINE_PATTERNS = [
  { name: "inline-code", pattern: /(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)/y },
  { name: "comment", pattern: /%%.*?(?:%%|$)/y },
  { name: null, pattern: /\$\$.*?\$\$|\$(?! )[^$]*?[^\s$]\$(?!\d)/y }, // maths
  { name: "embed", pattern: /!\[\[[^\]]*\]\]/y },
  { name: "note-link", pattern: /\[\[[^\]]*\]\]/y },
  { name: "footnote", pattern: /\[\^[^\]\s]+\]|\^\[[^\]]*\]/y },
  { name: "embed", pattern: /!\[(?:[^[\]\\]|\\.)*\]\([^()]*(?:\([^()]*\)[^()]*)*\)/y },
  { name: "link", pattern: /<https?:[^>\s]*>/y },
  { name: "link", pattern: /https?:\/\/[^\s<>\]*]*[^\s<>\]*_~=.,;:!?)]/y },
];
const TEXT_LINK = /\[((?:[^[\]\\]|\\.)*)\]\([^()]*(?:\([^()]*\)[^()]*)*\)/y;

function inlineSpans(line, textStart) {
  const spans = [];
  const marks = []; // runs of * _ ~~ == that may open or close a format
  let link = null;

  const matchAt = (pattern, at) => {
    pattern.lastIndex = at;
    return pattern.exec(line);
  };

  let i = textStart;
  scan: while (i < line.length) {
    if (link && i === link.urlStart) { // skip the (address) part
      i = link.to;
      link = null;
      continue;
    }
    if (line[i] === "\\") {
      i += 2;
      continue;
    }
    for (const { name, pattern } of INLINE_PATTERNS) {
      const match = matchAt(pattern, i);
      if (!match) continue;
      if (name) spans.push({ name, from: i, to: i + match[0].length });
      i += match[0].length;
      continue scan;
    }
    const textLink = matchAt(TEXT_LINK, i);
    if (textLink) {
      link = { urlStart: i + textLink[1].length + 1, to: i + textLink[0].length };
      spans.push({ name: "link", from: i, to: link.to });
      i++;
      continue;
    }
    if (line.startsWith("<kbd>", i)) {
      const close = line.indexOf("</kbd>", i);
      if (close > 0) spans.push({ name: "kbd", from: i, to: close + "</kbd>".length });
      i += "<kbd>".length;
      continue;
    }
    const run = matchAt(/`+|\*+|_+|~+|=+/y, i)?.[0];
    if (!run) {
      i++;
      continue;
    }
    const isPair = run === "~~" || run === "==";
    if (isPair || run[0] === "*" || run[0] === "_") {
      marks.push(describeMark(line, i, run));
    }
    i += run.length;
  }
  return [...spans, ...pairMarks(marks)];
}

// CommonMark's rules for whether a run of marks can open or close a format.
function describeMark(line, at, run) {
  const before = line[at - 1] ?? " ";
  const after = line[at + run.length] ?? " ";
  const isSpace = (char) => /\s/.test(char);
  const isPunctuation = (char) => /[\p{P}\p{S}]/u.test(char);
  const left = !isSpace(after) && (!isPunctuation(after) || isSpace(before) || isPunctuation(before));
  const right = !isSpace(before) && (!isPunctuation(before) || isSpace(after) || isPunctuation(after));
  const strict = run[0] === "_"; // snake_case isn't italic
  return {
    char: run[0],
    at,
    length: run.length,
    size: run.length,
    opens: left && (!strict || !right || isPunctuation(before)),
    closes: right && (!strict || !left || isPunctuation(after)),
  };
}

function pairMarks(marks) {
  const spans = [];
  for (let c = 0; c < marks.length; c++) {
    const closer = marks[c];
    while (closer.closes && closer.length) {
      let o = c - 1;
      while (o >= 0 && !canPair(marks[o], closer)) o--;
      if (o < 0) break;

      const opener = marks[o];
      const used = opener.length >= 2 && closer.length >= 2 ? 2 : 1;
      const name = { "~": "strikethrough", "=": "highlight" }[closer.char] ?? (used === 2 ? "bold" : "italic");
      spans.push({ name, from: opener.at + opener.length - used, to: closer.at + used });

      opener.length -= used;
      closer.length -= used;
      closer.at += used;
      for (let between = o + 1; between < c; between++) marks[between].length = 0;
    }
  }
  return spans;
}

function canPair(opener, closer) {
  if (!opener.opens || !opener.length || opener.char !== closer.char) return false;
  // CommonMark's "rule of three", which keeps mixed runs like *a**b* correct.
  const ambiguous = opener.closes || closer.opens;
  const sum = opener.size + closer.size;
  return !(ambiguous && sum % 3 === 0 && !(opener.size % 3 === 0 && closer.size % 3 === 0));
}
