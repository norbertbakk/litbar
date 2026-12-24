"use strict";

// Run with: pnpm test
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const esbuild = require("esbuild");

const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");

// "obsidian" only exists inside the app, so bundle the source with everything it
// exports and load that with stand-ins.
const notices = [];
const stubs = {
  obsidian: {
    Plugin: class {},
    PluginSettingTab: class {},
    Modal: class {},
    Platform: { isMacOS: true },
    SuggestModal: class { setPlaceholder() {} },
    Notice: class { constructor(message) { notices.push(message); } },
  },
  "@codemirror/view": {},
};
const bundle = esbuild.buildSync({
  stdin: {
    contents: ["main", "buttons", "inserts", "settings", "syntax"].map((name) => `export * from "./src/${name}";`).join("\n")
      + 'export { default as LitbarPlugin } from "./src/main";',
    resolveDir: __dirname,
  },
  bundle: true,
  format: "cjs",
  external: Object.keys(stubs),
  write: false,
}).outputFiles[0].text;
const main = {};
new Function("require", "module", bundle)((name) => stubs[name], main);
const litbar = main.exports;

// In the texts below, ‸ is the cursor, and a pair of them is a selection.
function parse(marked) {
  const [before, selected, after] = marked.split("‸");
  const from = before.length;
  if (after === undefined) return { text: before + selected, from, to: from };
  return { text: before + selected + after, from, to: from + selected.length };
}

// The parts of Obsidian's Editor that the insert actions use.
class FakeEditor {
  constructor(marked) {
    Object.assign(this, parse(marked));
  }
  toString() {
    const { text, from, to } = this;
    const selected = from === to ? "" : `${text.slice(from, to)}‸`;
    return `${text.slice(0, from)}‸${selected}${text.slice(to)}`;
  }
  getValue() { return this.text; }
  getLine(line) { return this.text.split("\n")[line]; }
  lineCount() { return this.text.split("\n").length; }
  posToOffset({ line, ch }) {
    return this.text.split("\n").slice(0, line).reduce((sum, text) => sum + text.length + 1, ch);
  }
  offsetToPos(offset) {
    const lines = this.text.slice(0, offset).split("\n");
    return { line: lines.length - 1, ch: lines.at(-1).length };
  }
  getCursor(side) { return this.offsetToPos(side === "from" ? this.from : this.to); }
  setCursor(pos) { this.setSelection(pos, pos); }
  setSelection(from, to) {
    this.from = this.posToOffset(from);
    this.to = this.posToOffset(to);
  }
  somethingSelected() { return this.from !== this.to; }
  getSelection() { return this.text.slice(this.from, this.to); }
  getRange(from, to) { return this.text.slice(this.posToOffset(from), this.posToOffset(to)); }
  replaceRange(text, from, to = from) {
    this.text = this.text.slice(0, this.posToOffset(from)) + text + this.text.slice(this.posToOffset(to));
  }
  replaceSelection(text) { this.replaceRange(text, this.getCursor("from"), this.getCursor("to")); }
}

const SYNTAX = [
  // Inline formats
  ["**bo‸ld**", "bold"],
  ["*ita‸lic*", "italic"],
  ["***bo‸th***", "bold", "italic"],
  ["~~go‸ne~~", "strikethrough"],
  ["==li‸t==", "highlight"],
  ["**a `co‸de` b**", "bold", "inline-code"],
  ["`**co‸de**`", "inline-code"],
  ["**bold** pla‸in"],
  ["snake_ca‸se_name"],
  ["\\*esca‸ped\\*"],
  ["**‸**", "bold"],
  ["[te‸xt](https://example.com)", "link"],
  ["[[No‸te]]", "note-link"],
  ["![[im‸age.png]]", "embed"],
  ["text[^‸1]", "footnote"],
  ["%%hid‸den%%", "comment"],
  ["<kbd>Ct‸rl</kbd>", "kbd"],

  // Blocks
  ["## Ti‸tle", "heading", "heading-2"],
  ["- it‸em", "bullet"],
  ["1. it‸em", "numbered"],
  ["- [ ] ta‸sk", "checklist"],
  ["> quo‸te", "quote"],
  ["> [!info] Title\n> te‸xt", "quote", "callout"],
  ["> [!bug]- Log\n> te‸xt", "quote", "callout", "log"],
  ["| a | b |\n| - | - |\n| c‸ | d |", "table"],
  ["text\n\n--‸-", "divider"],

  // A table cell, which the bar reads with a | in front
  ["|# ‸5"],
  ["|1. Fi‸rst"],
  ["|**bo‸ld**", "bold"],

  // Code, where Markdown is just text
  ["```\n**co‸de**\n```", "code-block"],
  ["```\ncode\n```\n**bo‸ld**", "bold"],
  ["- item\n  ```js\n  co‸de\n  ```", "bullet", "code-block"],
  ["```diff\n- o‸ld\n```", "diff"],
  ["```mermaid\nflowchart TD\n  A‸\n```", "flowchart"],
  ["```mermaid\nsequenceDiagram\n  A‸\n```", "sequence"],
  ["```mermaid\ntimeline\n  A‸\n```", "timeline"],
  ["---\ntitle: **te‸xt**\n---"],

  // A selection counts only if the format covers all of it
  ["‸**bold**‸", "bold"],
  ["**‸bold‸**", "bold"],
  ["‸**bold** plain‸"],
  ["‸**one**\n\n**two**‸", "bold"],
  ["‸- one\n- two‸", "bullet"],
  ["‸- one\n\ntwo‸"],
];

