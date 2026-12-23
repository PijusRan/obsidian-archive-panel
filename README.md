<p align="center">
  <img src="assets/banner.svg" alt="Archive Panel for Obsidian" width="100%">
</p>

<p align="center">
  <a href="https://obsidian.md"><img alt="Obsidian 1.7.2+" src="https://img.shields.io/badge/Obsidian-1.7.2%2B-7C3AED?logo=obsidian&logoColor=white"></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-22c55e"></a>
  <img alt="No dependencies" src="https://img.shields.io/badge/runtime%20deps-0-f59e0b">
</p>

<p align="center">
  <b>Archive notes and folders out of your file explorer and keep them one click away in their own sidebar panel.</b>
</p>

---

## Why

Finished projects, old meeting notes and last quarter's planning docs pile up in the file explorer. Deleting them loses history. Moving them into an `Archive` folder still leaves that folder in your way.

Archive Panel gives archived notes their own place:

- **Out of sight.** The archive folder is hidden from the file explorer.
- **Still part of your vault.** Archived notes stay searchable, linkable and visible in the graph.
- **One click away.** A dedicated sidebar panel lists everything you've archived, with search and one-click restore.

## Screenshots

<p align="center"><img src="assets/screenshots/1-overview.png" alt="Archive panel in the sidebar, with the archive folder hidden from the file explorer" width="100%"></p>

<table>
  <tr>
    <td><img src="assets/screenshots/2-archive.png" alt="Archive from the file explorer's right-click menu"></td>
    <td><img src="assets/screenshots/3-search.png" alt="Search the archive"></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/4-restore.png" alt="Restore an item, with undo"></td>
    <td><img src="assets/screenshots/5-settings.png" alt="Settings"></td>
  </tr>
</table>

## Features

|  |  |
|---|---|
| 🗃️ **Archive anything** | Right-click a note, a folder, or a multi-selection and choose **Archive**. Also available from the tab menu and the command palette. |
| 🙈 **Hidden from the explorer** | The archive folder disappears from Files. Toggle it back with one click if you need it. |
| 🧭 **A panel of its own** | A sidebar tab with a collapsible tree, search with highlighted matches, and archive dates. |
| ↩️ **Restore to where it came from** | Items go back to their original path. Missing parent folders are recreated, and folders left empty in the archive are cleaned up. |
| ⏪ **Undo** | Every archive and restore shows a notice with an **Undo** link. |
| 🔗 **Links keep working** | Moves go through Obsidian's file manager, so links are updated if *Automatically update internal links* is on. |
| 👀 **Hover previews** | Hover an archived note to preview it, just like in the file explorer. |
| 🧩 **Plays nicely** | Archived items mirror your vault structure in `Archive/`, so anything archived by hand or by another plugin shows up too. |

## How it works

```mermaid
flowchart LR
    A["📄 Projects/Atlas/plan.md"] -- "Archive" --> B["🗃️ Archive/Projects/Atlas/plan.md"]
    B -- "Restore" --> A
    B -. "hidden in" .-> E["File explorer"]
    B -. "listed in" .-> P["Archive panel"]
    B -. "still in" .-> S["Search · Links · Graph"]
```

- Archiving moves an item to `<archive folder>/<original path>` and records where it came from and when.
- If something already exists at the destination, folders are **merged** and clashing files get a numbered name (`plan 1.md`). Nothing is ever overwritten.
- Restoring uses the recorded origin, or the mirrored path for items the plugin didn't archive itself.
- Renaming or moving things inside the archive, or renaming the archive folder itself, is tracked automatically.
- Hiding uses a small piece of injected CSS that targets only the archive folder's row in the file explorer. Nothing about your files or Obsidian's index changes.

## Installation

### From a release (recommended)

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](../../releases/latest).
2. Put them in `<your vault>/.obsidian/plugins/archive-panel/`.
3. In Obsidian, open **Settings → Community plugins**, reload the list and enable **Archive Panel**.

