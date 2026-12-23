import { AbstractInputSuggest, App, PluginSettingTab, Setting, TFolder } from "obsidian";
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

export class ArchiveSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private plugin: ArchivePanelPlugin,
	) {
		super(app, plugin);
	}

	display() {
		const { containerEl } = this;
		containerEl.empty();
		const settings = this.plugin.settings;

		new Setting(containerEl)
			.setName("Archive folder")
			.setDesc(
				"Archived items are moved here, keeping their original folder structure. Changing this does not move what is already archived. Renaming the folder in the file explorer is picked up automatically.",
			)
			.addText((text) => {
				text.setPlaceholder("Archive").setValue(settings.archiveFolder);
				const commit = async (value: string) => {
					const ok = await this.plugin.setArchiveFolder(value);
					text.setValue(this.plugin.settings.archiveFolder);
					if (!ok) text.inputEl.focus();
				};
				new FolderSuggest(this.app, text.inputEl, (path) => void commit(path));
				// Commit on blur / Enter rather than on every keystroke.
				text.inputEl.addEventListener("change", () => void commit(text.getValue()));
			});

		new Setting(containerEl)
			.setName("Hide archive folder in the file explorer")
			.setDesc("Archived notes stay searchable, linkable and visible in the graph. Only the file explorer hides them.")
			.addToggle((toggle) =>
				toggle.setValue(settings.hideInExplorer).onChange(async (value) => {
					await this.plugin.setHideInExplorer(value);
				}),
			);

		new Setting(containerEl)
			.setName("Panel location")
			.setDesc("Which sidebar the archive panel opens in.")
			.addDropdown((dropdown) =>
				dropdown
					.addOptions({ left: "Left sidebar", right: "Right sidebar" })
					.setValue(settings.panelSide)
					.onChange(async (value) => {
						settings.panelSide = value === "right" ? "right" : "left";
						await this.plugin.saveStore();
						await this.plugin.movePanelToConfiguredSide();
					}),
			);

		new Setting(containerEl)
			.setName("Show archive dates")
			.setDesc("Show when each item was archived next to its name in the panel.")
			.addToggle((toggle) =>
				toggle.setValue(settings.showDates).onChange(async (value) => {
					settings.showDates = value;
					await this.plugin.saveStore();
					this.plugin.refreshViews();
				}),
			);
	}
}
