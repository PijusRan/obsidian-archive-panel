import {
	ItemView,
	Keymap,
	Menu,
	TAbstractFile,
	TFile,
	TFolder,
	ViewStateResult,
	WorkspaceLeaf,
	debounce,
	setIcon,
	setTooltip,
} from "obsidian";
import type ArchivePanelPlugin from "./main";
import { entryFor, isWithin } from "./paths";

export const VIEW_TYPE = "archive-panel-view";

interface PanelState {
	expanded?: string[];
}

export class ArchiveView extends ItemView {
	private treeEl!: HTMLElement;
	private searchEl!: HTMLInputElement;
	private toggleHideEl!: HTMLElement;
	private query = "";
	/** Archive-relative paths of expanded folders. */
	private expanded = new Set<string>();

	readonly requestRender = debounce(() => this.render(), 50, true);

	constructor(
		leaf: WorkspaceLeaf,
		private plugin: ArchivePanelPlugin,
	) {
		super(leaf);
	}

	getViewType() {
		return VIEW_TYPE;
	}

	getDisplayText() {
		return "Archive";
	}

	getIcon() {
		return "archive";
	}

	getState(): Record<string, unknown> {
		return { ...super.getState(), expanded: [...this.expanded] };
	}

	async setState(state: unknown, result: ViewStateResult) {
		const s = (state ?? {}) as PanelState;
		if (Array.isArray(s.expanded)) this.expanded = new Set(s.expanded);
		await super.setState(state, result);
		this.requestRender();
	}

	async onOpen() {
		const root = this.contentEl;
		root.empty();
		root.addClass("archive-panel-view");

		const header = root.createDiv({ cls: "nav-header" });
		const buttons = header.createDiv({ cls: "nav-buttons-container" });
		this.navButton(buttons, "chevrons-down-up", "Collapse all", () => {
			this.expanded.clear();
			this.app.workspace.requestSaveLayout();
			this.render();
		});
		this.navButton(buttons, "chevrons-up-down", "Expand all", () => {
			const folder = this.plugin.getArchiveFolder();
			if (folder) this.forEachFolder(folder, (f) => this.expanded.add(this.rel(f)));
			this.app.workspace.requestSaveLayout();
			this.render();
		});
		this.toggleHideEl = this.navButton(buttons, "eye", "", () => {
			void this.plugin.setHideInExplorer(!this.plugin.settings.hideInExplorer);
		});

		const search = root.createDiv({ cls: "search-input-container archive-panel-search" });
		this.searchEl = search.createEl("input", {
			type: "search",
			attr: { placeholder: "Search archive...", spellcheck: "false" },
		});
		this.searchEl.addEventListener("input", () => {
			this.query = this.searchEl.value.trim().toLowerCase();
			this.render();
		});
		const clear = search.createDiv({ cls: "search-input-clear-button" });
		clear.addEventListener("click", () => {
			this.searchEl.value = "";
			this.query = "";
			this.render();
			this.searchEl.focus();
		});

		this.treeEl = root.createDiv({ cls: "archive-panel-tree" });

		const onVaultChange = (file: TAbstractFile, oldPath?: string) => {
			const archive = this.plugin.archiveRoot;
			if (isWithin(file.path, archive) || (oldPath !== undefined && isWithin(oldPath, archive))) {
				this.requestRender();
			}
		};
		this.registerEvent(this.app.vault.on("create", (f) => onVaultChange(f)));
		this.registerEvent(this.app.vault.on("delete", (f) => onVaultChange(f)));
		this.registerEvent(this.app.vault.on("rename", (f, old) => onVaultChange(f, old)));
		this.registerEvent(this.app.workspace.on("file-open", () => this.updateActive()));

		this.render();
	}

	async onClose() {
		this.contentEl.empty();
	}

	// ---------------------------------------------------------------- rendering

	render() {
		if (!this.treeEl) return;
		const scrollTop = this.treeEl.scrollTop;
		this.treeEl.empty();
		this.updateToggleButton();

		const folder = this.plugin.getArchiveFolder();
		const children = folder ? this.sorted(folder.children) : [];
		if (!folder || children.length === 0) {
			this.emptyState("Nothing archived yet.", "Right-click a note or folder and choose Archive.");
			return;
		}

		const visible = children.filter((c) => this.matches(c));
		if (visible.length === 0) {
			this.emptyState(`No archived items match "${this.searchEl.value.trim()}".`);
			return;
		}
		for (const child of visible) this.renderItem(this.treeEl, child);
		this.treeEl.scrollTop = scrollTop;
		this.updateActive();
	}

