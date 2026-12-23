// Pure path helpers. No Obsidian imports, so they can be unit-tested with plain Node.

/** Metadata recorded for an item when it is archived. */
export interface ArchiveEntry {
	/** Vault path the item had before it was archived. */
	from: string;
	/** Unix ms timestamp of when it was archived. */
	at: number;
}

/** Entries keyed by the item's path *relative to the archive folder*. */
export type ArchiveEntries = Record<string, ArchiveEntry>;

/** True if `path` is `folder` itself or anything inside it. */
export function isWithin(path: string, folder: string): boolean {
	return path === folder || path.startsWith(folder + "/");
}

/** Path of `path` relative to `folder`, "" for the folder itself, or null if outside it. */
export function relativeTo(path: string, folder: string): string | null {
	if (path === folder) return "";
	if (path.startsWith(folder + "/")) return path.slice(folder.length + 1);
	return null;
}

export function joinPath(...parts: string[]): string {
	return parts.filter((p) => p !== "" && p !== "/").join("/");
}

export function parentPath(path: string): string {
	const i = path.lastIndexOf("/");
	return i === -1 ? "" : path.slice(0, i);
}

export function baseName(path: string): string {
	return path.slice(path.lastIndexOf("/") + 1);
}

/**
 * `path` with " n" inserted before the extension ("a/note.md" -> "a/note 2.md").
 * Folders and dotfiles have no extension.
 */
export function withSuffix(path: string, n: number, isFolder: boolean): string {
	const parent = parentPath(path);
	const name = baseName(path);
	const dot = isFolder ? -1 : name.lastIndexOf(".");
	const stem = dot > 0 ? name.slice(0, dot) : name;
	const ext = dot > 0 ? name.slice(dot) : "";
	return joinPath(parent, `${stem} ${n}${ext}`);
}

/** Where an archived item should go back to, using the nearest archived ancestor's entry. */
export function originalPathFor(rel: string, entries: ArchiveEntries): string {
	let candidate = rel;
	while (candidate !== "") {
		const entry = entries[candidate];
		if (entry) return entry.from + rel.slice(candidate.length);
		candidate = parentPath(candidate);
	}
	// Never recorded (e.g. moved in by hand or by another plugin): the archive mirrors the vault.
	return rel;
}

/** The entry that covers `rel` (its own or the nearest ancestor's), if any. */
export function entryFor(rel: string, entries: ArchiveEntries): ArchiveEntry | null {
	let candidate = rel;
	while (candidate !== "") {
		if (entries[candidate]) return entries[candidate];
		candidate = parentPath(candidate);
	}
	return null;
}

/** Re-key `oldRel` and everything under it to `newRel`. Returns a new object. */
export function rekeyEntries(entries: ArchiveEntries, oldRel: string, newRel: string): ArchiveEntries {
	const out: ArchiveEntries = {};
	for (const [key, value] of Object.entries(entries)) {
		if (isWithin(key, oldRel)) out[newRel + key.slice(oldRel.length)] = value;
		else out[key] = value;
	}
	return out;
}

/** Drop `rel` and everything under it. Returns a new object. */
export function dropEntries(entries: ArchiveEntries, rel: string): ArchiveEntries {
	const out: ArchiveEntries = {};
	for (const [key, value] of Object.entries(entries)) {
		if (!isWithin(key, rel)) out[key] = value;
	}
	return out;
}

/** Drop paths whose ancestor is also in the list, so a folder and its contents are not moved twice. */
export function topLevelOnly(paths: string[]): string[] {
	const unique = [...new Set(paths)];
	return unique.filter((p) => !unique.some((other) => other !== p && isWithin(p, other)));
}
