import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);
const cli = join(dirname(fileURLToPath(import.meta.url)), "..", "bin", "pages.mjs");

test("unknown commands and invalid arguments are rejected before credentials load", async () => {
  const configDirectory = await mkdtemp(join(tmpdir(), "arham-pages-config-"));
  const options = { env: { ...process.env, PAGES_CONFIG_DIR: configDirectory } };
  try {
    await assert.rejects(
      () => execFileAsync(process.execPath, [cli, "unknown"], options),
      (error) => {
        assert.match(error.stderr, /Unknown command: unknown/u);
        return true;
      },
    );
    await assert.rejects(
      () => execFileAsync(process.execPath, [cli, "publish"], options),
      (error) => {
        assert.match(error.stderr, /Usage:/u);
        return true;
      },
    );
  } finally {
    await rm(configDirectory, { recursive: true, force: true });
  }
});