	/** `showAll`: an ancestor matched the search, so show everything under it. */
	private renderItem(parentEl: HTMLElement, file: TAbstractFile, showAll = false) {
		const isFolder = file instanceof TFolder;
		const rel = this.rel(file);
		const searching = this.query !== "";
		const showAllBelow = showAll || (searching && file.name.toLowerCase().includes(this.query));
		const collapsed = isFolder && !searching && !this.expanded.has(rel);

		const itemEl = parentEl.createDiv({ cls: ["tree-item", isFolder ? "nav-folder" : "nav-file"] });
		const selfEl = itemEl.createDiv({
			cls: ["tree-item-self", "is-clickable", isFolder ? "nav-folder-title" : "nav-file-title"],
			attr: { "data-path": file.path, draggable: "false" },
		});
		if (isFolder) {
			selfEl.addClass("mod-collapsible");
			itemEl.toggleClass("is-collapsed", collapsed);
			const iconEl = selfEl.createDiv({ cls: ["tree-item-icon", "collapse-icon", "nav-folder-collapse-indicator"] });
			setIcon(iconEl, "right-triangle");
		}

		const innerEl = selfEl.createDiv({ cls: ["tree-item-inner", isFolder ? "nav-folder-title-content" : "nav-file-title-content"] });
		this.highlight(innerEl, file instanceof TFile && file.extension === "md" ? file.basename : file.name);
		if (file instanceof TFile && file.extension !== "md") {
			selfEl.createDiv({ cls: "nav-file-tag", text: file.extension });
		}

		const entry = entryFor(rel, this.plugin.entries);
		const ownEntry = this.plugin.entries[rel];
		if (ownEntry && this.plugin.settings.showDates) {
			const flairOuter = selfEl.createDiv({ cls: "tree-item-flair-outer" });
			flairOuter.createSpan({ cls: "tree-item-flair archive-panel-date", text: shortDate(ownEntry.at) });
		}
		const tooltip = entry
			? `Archived ${longDate(entry.at)}\nFrom: ${ownEntry ? ownEntry.from : entry.from}`
			: file.path;
		setTooltip(selfEl, tooltip, { placement: "right" });

		selfEl.addEventListener("click", (evt) => {
			if (file instanceof TFolder) {
				if (searching) return;
				this.toggleFolder(rel, itemEl);
			} else if (file instanceof TFile) {
				void this.app.workspace.getLeaf(Keymap.isModEvent(evt)).openFile(file);
			}
		});
		selfEl.addEventListener("auxclick", (evt) => {
			if (evt.button === 1 && file instanceof TFile) void this.app.workspace.getLeaf("tab").openFile(file);
		});
		selfEl.addEventListener("contextmenu", (evt) => {
			evt.preventDefault();
			this.openMenu(evt, file, selfEl);
		});
		if (file instanceof TFile) {
			selfEl.addEventListener("mouseover", (evt) => {
				this.app.workspace.trigger("hover-link", {
					event: evt,
					source: VIEW_TYPE,
					hoverParent: this,
					targetEl: selfEl,
					linktext: file.path,
				});
			});
		}

		if (file instanceof TFolder) {
			const childrenEl = itemEl.createDiv({ cls: "tree-item-children nav-folder-children" });
			if (!collapsed) this.renderChildren(childrenEl, file, showAllBelow);
		}
	}

	private renderChildren(childrenEl: HTMLElement, folder: TFolder, showAll = false) {
		const kids = this.sorted(folder.children).filter((c) => showAll || this.matches(c));
		for (const child of kids) this.renderItem(childrenEl, child, showAll);
		if (kids.length === 0) childrenEl.createDiv({ cls: "archive-panel-empty-folder", text: "Empty folder" });
	}

	private toggleFolder(rel: string, itemEl: HTMLElement) {
		const folder = this.app.vault.getFolderByPath(`${this.plugin.archiveRoot}/${rel}`);
		const childrenEl = itemEl.querySelector<HTMLElement>(":scope > .tree-item-children");
		if (!folder || !childrenEl) return;
		if (this.expanded.has(rel)) {
			this.expanded.delete(rel);
			itemEl.addClass("is-collapsed");
			childrenEl.empty();
		} else {
			this.expanded.add(rel);
			itemEl.removeClass("is-collapsed");
			this.renderChildren(childrenEl, folder);
			this.updateActive();
		}
		this.app.workspace.requestSaveLayout();
	}

