# Development

- `main.js` is the source. There is no build step.
- `dev` is for work and keeps every commit. `release` has one commit per version.
- Tests: `node --test`. They also run on every push to `dev`.

## Local installation

1. Download `main.js`, `manifest.json` and `styles.css` from the [releases page](https://github.com/norbertbakk/litbar/releases).
2. Put them in `<your vault>/.obsidian/plugins/litbar/`.
3. Restart Obsidian and turn on Litbar in **Settings → Community plugins**.

## Release process

1. Raise `version` in `manifest.json`. If `minAppVersion` changed, add it to `versions.json`.
2. Commit, tag and push:

   ```
   git tag -a 1.0.1 -m "1.0.1"
   git push --atomic origin dev 1.0.1
   ```

3. GitHub runs the tests, signs and publishes the release with a list of its commits, and opens a PR into `release`.
4. Merge the PR with **Rebase and merge**. Obsidian then offers the version.

Betas use a tag such as `beta-1`. They are published as a pre-release, without a PR. `version` must still be `x.y.z` and lower than the full release, such as `0.1.0`.
