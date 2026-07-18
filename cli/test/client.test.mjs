import assert from "node:assert/strict";
import test from "node:test";
import { openBrowser } from "../lib/client.mjs";

test("openBrowser prints a manual URL when the launcher is missing", async () => {
  let output = "";
  const opened = await openBrowser("https://pages.arham.im/authorize", {
    platform: "linux",
    spawnProcess() {
      throw new Error("xdg-open is unavailable");
    },
    stderr: { write(value) { output += value; } },
  });
  assert.equal(opened, false);
  assert.match(output, /https:\/\/pages\.arham\.im\/authorize/u);
});