### With BRAT

If you use [BRAT](https://github.com/TfTHacker/obsidian42-brat), add `PijusRan/obsidian-archive-panel` as a beta plugin and it will keep the plugin updated.

### From source

```bash
git clone https://github.com/PijusRan/obsidian-archive-panel.git
cd obsidian-archive-panel
npm install
VAULT="/path/to/your/vault" npm run deploy
```

## Usage

**Archive:** right-click a note or folder in the file explorer and choose **Archive**, or run *Archive current file*.

**Browse:** click the 🗃️ ribbon icon or the **Archive** tab in the sidebar.

| In the panel | Does |
|---|---|
| Click | Open the note, or expand/collapse a folder |
| <kbd>Cmd</kbd>/<kbd>Ctrl</kbd>-click, middle-click | Open in a new tab |
| Right-click | Open in new tab · Open to the right · **Restore** · Delete |
| Hover | Page preview |
| Search box | Filter by name. A matching folder shows everything inside it. |
| Toolbar | Collapse all · Expand all · Show/hide the archive in the file explorer |

**Restore:** right-click an item in the panel and choose **Restore from archive**, or run *Restore current file from archive* while viewing an archived note.

### Commands

| Command | |
|---|---|
| Archive Panel: **Open archive** | Reveal the panel in the sidebar |
| Archive Panel: **Archive current file** | Archive the active note |
| Archive Panel: **Restore current file from archive** | Shown only when the active note is archived |
| Archive Panel: **Toggle archive folder in file explorer** | Show or hide the archive folder in Files |

### Settings

| Setting | Default | |
|---|---|---|
| Archive folder | `Archive` | Where archived items go. Supports nested paths, with folder autocomplete. |
| Hide archive folder in the file explorer | On | Search, links and the graph are unaffected. |
| Panel location | Left sidebar | Left or right sidebar. |
| Show archive dates | On | Shows when each item was archived next to its name. |

## FAQ

<details>
<summary><b>Do archived notes still show up in search and the graph?</b></summary>

Yes, on purpose. They're regular notes in a regular folder, so search, the quick switcher, backlinks and the graph all still find them. If you also want them out of search, add the archive folder to **Settings → Files and links → Excluded files**.
</details>

<details>
<summary><b>What if I uninstall the plugin?</b></summary>

Nothing is lost. Your archived notes are ordinary files in the `Archive` folder, which simply becomes visible in the file explorer again.
</details>

<details>
<summary><b>Does it work with Simple Archiver or other archive plugins?</b></summary>

Yes. If they use the same folder and keep the original structure, everything they archive shows up in the panel and can be restored. You may want to disable their right-click entry to avoid two "Archive" menu items.
</details>

<details>
<summary><b>Does it work on mobile?</b></summary>

The plugin isn't desktop-only and uses only standard Obsidian APIs, but so far it has only been tested on desktop.
</details>

## Development

```bash
npm install
npm run dev      # rebuild main.js on change
npm test         # unit tests for the path logic (node --test)
npm run lint     # Obsidian's official ESLint rules (eslint-plugin-obsidianmd)
npm run build    # type-check and production build
npm run deploy   # build and copy into $VAULT (or the path in .vault-path)
```

```
src/
├── main.ts      plugin: commands, menus, archive/restore, explorer hiding
├── view.ts      the archive sidebar panel
├── settings.ts  settings tab and folder autocomplete
└── paths.ts     pure path helpers (unit-tested)
```

**Releasing:** bump `version` in `manifest.json` and `package.json`, add it to `versions.json`, then push a matching tag (`git tag 1.0.1 && git push --tags`). The [release workflow](.github/workflows/release.yml) builds the plugin and attaches `main.js`, `manifest.json` and `styles.css` to a GitHub release.

## License

[MIT](LICENSE) © 2026 Pijus Ranonis
