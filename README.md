# orgnote-dailies

An [OrgNote](https://github.com/Artawower/orgnote) extension that brings
[org-roam-dailies](https://www.orgroam.com/manual.html#Dailies)-style daily
notes to OrgNote: open today's, yesterday's or tomorrow's note, pick any
date, and jump between existing daily notes without creating new ones.

## Commands

| Command | What it does |
|---|---|
| Open today's note | Creates (if missing) and opens today's journal note |
| Open yesterday's note | Same, for yesterday |
| Open tomorrow's note | Same, for tomorrow |
| Open daily note for date | Prompts for a `YYYY-MM-DD` date and opens/creates that note |
| Open previous daily note | Jumps to the closest *existing* earlier daily note, relative to the currently open one (or today) |
| Open next daily note | Jumps to the closest *existing* later daily note |

"Previous"/"Next" never create files — like org-roam-dailies'
`goto-previous-note`/`goto-next-note`, they only navigate between notes that
already exist.

## Settings

- **Directory** — where daily notes are stored. Defaults to `/journal`.
  Each note is named `<YYYY-MM-DD>.org`.

## Install

The "Extensions" entry under System Settings only lets you add an
extension *registry* URL — it is not the installer. To install a single
extension directly:

1. Open the command palette (`Ctrl/Cmd+P`) and run **"open extensions
   manager"**.
2. At the bottom of that dialog, click **"Install from URL"**.
3. Paste this repository's URL:

   ```
   https://github.com/harshvardhan0maurya/orgnote-dailies
   ```

Installing from a Git URL runs entirely in the browser and needs GitHub's
git-over-HTTPS endpoint to respond with CORS headers, which it does not by
default — if the install silently fails with a "Git network error", your
OrgNote instance needs a CORS proxy configured (or use a build that isn't
browser-sandboxed, e.g. Electron). As a network-free alternative, click
**"Import extension"** in the same dialog and upload `dist/index.js` from
a local clone of this repo directly.

## Development

```bash
bun install
bun test
bun run typecheck
bun run build   # writes dist/index.js + dist/manifest.json
```

`dist/` is committed to the repository because OrgNote's git-source
installer clones the repo and reads `dist/index.js` and `dist/manifest.json`
directly — there is no build step on the OrgNote side. Run `bun run build`
and commit the result before pushing a change.
