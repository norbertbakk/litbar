# Litbar

![Litbar in dark mode on macOS, with undo and redo, three buttons that show their name, and Bold and Bullet list active](media/cover.png)

A lightweight, modern and responsive formatting toolbar for [Obsidian](https://obsidian.md) that follows the Markdown at your cursor. Make it your own.

It sits at the top of the note while you edit and disappears in Reading view.

![Demo: buttons light up as the cursor moves, Highlight is applied with a click, a timeline is added from the Code menu, and the toolbar is customized with a right-click](media/demo.gif)

Also as a [sharper video](media/demo.mp4), about 45 seconds long.

## Table of contents

- [Features](#features)
- [Make it your own](#make-it-your-own)
- [Installation](#installation)
- [Customizing](#customizing)
- [Known limits](#known-limits)
- [Reporting issues](#reporting-issues)
- [Privacy](#privacy)
- [Development](#development)
- [License](#license)

## Features

- **Responsive buttons:** put the cursor in bold text and Bold becomes active. Combinations work too, such as inline code inside bold text, or a code block inside a list.
- **One-click formatting:** bold, italic, strikethrough, highlight, inline code, lists, checklists, quotes, links and note links.
- **Shortcuts on hover:** hover over a button to see its name and keyboard shortcut, if it has one.
- **Heading menu:** the button shows the current level, such as H2.
- **Insert menu:** table, callout, embed, comment, footnote and divider.
- **Code menu:** code blocks with a language picker, diff blocks, collapsible logs, keyboard keys and Mermaid diagram templates.
- **Fits any pane:** when the buttons don't fit, arrows at the ends of the bar scroll to the rest.
- **Yours to arrange:** pick which buttons show their name, center them or keep them left, and add undo and redo.
- **Lightweight:** one small script with no dependencies to download and no network requests.
- **Follows your theme:** colours come from your theme, in light and dark mode.

Litbar is for Obsidian's desktop app on Windows, macOS and Linux. It isn't for mobile, because Obsidian's mobile app already has a formatting toolbar.

## Make it your own

Right-click anywhere on the toolbar and pick **Customize toolbar** to change it while you look at it. The same command is in the command palette. All settings are in **Settings → Litbar**.

![The Customize toolbar panel under the bar](media/own-panel.png)

**Toolbar**

| Setting | What it does |
|---|---|
| Alignment | Puts the buttons in the center of the bar (the default) or on the left. |
| Undo and redo buttons | Adds both at the far left of the bar, whatever the alignment. Off by default. |
| Full-width buttons | The buttons you pick show their name next to the icon, instead of a square with only the icon. |

**Tabs and header**

These change how Obsidian itself looks, not the bar, and are off by default.

| Setting | What it does |
|---|---|
| Pill tabs | Shows your open tabs as separate rounded boxes instead of tabs joined to the note. |
| Shaded note header | Makes the row above the note, with its name, slightly darker. |

See the [showcase](docs/SHOWCASE.md) for examples of each.

## Installation

Install Litbar from its [official Obsidian page](https://community.obsidian.md/plugins/litbar), or from inside Obsidian:

1. Open **Settings → Community plugins** and select **Browse**.
2. Search for **Litbar** and select **Install**.
3. Select **Enable**.

## Customizing

For anything the settings don't cover, edit these files, then turn the plugin off and on:

| To change | Edit |
|---|---|
| Buttons and their order | `BUTTONS` in `main.js` |
| Menu entries | `HEADING_MENU`, `INSERT_MENU` and `CODE_MENU` in `main.js` |
| Languages in the picker | `LANGUAGES` in `main.js` |
| Button and bar size | `--litbar-button` and `--litbar-height` in `styles.css` |

Updating the plugin replaces these files, so keep a copy of your changes.

## Known limits

- Formatting that starts on one line and ends on another isn't shown as active.
- Litbar reads the Markdown itself, so unusual syntax can occasionally differ from what Obsidian shows.
- Most buttons run Obsidian's built-in commands, and look up their shortcuts, through undocumented functions, so a future Obsidian update could affect them.
- The optional tab and header looks restyle Obsidian itself, so an Obsidian update or a custom theme could affect them.

## Reporting issues

Found a bug or have an idea? Check the [existing issues](https://github.com/norbertbakk/litbar/issues) first, then [open a new one](https://github.com/norbertbakk/litbar/issues/new).

For a bug, include:

- What you did, what you expected and what happened.
- A short piece of Markdown that shows the problem. **Issues are public, so leave out private notes.**
- Your Litbar version, and the output of **Show debug info** from the command palette.
- Whether it still happens with the default theme and other plugins turned off.

## Privacy

Litbar makes no network requests and collects no data. It saves only your settings and the code languages you used most recently, in its own plugin folder.

## Development

See [DEVELOPMENT.md](docs/DEVELOPMENT.md).

## License

[MIT](LICENSE) © 2026 [Norbert Bakk](https://github.com/norbertbakk)