	private emptyState(title: string, hint?: string) {
		const el = this.treeEl.createDiv({ cls: "archive-panel-empty" });
		el.createDiv({ cls: "archive-panel-empty-title", text: title });
		if (hint) el.createDiv({ cls: "archive-panel-empty-hint", text: hint });
	}

	private updateToggleButton() {
		if (!this.toggleHideEl) return;
		const hidden = this.plugin.settings.hideInExplorer;
		setIcon(this.toggleHideEl, hidden ? "eye-off" : "eye");
		this.toggleHideEl.setAttr(
			"aria-label",
			hidden ? "Archive folder is hidden in the file explorer (click to show)" : "Archive folder is shown in the file explorer (click to hide)",
		);
		this.toggleHideEl.toggleClass("is-active", !hidden);
	}

	private updateActive() {
		if (!this.treeEl) return;
		const active = this.app.workspace.getActiveFile()?.path;
		this.treeEl.querySelectorAll<HTMLElement>(".tree-item-self.nav-file-title").forEach((el) => {
			el.toggleClass("is-active", el.dataset.path === active);
		});
	}

	// ---------------------------------------------------------------- context menu

	private openMenu(evt: MouseEvent, file: TAbstractFile, rowEl: HTMLElement) {
		const menu = new Menu();
		// Outline the row while its menu is open, like the file explorer does.
		rowEl.addClass("has-focus");
		menu.onHide(() => rowEl.removeClass("has-focus"));
		if (file instanceof TFile) {
			menu.addItem((i) =>
				i.setTitle("Open in new tab").setIcon("file-plus").setSection("open")
					.onClick(() => void this.app.workspace.getLeaf("tab").openFile(file)),
			);
			menu.addItem((i) =>
				i.setTitle("Open to the right").setIcon("separator-vertical").setSection("open")
					.onClick(() => void this.app.workspace.getLeaf("split").openFile(file)),
			);
		}
		menu.addItem((i) =>
			i.setTitle("Restore from archive").setIcon("archive-restore").setSection("action")
				.onClick(() => void this.plugin.restore([file])),
		);
		menu.addItem((i) =>
			i.setTitle("Delete").setIcon("trash-2").setSection("danger").setWarning(true)
				.onClick(() => void this.app.fileManager.promptForDeletion(file)),
		);
		menu.showAtMouseEvent(evt);
	}

	// ---------------------------------------------------------------- helpers

	private navButton(parent: HTMLElement, icon: string, label: string, onClick: () => void): HTMLElement {
		const el = parent.createDiv({ cls: "clickable-icon nav-action-button", attr: { "aria-label": label } });
		setIcon(el, icon);
		el.addEventListener("click", onClick);
		return el;
	}

	private rel(file: TAbstractFile): string {
		return this.plugin.relPath(file) ?? file.path;
	}

	private sorted(items: TAbstractFile[]): TAbstractFile[] {
		const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
		return [...items].sort((a, b) => {
			const af = a instanceof TFolder ? 0 : 1;
			const bf = b instanceof TFolder ? 0 : 1;
			return af - bf || collator.compare(a.name, b.name);
		});
	}

	/** With a search query, an item is shown if it or anything under it matches. */
	private matches(file: TAbstractFile): boolean {
		if (this.query === "") return true;
		if (file.name.toLowerCase().includes(this.query)) return true;
		return file instanceof TFolder && file.children.some((c) => this.matches(c));
	}

	private highlight(el: HTMLElement, text: string) {
		const i = this.query ? text.toLowerCase().indexOf(this.query) : -1;
		if (i === -1) {
			el.setText(text);
			return;
		}
		el.appendText(text.slice(0, i));
		el.createSpan({ cls: "archive-panel-match", text: text.slice(i, i + this.query.length) });
		el.appendText(text.slice(i + this.query.length));
	}

	private forEachFolder(folder: TFolder, fn: (f: TFolder) => void) {
		for (const child of folder.children) {
			if (child instanceof TFolder) {
				fn(child);
				this.forEachFolder(child, fn);
			}
		}
	}
}

/** "Dec 21", or "Dec 2, 2025" outside the current year. */
function shortDate(ms: number): string {
	const date = new Date(ms);
	const sameYear = date.getFullYear() === new Date().getFullYear();
	return date.toLocaleDateString(undefined, sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

/** "December 21, 2026" */
function longDate(ms: number): string {
	return new Date(ms).toLocaleDateString(undefined, { dateStyle: "long" });
}
