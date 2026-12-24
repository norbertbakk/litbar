import { EditorView } from "@codemirror/view";
import { MarkdownView, Menu, Notice, Plugin, setIcon } from "obsidian";
import { BUTTONS, HISTORY_BUTTONS, type Item } from "./buttons";
import { BAR_CLASS, DEFAULT_SETTINGS, LitbarSettingTab, LOOKS, type Settings, ToolbarPanel } from "./settings";
import { activeSyntax } from "./syntax";

interface BarState {
  buttons: { button: HTMLElement; item: Item; icon: string }[];
  active: Set<string>;
  editorView?: EditorView;
  frame?: number;
}

export default class LitbarPlugin extends Plugin {
  declare settings: Settings;
  bars = new WeakMap<Element, BarState>(); // bar element -> its buttons and the syntax now lit

  async onload() {
    this.settings = { ...DEFAULT_SETTINGS, ...((await this.loadData()) as Partial<Settings> | null) };
    this.applyLooks();
    this.addSettingTab(new LitbarSettingTab(this.app, this));
    this.addCommand({
      id: "customize-toolbar",
      name: "Customize toolbar",
      callback: () => new ToolbarPanel(this.app, this).open(),
    });

    const refresh = () => this.refreshBars();
    const { workspace } = this.app;
    workspace.onLayoutReady(refresh);
    this.registerEvent(workspace.on("layout-change", refresh));
    this.registerEvent(workspace.on("active-leaf-change", refresh));
    this.registerEvent(workspace.on("file-open", refresh));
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
      const editorEl = view.contentEl.querySelector<HTMLElement>(".markdown-source-view");
      if (!editorEl) continue;
      const bar = editorEl.querySelector(`:scope > .${BAR_CLASS}`) ?? this.buildBar(view, editorEl);

      const { editor } = view;
      const from = editor.posToOffset(editor.getCursor("from"));
      const to = editor.posToOffset(editor.getCursor("to"));
      this.lightUp(bar, activeSyntax(editor.getValue(), from, to));
    }
  }

  // Runs on every cursor move or edit, at most once per screen refresh.
  followCursor(editorView: EditorView) {
    const editorEl = editorView.dom.closest(".markdown-source-view");
    if (!editorEl) return;
    const bar = editorEl.querySelector(`:scope > .${BAR_CLASS}`);
    const state = bar && this.bars.get(bar);
    if (!state) return;

    // Table cells have their own small editor. Follow the one being typed in.
    const focused = bar.ownerDocument.activeElement?.closest(".cm-editor");
    if (focused && focused !== editorView.dom && editorEl.contains(focused)) return;

    state.editorView = editorView;
    if (state.frame) return;
    state.frame = bar.win.requestAnimationFrame(() => {
      state.frame = 0;
      const { dom, state: editorState } = state.editorView!;
      const { from, to } = editorState.selection.main;
      const inCell = dom.parentElement?.closest("table");
      const edge = inCell ? "|" : ""; // reads as part of a row, so "# 5" isn't a heading
      const active = activeSyntax(edge + editorState.doc.toString(), from + edge.length, to + edge.length);
      if (inCell) active.add("table");
      this.lightUp(bar, active);
    });
  }

  lightUp(bar: Element, active: Set<string>) {
    const state = this.bars.get(bar);
    if (!state) return;
    state.active = active;
    for (const entry of state.buttons) {
      const { button, item } = entry;
      const isActive = isLit(item, active) || !!item.menu?.some((option) => isLit(option, active));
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

  buildBar(view: MarkdownView, editorEl: HTMLElement) {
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

    const buttons: BarState["buttons"] = [];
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

  addButton(view: MarkdownView, bar: Element, parent: HTMLElement, item: Item) {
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
      if (item.menu) this.openMenu(view, button, item.menu, this.bars.get(bar)!.active);
      else this.run(view, item);
    });
    return button;
  }

  // The button's name, with its shortcut if it has one: Bold (⌘ B).
  tooltip({ label, command, hotkey }: Item) {
    const keys = hotkey || (command && this.app.hotkeyManager?.printHotkeyForCommand?.(command));
    return keys ? `${label} (${keys})` : label;
  }

  // An arrow at each end of the row, shown while there are more buttons that way.
  addScrollButtons(main: HTMLElement, row: HTMLElement) {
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
    row.addEventListener("focusin", (event) => (event.target as Element).scrollIntoView({ block: "nearest", inline: "nearest" }));
    // Also runs once right away. Waits a frame, or the browser reports a resize loop.
    new ResizeObserver(() => row.win.requestAnimationFrame(update)).observe(row);
  }

  openMenu(view: MarkdownView, button: HTMLElement, entries: (Item | null)[], active: Set<string>) {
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
        if (isLit(entry, active)) menuItem.setChecked(true);
      });
    }
    const rect = button.getBoundingClientRect();
    menu.showAtPosition({ x: rect.left, y: rect.bottom + 4 }, button.ownerDocument);
  }

  run(view: MarkdownView, item: Item) {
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
    if (!item.command) return;
    // Obsidian refuses some commands in table cells, but still reports them as done.
    const { commands } = this.app;
    const command = commands.findCommand?.(item.command);
    const refused = command?.checkCallback && !command.checkCallback(true);
    if (refused || !commands.executeCommandById(item.command)) {
      new Notice(`${item.label} isn't available here.`);
    }
  }

  async rememberLanguage(language: string) {
    const others = this.settings.recentLanguages.filter((name) => name !== language);
    this.settings.recentLanguages = [language, ...others].slice(0, 5);
    await this.saveData(this.settings);
  }

  applyLooks() {
    for (const { key, cls } of LOOKS) document.body.classList.toggle(cls, this.settings[key]);
  }
}

function isLit(item: Item | null, active: Set<string>) {
  return !!item?.syntax && active.has(item.syntax);
}

// Whether a scrolling row has more to show on its [left, right].
export function hiddenSides(
  { scrollLeft, scrollWidth, clientWidth }: Pick<Element, "scrollLeft" | "scrollWidth" | "clientWidth">,
  isRtl: boolean
) {
  const max = scrollWidth - clientWidth;
  const left = isRtl ? max + scrollLeft : scrollLeft; // right-to-left counts down from 0
  return [left > 1, left < max - 1]; // zoomed screens can stop a fraction short
}