for (const [marked, ...expected] of SYNTAX) {
  test(`lights up [${expected.join(", ")}] in ${JSON.stringify(marked)}`, () => {
    const { text, from, to } = parse(marked);
    assert.deepEqual([...litbar.activeSyntax(text, from, to)].sort(), expected.sort());
  });
}

const insertCode = (editor) => litbar.insertFence(editor, "js", editor.getSelection());

const INSERTS = [
  ["code block goes below the current line", insertCode, "te‸xt", "text\n\n```js\n‸\n```\n"],
  ["code block gets blank lines around it", insertCode, "a\n‸\nb", "a\n\n```js\n‸\n```\n\nb"],
  ["code block splits a line and keeps the selection", insertCode, "a ‸b‸ c", "a \n\n```js\nb‸\n```\n\n c"],
  ["code block uses a longer fence around a fence", insertCode, "‸```\nx\n```‸", "````js\n```\nx\n```‸\n````\n"],
  ["diff keeps the selection as before and after", litbar.insertDiff, "‸one\ntwo‸", "```diff\n- one\n- two\n+ ‸one\n+ two‸\n```\n"],
  ["log quotes every selected line", litbar.insertLog, "‸one\ntwo‸", "> [!bug]- Log\n> ```\n> one\n> two‸\n> ```\n"],
  ["diagram goes below a selection", (editor) => litbar.insertDiagram(editor, litbar.FLOWCHART), "‸keep‸", `keep\n\n\`\`\`mermaid\n${litbar.FLOWCHART}‸\n\`\`\`\n`],
  ["divider goes below a selection", litbar.insertDivider, "‸keep‸", "keep\n\n---\n\n‸\n"],
  ["key wraps the selection", litbar.wrapInKbd, "a ‸Ctrl‸ b", "a <kbd>Ctrl</kbd>‸ b"],
  ["key without a selection puts the cursor inside", litbar.wrapInKbd, "‸", "<kbd>‸</kbd>"],
  ["footnote uses the next free number", litbar.insertFootnote, "a[^2]‸ b", "a[^2][^3] b\n\n[^3]: ‸"],
  ["code block goes below a table from its last row", insertCode, "| a |\n|---|\n| b‸ |", "| a |\n|---|\n| b |\n\n```js\n‸\n```\n"],
  ["code block goes below another from its last line", insertCode, "```\na\n```‸", "```\na\n```\n\n```js\n‸\n```\n"],
  ["divider goes below properties", litbar.insertDivider, "---\na: b\n---‸\ntext", "---\na: b\n---\n\n---\n\n‸\n\ntext"],
  ["footnote gets a blank line above it", litbar.insertFootnote, "a‸\n", "a[^1]\n\n[^1]: ‸"],
  ["footnote starts an empty note", litbar.insertFootnote, "‸", "[^1]\n\n[^1]: ‸"],
  ["footnote joins notes that end with a new line", litbar.insertFootnote, "a‸\n\n[^1]: note\n", "a[^2]\n\n[^1]: note\n[^2]: ‸"],
  ["footnote joins the notes at the end", litbar.insertFootnote, "a‸\n\n[^1]: note", "a[^2]\n\n[^1]: note\n[^2]: ‸"],
];

for (const [name, insert, before, after] of INSERTS) {
  test(name, () => {
    const editor = new FakeEditor(before);
    insert(editor);
    assert.equal(String(editor), after);
  });
}

