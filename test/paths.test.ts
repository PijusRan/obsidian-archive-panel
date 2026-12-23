import { test } from "node:test";
import assert from "node:assert/strict";
import {
	dropEntries, entryFor, isWithin, joinPath, originalPathFor, parentPath,
	rekeyEntries, relativeTo, topLevelOnly, withSuffix,
} from "../src/paths.ts";

test("isWithin / relativeTo", () => {
	assert.ok(isWithin("Archive", "Archive"));
	assert.ok(isWithin("Archive/a.md", "Archive"));
	assert.ok(!isWithin("Archived/a.md", "Archive"));
	assert.equal(relativeTo("Archive/x/y.md", "Archive"), "x/y.md");
	assert.equal(relativeTo("Archive", "Archive"), "");
	assert.equal(relativeTo("ArchiveX/y.md", "Archive"), null);
	assert.equal(relativeTo("Misc/Archive/a.md", "Misc/Archive"), "a.md");
});

test("joinPath / parentPath", () => {
	assert.equal(joinPath("Archive", "a/b.md"), "Archive/a/b.md");
	assert.equal(joinPath("", "b.md"), "b.md");
	assert.equal(joinPath("/", "b.md"), "b.md");
	assert.equal(parentPath("a/b/c.md"), "a/b");
	assert.equal(parentPath("c.md"), "");
});

test("withSuffix", () => {
	assert.equal(withSuffix("a/note.md", 1, false), "a/note 1.md");
	assert.equal(withSuffix("a/my.note.md", 2, false), "a/my.note 2.md");
	assert.equal(withSuffix("a/v1.2", 1, true), "a/v1.2 1");
	assert.equal(withSuffix(".hidden", 1, false), ".hidden 1");
	assert.equal(withSuffix("README", 3, false), "README 3");
});

test("originalPathFor uses nearest recorded ancestor", () => {
	const entries = {
		"Projects/Atlas": { from: "Projects/Atlas", at: 1 },
		"Misc/note 1.md": { from: "Misc/note.md", at: 2 },
		"Old": { from: "Projects/Old", at: 3 },
	};
	assert.equal(originalPathFor("Projects/Atlas/sub/a.md", entries), "Projects/Atlas/sub/a.md");
	assert.equal(originalPathFor("Misc/note 1.md", entries), "Misc/note.md");
	assert.equal(originalPathFor("Old/x/y.md", entries), "Projects/Old/x/y.md");
	assert.equal(originalPathFor("Old", entries), "Projects/Old");
	// Not recorded: mirror path.
	assert.equal(originalPathFor("Daily Notes/2026-01-01.md", entries), "Daily Notes/2026-01-01.md");
	// Prefix that is not a path ancestor must not match.
	assert.equal(originalPathFor("Older/a.md", entries), "Older/a.md");
	assert.equal(entryFor("Old/x", entries)?.at, 3);
	assert.equal(entryFor("Older", entries), null);
});

test("rekeyEntries and dropEntries handle exact and nested keys only", () => {
	const entries = {
		"A": { from: "A", at: 1 },
		"A/b.md": { from: "X/b.md", at: 2 },
		"AB": { from: "AB", at: 3 },
	};
	assert.deepEqual(Object.keys(rekeyEntries(entries, "A", "Z")).sort(), ["AB", "Z", "Z/b.md"]);
	assert.deepEqual(Object.keys(dropEntries(entries, "A")), ["AB"]);
	// Idempotent: re-applying a rekey whose source is gone changes nothing.
	const once = rekeyEntries(entries, "A", "Z");
	assert.deepEqual(rekeyEntries(once, "A", "Z"), once);
});

test("topLevelOnly drops descendants of selected folders", () => {
	assert.deepEqual(topLevelOnly(["A", "A/b.md", "AB/c.md", "A/d/e.md", "A"]), ["A", "AB/c.md"]);
});
