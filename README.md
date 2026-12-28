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

In OrgNote: Settings → Extensions → Install from Git, and use this
repository's URL:

```
https://github.com/harshvardhan0maurya/orgnote-dailies
```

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
