import { cp, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, ".agents", "skills", "arham-pages");
const targetIndex = process.argv.indexOf("--target");
const target = targetIndex >= 0
  ? resolve(process.argv[targetIndex + 1] || "")
  : resolve(homedir(), ".agents", "skills", "arham-pages");

if (targetIndex >= 0 && !process.argv[targetIndex + 1]) {
  throw new Error("--target requires a directory");
}

await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true, force: true });
process.stdout.write(`Installed arham-pages skill at ${target}\n`);
