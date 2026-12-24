// What can be changed, on the settings page and in the panel under the bar.
import { App, MarkdownView, Modal, PluginSettingTab, SettingGroup, setIcon } from "obsidian";
import { BUTTONS } from "./buttons";
import type LitbarPlugin from "./main";

export const BAR_CLASS = "litbar";

export interface Settings {
  recentLanguages: string[];
  pillTabs: boolean;
  shadedHeader: boolean;
  align: "center" | "left";
  history: boolean;
  textButtons: string[]; // labels of the buttons that show their name
}

export const DEFAULT_SETTINGS: Settings = {
  recentLanguages: [],
  pillTabs: false,
  shadedHeader: false,
  align: "center",
  history: false,
  textButtons: [],
};

// Optional changes to Obsidian's own look. Each is a switch in the settings that
// puts a class on the body, which Obsidian also copies to pop-out windows.
export const LOOKS = [
  { key: "pillTabs", cls: "litbar-pill-tabs", name: "Pill tabs", desc: "Show Obsidian's tabs as separate rounded boxes." },
  { key: "shadedHeader", cls: "litbar-shaded-header", name: "Shaded note header", desc: "Make the header above the note slightly darker." },
] as const;

export class LitbarSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: LitbarPlugin) {
    super(app, plugin);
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
function addToolbarSettings(group: SettingGroup, plugin: LitbarPlugin) {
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
          settings.align = align as Settings["align"];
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
    for (const { icon, label } of BUTTONS.filter((item) => item !== null)) {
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
        void saveBar();
      });
    }
  });
}

// The same settings right under the bar, to see each change as it's made.
export class ToolbarPanel extends Modal {
  constructor(app: App, private plugin: LitbarPlugin) {
    super(app);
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
