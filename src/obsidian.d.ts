// Parts of Obsidian that work but aren't in its official types. An update could
// remove them, so whatever is optional here is checked before it's used.
import type { Command } from "obsidian";

declare module "obsidian" {
  interface App {
    commands: {
      findCommand?(id: string): Command | undefined;
      executeCommandById(id: string): boolean;
    };
    hotkeyManager?: {
      printHotkeyForCommand?(id: string): string;
    };
  }
}
