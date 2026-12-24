# Development

- The source is TypeScript, in `src/`. `pnpm build` checks the types and bundles it into `main.js`, which isn't committed.
- `dev` is for work and keeps every commit. `release` has one commit per version.
- Tests: `pnpm test`. Obsidian's lint rules: `pnpm lint`. Both also run on every push to `dev`, after a build.
- The lint warns about `document.body` and pop-out windows. That's fine: Obsidian copies the body's classes to them.

## Building

You need [Node.js](https://nodejs.org) and [pnpm](https://pnpm.io).

```
pnpm install
pnpm build
```

While you work, `pnpm build --watch` rebuilds `main.js` on every change, but checks the types only once.

| File | What it has |
|---|---|
| `src/main.ts` | The plugin and the bar |
| `src/buttons.ts` | The buttons and menus |
| `src/inserts.ts` | What the menu entries put in the note, and the code languages |
| `src/syntax.ts` | Works out which formatting the cursor is in |
| `src/settings.ts` | The settings page and the **Customize toolbar** panel |
| `src/obsidian.d.ts` | Types for the undocumented Obsidian functions Litbar uses |

## Local installation

1. Run `pnpm build`, or download `main.js`, `manifest.json` and `styles.css` from the [releases page](https://github.com/norbertbakk/litbar/releases).
2. Put those three files in `<your vault>/.obsidian/plugins/litbar/`.
3. Restart Obsidian and turn on Litbar in **Settings → Community plugins**.

## Release process

1. Raise `version` in `manifest.json` (`package.json` has none on purpose). If `minAppVersion` changed, add it to `versions.json`.
2. Commit, tag and push:

   ```
   git tag -a 1.0.1 -m "1.0.1"
   git push --atomic origin dev 1.0.1
   ```

3. GitHub builds `main.js`, runs the lint and the tests, signs and publishes the release with a list of its commits, and opens a PR into `release`.
4. Merge the PR with **Rebase and merge**. Obsidian then offers the version.

Betas use a tag such as `beta-1`. They are published as a pre-release, without a PR. `version` must still be `x.y.z` and lower than the full release, such as `0.1.0`.
