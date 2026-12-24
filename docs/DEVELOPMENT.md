# Development

- `main.js` is the source. There is no build step.
- `dev` is for work. `release` holds the published version.
- Tests: `node --test`. They also run on every push to `dev`.

## Local installation

1. Put `main.js`, `manifest.json` and `styles.css` in `<your vault>/.obsidian/plugins/litbar/`.
2. Restart Obsidian and turn on Litbar in **Settings → Community plugins**.

## Release process

1. Raise `version` in `manifest.json`. If `minAppVersion` changed, add it to `versions.json`.
2. Commit, tag and push:

   ```
   git tag -a 1.0.1 -m "1.0.1"
   git push --atomic origin dev 1.0.1
   ```

3. GitHub runs the tests, publishes the release and updates `release`.

Betas use a tag such as `beta-1`. They are published as a pre-release and don't change `release`. `version` must still be `x.y.z` and lower than the full release, such as `0.1.0`.
