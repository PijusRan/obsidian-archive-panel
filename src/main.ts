import {
	Menu,
	Notice,
	Plugin,
	TAbstractFile,
	TFile,
	TFolder,
	View,
	normalizePath,
} from "obsidian";
import {
	ArchiveEntries,
	baseName,
	dropEntries,
	isWithin,
	joinPath,
	originalPathFor,
	parentPath,
	rekeyEntries,
	relativeTo,
	topLevelOnly,
	withSuffix,
} from "./paths";
import { ArchiveSettingTab } from "./settings";
import { ArchiveView, VIEW_TYPE } from "./view";

export interface ArchivePanelSettings {
	archiveFolder: string;
	hideInExplorer: boolean;
	panelSide: "left" | "right";
	showDates: boolean;
}

/** Added to the archive folder's row in the file explorer; styles.css hides it. */
const HIDDEN_CLASS = "archive-panel-hidden";

const DEFAULT_SETTINGS: ArchivePanelSettings = {
	archiveFolder: "Archive",
	hideInExplorer: true,
	panelSide: "left",
	showDates: true,
};

interface StoredData {
	settings: ArchivePanelSettings;
	entries: ArchiveEntries;
	/** Set once the panel has been opened automatically on first install. */
	panelPlaced: boolean;
}

export default class ArchivePanelPlugin extends Plugin {
	settings: ArchivePanelSettings = { ...DEFAULT_SETTINGS };
	entries: ArchiveEntries = {};
	private panelPlaced = false;
	/** One observer per file explorer view, so the archive folder stays hidden when the explorer redraws. */
	private explorerObservers = new Map<View, MutationObserver>();

