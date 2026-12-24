import obsidianmd from "eslint-plugin-obsidianmd";
import { defineConfig } from "eslint/config";

// Obsidian's own rules, the same ones its review uses.
export default defineConfig([
  ...obsidianmd.configs.recommended,
  { files: ["src/**/*.ts"], languageOptions: { parserOptions: { project: "./tsconfig.json" } } },
]);