const REFUSED = {
  "the header of a table": "| a‸ |\n|---|\n| b |",
  "a table row": "| a |\n|---|\n| b‸ |\n| c |",
  "a selection in a table row": "| a |\n|---|\n| ‸b‸ |\n| c |",
  "the first line of a code block": "```js‸\na\n```",
  "a code block": "```js\na‸\nb\n```",
  "an empty line in a code block": "```js\n‸\n```",
  "a code block that isn't closed": "```js\na‸",
  "a selection that ends in a code block": "te‸xt\n```js\na‸\n```",
  "properties": "---\na: b‸\nc: d\n---\ntext",
};

for (const [place, before] of Object.entries(REFUSED)) {
  test(`no block is inserted inside ${place}`, () => {
    for (const insert of [insertCode, litbar.insertDiff, litbar.insertLog, litbar.insertDivider, litbar.pickCodeBlock]) {
      const editor = new FakeEditor(before);
      notices.length = 0;
      insert(editor);
      assert.equal(editor.text, parse(before).text);
      assert.equal(notices.length, 1);
    }
  });
}

test("a button says so when Obsidian refuses its command", () => {
  const press = (command) => {
    const ran = [];
    const plugin = Object.assign(new litbar.LitbarPlugin(), {
      app: {
        workspace: { getActiveViewOfType: () => view },
        commands: {
          findCommand: () => command,
          executeCommandById: (id) => command !== undefined && ran.push(id) > 0,
        },
      },
    });
    notices.length = 0;
    plugin.run(view, { label: "Quote", command: "quote" });
    return [ran.length, ...notices];
  };
  const view = { editor: { hasFocus: () => true } };
  assert.deepEqual(press({ checkCallback: () => true }), [1]);
  assert.deepEqual(press({}), [1]);
  assert.deepEqual(press({ checkCallback: () => undefined }), [0, "Quote isn't available here."]);
  assert.deepEqual(press(undefined), [0, "Quote isn't available here."]);
});

test("a tooltip shows the shortcut only if there is one", () => {
  const plugin = Object.assign(new litbar.LitbarPlugin(), {
    app: { hotkeyManager: { printHotkeyForCommand: (id) => (id === "bold" ? "⌘ B" : "") } },
  });
  assert.equal(plugin.tooltip({ label: "Bold", command: "bold" }), "Bold (⌘ B)");
  assert.equal(plugin.tooltip({ label: "Quote", command: "quote" }), "Quote");
  assert.equal(plugin.tooltip({ label: "Insert", menu: [] }), "Insert");
  assert.equal(plugin.tooltip({ label: "Undo", hotkey: "⌘ Z" }), "Undo (⌘ Z)");
  plugin.app = {}; // the function is undocumented, so it could disappear
  assert.equal(plugin.tooltip({ label: "Bold", command: "bold" }), "Bold");
});

test("the language picker offers an exact match first", () => {
  const picker = new litbar.LanguageModal(null, litbar.LANGUAGES);
  assert.deepEqual(picker.getSuggestions("java"), ["java", "javascript"]);
  assert.deepEqual(picker.getSuggestions("pyth"), ["python", "pyth"]);
  assert.deepEqual(picker.getSuggestions(""), litbar.LANGUAGES);
});

test("every optional look has its styling", () => {
  for (const { cls } of litbar.LOOKS) assert.ok(read("styles.css").includes(`.${cls} `), cls);
});

test("the scroll arrows show only where there are more buttons", () => {
  const sides = (scrollLeft, isRtl, scrollWidth = 500) =>
    litbar.hiddenSides({ scrollLeft, scrollWidth, clientWidth: 300 }, isRtl);
  assert.deepEqual(sides(0, false, 300), [false, false]);
  assert.deepEqual(sides(0, false), [false, true]);
  assert.deepEqual(sides(100, false), [true, true]);
  assert.deepEqual(sides(199.5, false), [true, false]);
  assert.deepEqual(sides(0, true), [true, false]);
  assert.deepEqual(sides(-200, true), [false, true]);
});

test("remembering a language keeps the other settings", async () => {
  let saved;
  const plugin = Object.assign(new litbar.LitbarPlugin(), {
    settings: { recentLanguages: ["go", "sql"], pillTabs: true },
    saveData: async (data) => { saved = data; },
  });
  await plugin.rememberLanguage("sql");
  assert.deepEqual(saved, { recentLanguages: ["sql", "go"], pillTabs: true });
});

test("release metadata is valid", () => {
  const { version, minAppVersion } = JSON.parse(read("manifest.json"));
  assert.match(version, /^\d+\.\d+\.\d+$/);
  // Obsidian needs a new entry here only when minAppVersion changes.
  assert.equal(Object.values(JSON.parse(read("versions.json"))).at(-1), minAppVersion);
});