	async onload() {
		await this.loadStore();

		this.registerView(VIEW_TYPE, (leaf) => new ArchiveView(leaf, this));
		this.registerHoverLinkSource(VIEW_TYPE, { display: "Archive panel", defaultMod: true });
		this.addSettingTab(new ArchiveSettingTab(this.app, this));

		this.addRibbonIcon("archive", "Open archive", () => void this.activateView());

		this.addCommand({
			id: "open-panel",
			name: "Open archive",
			callback: () => void this.activateView(),
		});
		this.addCommand({
			id: "archive-current-file",
			name: "Archive current file",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || this.archiveBlockReason(file) !== null) return false;
				if (!checking) void this.archive([file]);
				return true;
			},
		});
		this.addCommand({
			id: "restore-current-file",
			name: "Restore current file from archive",
			checkCallback: (checking) => {
				const file = this.app.workspace.getActiveFile();
				if (!file || !this.isArchived(file)) return false;
				if (!checking) void this.restore([file]);
				return true;
			},
		});
		this.addCommand({
			id: "toggle-explorer-visibility",
			name: "Toggle archive folder in file explorer",
			callback: () => void this.setHideInExplorer(!this.settings.hideInExplorer),
		});

		this.registerEvent(
			this.app.workspace.on("file-menu", (menu, file, source) => {
				if (source === VIEW_TYPE) return; // the panel builds its own menu
				this.addMenuItems(menu, [file]);
			}),
		);
		this.registerEvent(
			this.app.workspace.on("files-menu", (menu, files, source) => {
				if (source === VIEW_TYPE) return;
				this.addMenuItems(menu, files);
			}),
		);

		// Keep metadata in step with moves, renames and deletes made anywhere (explorer, other plugins, sync).
		this.registerEvent(this.app.vault.on("rename", (file, oldPath) => void this.onRename(file, oldPath)));
		this.registerEvent(this.app.vault.on("delete", (file) => void this.onDelete(file)));

		// File explorers can appear, disappear or finish loading at any time (deferred views, popout windows).
		this.registerEvent(this.app.workspace.on("layout-change", () => this.watchExplorers()));

		this.app.workspace.onLayoutReady(() => void this.onLayoutReady());
	}

	onunload() {
		for (const observer of this.explorerObservers.values()) observer.disconnect();
		this.explorerObservers.clear();
		for (const leaf of this.app.workspace.getLeavesOfType("file-explorer")) {
			leaf.view.containerEl.querySelectorAll(`.${HIDDEN_CLASS}`).forEach((el) => el.removeClass(HIDDEN_CLASS));
		}
	}

	private async onLayoutReady() {
		this.watchExplorers();
		await this.pruneEntries();
		if (!this.panelPlaced) {
			// First run: add the panel as a tab in the sidebar without stealing focus.
			await this.app.workspace.ensureSideLeaf(VIEW_TYPE, this.settings.panelSide, { active: false, reveal: false });
			this.panelPlaced = true;
			await this.saveStore();
		}
	}

	// ---------------------------------------------------------------- storage

	private async loadStore() {
		const data = ((await this.loadData()) ?? {}) as Partial<StoredData>;
		this.settings = { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) };
		this.entries = data.entries ?? {};
		this.panelPlaced = data.panelPlaced ?? false;
	}

	async saveStore() {
		const data: StoredData = { settings: this.settings, entries: this.entries, panelPlaced: this.panelPlaced };
		await this.saveData(data);
	}

	/** Forget entries whose item no longer exists in the archive. */
	async pruneEntries() {
		const root = this.archiveRoot;
		const kept: ArchiveEntries = {};
		for (const [rel, entry] of Object.entries(this.entries)) {
			if (this.app.vault.getAbstractFileByPath(joinPath(root, rel))) kept[rel] = entry;
		}
		if (Object.keys(kept).length !== Object.keys(this.entries).length) {
			this.entries = kept;
			await this.saveStore();
		}
	}

	// ---------------------------------------------------------------- queries

	get archiveRoot(): string {
		return this.settings.archiveFolder;
	}

	getArchiveFolder(): TFolder | null {
		return this.app.vault.getFolderByPath(this.archiveRoot);
	}

	/** True for anything inside the archive folder (not the folder itself). */
	isArchived(file: TAbstractFile): boolean {
		return file.path !== this.archiveRoot && isWithin(file.path, this.archiveRoot);
	}

	/** Why `file` cannot be archived, or null if it can. */
	archiveBlockReason(file: TAbstractFile): string | null {
		if (file instanceof TFolder && file.isRoot()) return "The vault root cannot be archived.";
		if (isWithin(file.path, this.archiveRoot)) return `"${file.name}" is already in the archive.`;
		if (isWithin(this.archiveRoot, file.path)) return `"${file.name}" contains the archive folder.`;
		return null;
	}

	/** Archive-relative path of an archived item. */
	relPath(file: TAbstractFile): string | null {
		return relativeTo(file.path, this.archiveRoot);
	}

	// ---------------------------------------------------------------- menus

	private addMenuItems(menu: Menu, files: TAbstractFile[]) {
		if (files.length === 0) return;
		const label = files.length === 1 ? "" : ` ${files.length} items`;
		if (files.every((f) => this.isArchived(f))) {
			menu.addItem((item) =>
				item
					.setTitle(`Restore${label} from archive`)
					.setIcon("archive-restore")
					.setSection("action")
					.onClick(() => void this.restore(files)),
			);
		} else if (files.every((f) => this.archiveBlockReason(f) === null)) {
			menu.addItem((item) =>
				item
					.setTitle(files.length === 1 ? "Archive" : `Archive${label}`)
					.setIcon("archive")
					.setSection("action")
					.onClick(() => void this.archive(files)),
			);
		}
	}

	// ---------------------------------------------------------------- archive / restore

	async archive(files: TAbstractFile[], opts: { notify?: boolean } = {}): Promise<string[]> {
		const notify = opts.notify ?? true;
		const root = this.archiveRoot;
		const candidates = topLevelOnly(files.map((f) => f.path))
			.map((p) => this.app.vault.getAbstractFileByPath(p))
			.filter((f): f is TAbstractFile => f !== null);

		const archived: string[] = [];
		for (const file of candidates) {
			const reason = this.archiveBlockReason(file);
			if (reason) {
				new Notice(reason);
				continue;
			}
			const from = file.path; // capture before the move mutates it
			try {
				await this.ensureFolder(root);
				const finalPath = await this.moveMerge(file, joinPath(root, from));
				const rel = relativeTo(finalPath, root);
				if (rel) this.entries[rel] = { from, at: Date.now() };
				archived.push(finalPath);
			} catch (e) {
				console.error("[archive-panel] archive failed", from, e);
				new Notice(`Could not archive "${displayName(from)}": ${errorMessage(e)}`);
			}
		}
		await this.saveStore();
		this.refreshViews();

		if (notify && archived.length > 0) {
			const what = archived.length === 1 ? `"${displayName(archived[0])}"` : `${archived.length} items`;
			this.undoNotice(`Archived ${what}.`, () => this.restore(this.filesAt(archived), { notify: false }));
		}
		return archived;
	}

	async restore(files: TAbstractFile[], opts: { notify?: boolean } = {}): Promise<string[]> {
		const notify = opts.notify ?? true;
		const root = this.archiveRoot;
		const candidates = topLevelOnly(files.map((f) => f.path))
			.map((p) => this.app.vault.getAbstractFileByPath(p))
			.filter((f): f is TAbstractFile => f !== null && this.isArchived(f));

		const restored: string[] = [];
		for (const file of candidates) {
			const rel = relativeTo(file.path, root);
			if (!rel) continue;
			let target = originalPathFor(rel, this.entries);
			// A stale entry must never send an item back into the archive.
			if (isWithin(target, root)) target = rel;
			const oldParent = parentPath(file.path);
			try {
				const finalPath = await this.moveMerge(file, target);
				this.entries = dropEntries(this.entries, rel);
				restored.push(finalPath);
				await this.removeEmptyArchiveFolders(oldParent);
			} catch (e) {
				console.error("[archive-panel] restore failed", file.path, e);
				new Notice(`Could not restore "${file.name}": ${errorMessage(e)}`);
			}
		}
		await this.saveStore();
		this.refreshViews();

		if (notify && restored.length > 0) {
			const what =
				restored.length === 1
					? `"${displayName(restored[0])}" to ${parentPath(restored[0]) || "the vault root"}`
					: `${restored.length} items`;
			this.undoNotice(`Restored ${what}.`, () => this.archive(this.filesAt(restored), { notify: false }));
		}
		return restored;
	}

	/**
	 * Move `file` to `destPath`, creating parent folders. If a folder already exists there, the two
	 * are merged; if a file already exists there, a numbered name is used. Returns the final path.
	 * Uses FileManager.renameFile so links pointing at moved notes are updated (if enabled in settings).
	 */
	private async moveMerge(file: TAbstractFile, destPath: string): Promise<string> {
		const existing = this.app.vault.getAbstractFileByPath(destPath);
		if (!existing) {
			await this.ensureFolder(parentPath(destPath));
			await this.app.fileManager.renameFile(file, destPath);
			return destPath;
		}
		if (existing instanceof TFolder && file instanceof TFolder) {
			for (const child of [...file.children]) {
				await this.moveMerge(child, joinPath(destPath, child.name));
			}
			if (file.children.length === 0) await this.app.fileManager.trashFile(file);
			return destPath;
		}
		const unique = this.uniquePath(destPath, file instanceof TFolder);
		await this.ensureFolder(parentPath(unique));
		await this.app.fileManager.renameFile(file, unique);
		return unique;
	}

	private uniquePath(path: string, isFolder: boolean): string {
		for (let n = 1; ; n++) {
			const candidate = withSuffix(path, n, isFolder);
			if (!this.app.vault.getAbstractFileByPath(candidate)) return candidate;
		}
	}

	private async ensureFolder(path: string): Promise<void> {
		if (path === "" || path === "/") return;
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFolder) return;
		if (existing) throw new Error(`"${path}" exists and is not a folder`);
		await this.ensureFolder(parentPath(path));
		try {
			await this.app.vault.createFolder(path);
		} catch (e) {
			if (!this.app.vault.getFolderByPath(path)) throw e;
		}
	}

	/** After a restore, delete folders left empty inside the archive (but never the archive folder itself). */
	private async removeEmptyArchiveFolders(startPath: string) {
		let path = startPath;
		while (path !== this.archiveRoot && isWithin(path, this.archiveRoot)) {
			const folder = this.app.vault.getFolderByPath(path);
			if (!folder || folder.children.length > 0) return;
			await this.app.fileManager.trashFile(folder);
			path = parentPath(path);
		}
	}

	private filesAt(paths: string[]): TAbstractFile[] {
		return paths
			.map((p) => this.app.vault.getAbstractFileByPath(p))
			.filter((f): f is TAbstractFile => f !== null);
	}

	private undoNotice(message: string, undo: () => Promise<unknown>) {
		let notice: Notice;
		let used = false;
		const fragment = createFragment((f) => {
			f.appendText(message + " ");
			const link = f.createEl("a", { text: "Undo", href: "#" });
			link.addEventListener("click", (evt) => {
				evt.preventDefault();
				evt.stopPropagation();
				notice.hide();
				// The notice fades out, so a quick second click could otherwise undo twice.
				if (used) return;
				used = true;
				void undo();
			});
		});
		notice = new Notice(fragment, 8000);
	}

	// ---------------------------------------------------------------- vault events

	private async onRename(file: TAbstractFile, oldPath: string) {
		const root = this.archiveRoot;

		// The archive folder itself was renamed or moved: follow it.
		if (oldPath === root) {
			this.settings.archiveFolder = file.path;
			await this.saveStore();
			this.syncExplorers();
			this.refreshViews();
			return;
		}

		const oldRel = relativeTo(oldPath, root);
		if (!oldRel) return; // was not in the archive: nothing recorded for it
		const newRel = relativeTo(file.path, root);
		const next = newRel ? rekeyEntries(this.entries, oldRel, newRel) : dropEntries(this.entries, oldRel);
		if (JSON.stringify(next) !== JSON.stringify(this.entries)) {
			this.entries = next;
			await this.saveStore();
		}
	}

	private async onDelete(file: TAbstractFile) {
		const rel = relativeTo(file.path, this.archiveRoot);
		if (rel === null) return;
		const next = rel === "" ? {} : dropEntries(this.entries, rel);
		if (Object.keys(next).length !== Object.keys(this.entries).length) {
			this.entries = next;
			await this.saveStore();
		}
	}

	// ---------------------------------------------------------------- explorer hiding

	async setHideInExplorer(hide: boolean) {
		this.settings.hideInExplorer = hide;
		await this.saveStore();
		this.syncExplorers();
		this.refreshViews();
		new Notice(hide ? "Archive folder hidden in the file explorer." : "Archive folder shown in the file explorer.");
	}

	/**
	 * Mark the archive folder's row in every file explorer with HIDDEN_CLASS (styles.css hides it),
	 * and unmark anything else. Only public DOM is used: rows carry their vault path in data-path.
	 */
	syncExplorers() {
		const hide = this.settings.hideInExplorer;
		const root = this.archiveRoot;
		for (const leaf of this.app.workspace.getLeavesOfType("file-explorer")) {
			const container = leaf.view.containerEl;
			container.querySelectorAll<HTMLElement>(`.${HIDDEN_CLASS}`).forEach((el) => {
				const title = el.querySelector<HTMLElement>(":scope > .nav-folder-title");
				if (!hide || title?.dataset.path !== root) el.removeClass(HIDDEN_CLASS);
			});
			if (!hide) continue;
			container.querySelectorAll<HTMLElement>(".nav-folder-title").forEach((title) => {
				if (title.dataset.path === root) title.closest(".nav-folder")?.addClass(HIDDEN_CLASS);
			});
		}
	}

	/** Observe each file explorer so newly drawn rows (expand, rename, sort, reload) get marked too. */
	private watchExplorers() {
		const views = new Set<View>(this.app.workspace.getLeavesOfType("file-explorer").map((l) => l.view));
		for (const [view, observer] of this.explorerObservers) {
			if (!views.has(view)) {
				observer.disconnect();
				this.explorerObservers.delete(view);
			}
		}
		for (const view of views) {
			if (this.explorerObservers.has(view)) continue;
			// Mutation callbacks already arrive batched; our own class changes are not observed, so no loop.
			const observer = new MutationObserver(() => this.syncExplorers());
			observer.observe(view.containerEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-path"] });
			this.explorerObservers.set(view, observer);
		}
		this.syncExplorers();
	}

	// ---------------------------------------------------------------- panel

	async activateView() {
		const leaf = await this.app.workspace.ensureSideLeaf(VIEW_TYPE, this.settings.panelSide, {
			active: true,
			reveal: true,
		});
		await this.app.workspace.revealLeaf(leaf);
	}

	/** Move an open panel to the configured side. */
	async movePanelToConfiguredSide() {
		const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE);
		if (leaves.length === 0) return;
		for (const leaf of leaves) leaf.detach();
		await this.app.workspace.ensureSideLeaf(VIEW_TYPE, this.settings.panelSide, { active: false, reveal: true });
	}

	refreshViews() {
		for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
			if (leaf.view instanceof ArchiveView) leaf.view.requestRender();
		}
	}

	async setArchiveFolder(path: string): Promise<boolean> {
		const normalized = normalizePath(path.trim());
		if (normalized === "" || normalized === "/") {
			new Notice("The archive folder cannot be the vault root.");
			return false;
		}
		if (this.app.vault.getAbstractFileByPath(normalized) instanceof TFile) {
			new Notice(`"${normalized}" is a file, not a folder.`);
			return false;
		}
		if (normalized === this.archiveRoot) return true;
		// Don't prune here: switching back to the previous folder should keep its dates and origins.
		this.settings.archiveFolder = normalized;
		await this.saveStore();
		this.syncExplorers();
		this.refreshViews();
		return true;
	}
}

function errorMessage(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}


/** Name as Obsidian shows it: notes without their ".md" extension. */
function displayName(path: string): string {
	const name = baseName(path);
	return name.endsWith(".md") ? name.slice(0, -3) : name;
}
