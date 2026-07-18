import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { loadCredentials, saveCredentials } from "../lib/credentials.mjs";

test("Windows credentials round-trip through DPAPI", { skip: process.platform !== "win32" }, async () => {
  const configDir = await mkdtemp(join(tmpdir(), "arham-pages-credentials-"));
  const previousConfigDir = process.env.PAGES_CONFIG_DIR;
  process.env.PAGES_CONFIG_DIR = configDir;

  try {
    await saveCredentials({ token: "pgs_dpapi_verification", baseUrl: "https://pages.arham.im" });
    assert.deepEqual(await loadCredentials(), {
      token: "pgs_dpapi_verification",
      baseUrl: "https://pages.arham.im",
    });
  } finally {
    if (previousConfigDir === undefined) delete process.env.PAGES_CONFIG_DIR;
    else process.env.PAGES_CONFIG_DIR = previousConfigDir;
    await rm(configDir, { recursive: true, force: true });
  }
});
