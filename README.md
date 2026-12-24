# Litbar

![Litbar in dark mode, with Bold and Bullet list active](media/cover.png)

A modern, responsive formatting toolbar for [Obsidian](https://obsidian.md) that follows the Markdown at your cursor.

It sits at the top of the note while you edit and disappears in Reading view.

## Table of contents

- [Features](#features)
- [Optional settings](#optional-settings)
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
- **Heading menu:** the button shows the current level, such as H2.
- **Insert menu:** table, callout, embed, comment, footnote and divider.
- **Code menu:** code blocks with a language picker, diff blocks, collapsible logs, keyboard keys and Mermaid diagram templates.
- **Follows your theme:** colours come from your theme, in light and dark mode.

Litbar is for desktop only, because Obsidian's mobile app already has a formatting toolbar.

## Optional settings

Both change how Obsidian itself looks, not the bar. They are off by default; turn them on in **Settings → Litbar**.

| Setting | What it does |
|---|---|
| Pill tabs | Shows your open tabs as separate rounded boxes instead of tabs joined to the note. |
| Shaded note header | Makes the row above the note, with its name, slightly darker. |

See the [showcase](docs/SHOWCASE.md) for examples, and for both settings on and off in dark and light mode.

## Installation

> [!NOTE]
> Litbar is being prepared for release in Obsidian's official community plugins and isn't listed there yet. Until then, use the [local installation](docs/DEVELOPMENT.md#local-installation).

Once it is listed:

1. In Obsidian, open **Settings → Community plugins** and select **Browse**.
2. Search for **Litbar** and select **Install**.
3. Select **Enable**.

## Customizing

To change the bar itself, edit these files, then turn the plugin off and on:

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
- Most buttons run Obsidian's built-in commands through an undocumented function, so a future Obsidian update could affect them.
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
