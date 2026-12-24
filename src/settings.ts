// What can be changed, on the settings page and in the panel under the bar.
import {
  App, MarkdownView, Modal, PluginSettingTab, type SettingDefinitionItem, type SettingDefinitionRender, SettingGroup, setIcon,
} from "obsidian";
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

// These lists also put the settings in Obsidian's settings search.
export class LitbarSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: LitbarPlugin) {
    super(app, plugin);
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    return settingGroups(this.plugin);
  }
}

// For both the settings page and the panel.
function settingGroups(plugin: LitbarPlugin) {
  return [
    { type: "group" as const, heading: "Customise toolbar", items: toolbarSettings(plugin) },
    { type: "group" as const, heading: "Customise tabs and header", items: lookSettings(plugin) },
  ];
}

function lookSettings(plugin: LitbarPlugin): SettingDefinitionRender[] {
  return LOOKS.map(({ key, name, desc }) => ({
    name,
    desc,
    render: (setting) => {
      setting.setClass(`${BAR_CLASS}-look`).addToggle((toggle) =>
        toggle.setValue(plugin.settings[key]).onChange(async (on) => {
          plugin.settings[key] = on;
          plugin.applyLooks();
          await plugin.saveData(plugin.settings);
        })
      );
    },
  }));
}

function toolbarSettings(plugin: LitbarPlugin): SettingDefinitionRender[] {
  const { settings } = plugin;
  const saveBar = async () => {
    plugin.removeBars();
    plugin.refreshBars();
    await plugin.saveData(settings);
  };
  return [
    {
      name: "Alignment",
      render: (setting) => {
        setting.setClass(`${BAR_CLASS}-compact`).addDropdown((dropdown) =>
          dropdown
            .addOptions({ center: "Centre", left: "Left" })
            .setValue(settings.align)
            .onChange((align) => {
              settings.align = align as Settings["align"];
              return saveBar();
            })
        );
      },
    },
    {
      name: "Undo and redo buttons",
      render: (setting) => {
        setting.setClass(`${BAR_CLASS}-compact`).addToggle((toggle) =>
          toggle.setValue(settings.history).onChange((on) => {
            settings.history = on;
            return saveBar();
          })
        );
      },
    },
    {
      name: "Full-width buttons",
      render: ({ controlEl, settingEl }) => {
        settingEl.addClass(`${BAR_CLASS}-picker`);
        controlEl.setAttrs({ role: "group", "aria-label": "Full-width buttons" });
        for (const { icon, label } of BUTTONS.filter((item) => item !== null)) {
          const chip = controlEl.createEl("button", {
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
      },
    },
  ];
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
    this.setTitle("Customise");
    this.containerEl.addClass(`${BAR_CLASS}-panel`);
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    const bar = view?.containerEl.querySelector(`.${BAR_CLASS}`)?.getBoundingClientRect();
    if (bar?.height) { // there's no bar in Reading view, so the panel stays in the middle
      this.containerEl.addClass("is-under-bar");
      this.containerEl.style.setProperty("--litbar-bottom", `${bar.bottom}px`);
    }
    for (const { heading, items } of settingGroups(this.plugin)) {
      const group = new SettingGroup(this.contentEl).setHeading(heading);
      for (const { name, desc = "", render } of items) {
        group.addSetting((setting) => void render(setting.setName(name).setDesc(desc), group));
      }
    }
  }
}
