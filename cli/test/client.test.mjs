import assert from "node:assert/strict";
import test from "node:test";
import { openBrowser, requestRaw } from "../lib/client.mjs";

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

test("requestRaw combines caller cancellation with its request timeout", async () => {
  const originalFetch = globalThis.fetch;
  const controller = new AbortController();
  let requestSignal;
  globalThis.fetch = async (_url, options) => {
    requestSignal = options.signal;
    return Response.json({ ok: true });
  };
  try {
    const pending = requestRaw("/test", { token: "test-token", baseUrl: "https://pages.example" }, {
      signal: controller.signal,
    });
    assert.notEqual(requestSignal, controller.signal);
    controller.abort();
    assert.equal(requestSignal.aborted, true);
    await pending;
  } finally {
    globalThis.fetch = originalFetch;
  }
});
