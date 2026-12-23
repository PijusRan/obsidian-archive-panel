import { AbstractInputSuggest, App, PluginSettingTab, Setting, SettingDefinitionItem, TFolder } from "obsidian";
import type ArchivePanelPlugin from "./main";

class FolderSuggest extends AbstractInputSuggest<TFolder> {
	constructor(
		app: App,
		inputEl: HTMLInputElement,
		private onPick: (path: string) => void,
	) {
		super(app, inputEl);
	}

	getSuggestions(query: string): TFolder[] {
		const q = query.toLowerCase();
		return this.app.vault
			.getAllFolders(false)
			.filter((f) => f.path.toLowerCase().includes(q))
			.slice(0, 50);
	}

	renderSuggestion(folder: TFolder, el: HTMLElement) {
		el.setText(folder.path);
	}

	selectSuggestion(folder: TFolder) {
		this.setValue(folder.path);
		this.onPick(folder.path);
		this.close();
	}
}

interface Row {
	name: string;
	desc: string;
	aliases?: string[];
	/** Adds the row's control to a Setting whose name and description are already set. */
	build: (setting: Setting) => void;
}

export class ArchiveSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: ArchivePanelPlugin,
	) {
		super(app, plugin);
	}

	private rows(): Row[] {
		const plugin = this.plugin;
		return [
			{
				name: "Archive folder",
				desc: "Archived items are moved here, keeping their original folder structure. Changing this does not move what is already archived. Renaming the folder in the file explorer is picked up automatically.",
				aliases: ["location", "path"],
				build: (setting) =>
					setting.addText((text) => {
						text.setPlaceholder("Archive").setValue(plugin.settings.archiveFolder);
						const commit = async (value: string) => {
							const ok = await plugin.setArchiveFolder(value);
							text.setValue(plugin.settings.archiveFolder);
							if (!ok) text.inputEl.focus();
						};
						new FolderSuggest(this.app, text.inputEl, (path) => void commit(path));
						// Commit on blur / Enter rather than on every keystroke.
						text.inputEl.addEventListener("change", () => void commit(text.getValue()));
					}),
			},
			{
				name: "Hide archive folder in the file explorer",
				desc: "Archived notes stay searchable, linkable and visible in the graph. Only the file explorer hides them.",
				aliases: ["show", "visible", "explorer"],
				build: (setting) =>
					setting.addToggle((toggle) =>
						toggle.setValue(plugin.settings.hideInExplorer).onChange(async (value) => {
							await plugin.setHideInExplorer(value);
						}),
					),
			},
			{
				name: "Panel location",
				desc: "Which sidebar the archive panel opens in.",
				aliases: ["sidebar", "left", "right"],
				build: (setting) =>
					setting.addDropdown((dropdown) =>
						dropdown
							.addOptions({ left: "Left sidebar", right: "Right sidebar" })
							.setValue(plugin.settings.panelSide)
							.onChange(async (value) => {
								plugin.settings.panelSide = value === "right" ? "right" : "left";
								await plugin.saveStore();
								await plugin.movePanelToConfiguredSide();
							}),
					),
			},
			{
				name: "Show archive dates",
				desc: "Show when each item was archived next to its name in the panel.",
				aliases: ["date", "timestamp"],
				build: (setting) =>
					setting.addToggle((toggle) =>
						toggle.setValue(plugin.settings.showDates).onChange(async (value) => {
							plugin.settings.showDates = value;
							await plugin.saveStore();
							plugin.refreshViews();
						}),
					),
			},
		];
	}

	/** Obsidian 1.13+: declarative definitions, so the settings appear in settings search. */
	getSettingDefinitions(): SettingDefinitionItem[] {
		return this.rows().map((row) => ({
			name: row.name,
			desc: row.desc,
			aliases: row.aliases,
			// Setting the name/description again is harmless if Obsidian already did.
			render: (setting: Setting) => row.build(setting.setName(row.name).setDesc(row.desc)),
		}));
	}

	/** Fallback for Obsidian versions before 1.13, which don't call getSettingDefinitions(). */
	display() {
		const { containerEl } = this;
		containerEl.empty();
		for (const row of this.rows()) {
			row.build(new Setting(containerEl).setName(row.name).setDesc(row.desc));
		}
	}
}
