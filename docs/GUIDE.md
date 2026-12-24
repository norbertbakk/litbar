# Guide

- [The buttons](#the-buttons)
- [Settings](#settings)
- [Changing the code](#changing-the-code)
- [Known limits](#known-limits)
- [Privacy](#privacy)

## The buttons

- **Button states:** put the cursor in bold text and Bold becomes active. Combinations work too, such as inline code inside bold text, or a code block inside a list.
- **One-click formatting:** bold, italic, strikethrough, highlight, inline code, lists, checklists, quotes, links and note links.
- **Shortcuts on hover:** hover over a button to see its name and keyboard shortcut, if it has one.
- **Heading menu:** the button shows the current level, such as H2.
- **Insert menu:** table, callout, embed, comment, footnote and divider.
- **Code menu:** code blocks with a language picker, diff blocks, collapsible logs, keyboard keys and Mermaid diagram templates.
- **Fits any pane:** when the buttons don't fit, arrows at the ends of the bar scroll to the rest.

## Settings

Right-click anywhere on the toolbar and pick **Customise** to change things while you look at them. The same command is in the command palette. The settings are also in **Settings → Litbar**.

![The Customise panel under the bar](../media/own-panel.png)

### Customise toolbar

| Setting | What it does |
|---|---|
| Alignment | Puts the buttons in the centre of the bar (the default) or on the left. |
| Undo and redo buttons | Adds both at the far left of the bar, whatever the alignment. Off by default. |
| Full-width buttons | The buttons you pick show their name next to the icon, instead of a square with only the icon. |

### Customise tabs and header

These change how Obsidian itself looks, not the bar, and are off by default.

| Setting | What it does |
|---|---|
| Pill tabs | Shows your open tabs as separate rounded boxes instead of tabs joined to the note. |
| Shaded note header | Makes the row above the note, with its name, slightly darker. |

See the [showcase](SHOWCASE.md) for examples of each.

## Changing the code

For anything the settings don't cover, edit these files, then turn the plugin off and on:

| To change | Edit |
|---|---|
| Buttons and their order | `BUTTONS` in `main.js` |
| Menu entries | `HEADING_MENU`, `INSERT_MENU` and `CODE_MENU` in `main.js` |
| Languages in the picker | `LANGUAGES` in `main.js` |
| Button and bar size | `--litbar-button` and `--litbar-height` in `styles.css` |

Updating the plugin replaces these files, so keep a copy of your changes. `main.js` is built from TypeScript: for bigger changes, see [DEVELOPMENT.md](DEVELOPMENT.md).

## Known limits

- Formatting that starts on one line and ends on another isn't shown as active.
- Litbar reads the Markdown itself, so unusual syntax can occasionally differ from what Obsidian shows.
- Most buttons run Obsidian's built-in commands, and look up their shortcuts, through undocumented functions, so a future Obsidian update could affect them.
- The optional tab and header looks restyle Obsidian itself, so an Obsidian update or a custom theme could affect them.

## Privacy

Litbar makes no network requests and collects no data. It saves only your settings and the code languages you used most recently, in its own plugin folder.
