# Archive Panel

Archive notes and folders out of your file explorer, and browse them in their own sidebar panel.

![Archive panel in the sidebar, with the archive folder hidden from the file explorer](assets/screenshots/1-overview.png)

## Features

- **Archive** any note or folder from its right-click menu, or with the *Archive current file* command.
- **Hidden from the file explorer.** Archived notes are still searchable, linkable and in the graph.
- **Archive panel** in the sidebar, with search and the date each item was archived.
- **Restore** puts an item back in its original folder. Every archive and restore can be undone.

| | |
|---|---|
| ![Archive from the right-click menu](assets/screenshots/2-archive.png) | ![Search the archive](assets/screenshots/3-search.png) |
| ![Restore, with undo](assets/screenshots/4-restore.png) | ![Settings](assets/screenshots/5-settings.png) |

## How it works

Archiving moves an item to `Archive/<its original path>`, so `Projects/Atlas/plan.md` becomes `Archive/Projects/Atlas/plan.md`. Nothing is overwritten: if a file with the same name is already there, the new one gets a number (`plan 1.md`). Uninstalling the plugin loses nothing, because the `Archive` folder simply shows up in the file explorer again.

To keep archived notes out of search too, add the archive folder under **Settings → Files and links → Excluded files**.

## Settings

- **Archive folder:** where archived items go (default `Archive`).
- **Hide archive folder in the file explorer:** on by default.
- **Panel location:** left or right sidebar.
- **Show archive dates:** on by default.

## Installation

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](../../releases/latest).
2. Put them in `<your vault>/.obsidian/plugins/archive-panel/`.
3. Enable **Archive Panel** under **Settings → Community plugins**.

With [BRAT](https://github.com/TfTHacker/obsidian42-brat), add `PijusRan/obsidian-archive-panel` instead.

## Development

```bash
npm install
npm run dev      # rebuild on change
npm test         # unit tests
npm run lint     # Obsidian's ESLint rules
VAULT=/path/to/vault npm run deploy   # build and copy into a vault
```

To release, bump the version in `manifest.json`, `package.json` and `versions.json`, then push a matching tag. The release workflow publishes the files.

## License

[MIT](LICENSE)
