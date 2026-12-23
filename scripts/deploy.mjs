// Builds are copied into a vault's plugin folder.
// Vault path: the VAULT env var, or the first line of a git-ignored `.vault-path` file.
//   VAULT=/path/to/vault npm run deploy
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const vault =
	process.env.VAULT ??
	(existsSync(".vault-path") ? readFileSync(".vault-path", "utf8").split("\n")[0].trim() : "");
if (!vault) {
	console.error("Set VAULT=/path/to/vault or put the vault path in .vault-path");
	process.exit(1);
}
const dest = join(vault, ".obsidian/plugins/archive-panel");
mkdirSync(dest, { recursive: true });
for (const f of ["main.js", "manifest.json", "styles.css"]) copyFileSync(f, join(dest, f));
console.log(`Deployed to ${dest} (reload Obsidian or toggle the plugin to pick up changes)`);
