import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { collectSource, createUploadForm } from "../lib/files.mjs";
import { pullPage } from "../lib/pull.mjs";

test("pullPage recreates the current revision in a new temporary directory", async () => {
  const tempRoot = await mkdtemp(join(tmpdir(), "arham-pages-pull-test-"));
  const assets = new Map([
    ["index.html", Buffer.from("<!doctype html><title>Current</title>")],
    ["assets/site.css", Buffer.from("body{color:white}")],
    ["assets/icons/mark.svg", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>")],
  ]);
  try {
    const result = await pullPage("page-id", { token: "token", baseUrl: "https://pages.arham.im" }, {
      tempRoot,
      async apiRequest() {
        return {
          page: { name: "Current report", id: "page-id", revision: 7, url: "https://pages.arham.im/p/ABC234/" },
          files: [...assets].map(([path, content]) => ({ path, size: content.byteLength })),
        };
      },
      async rawRequest(path) {
        const requestUrl = new URL(path, "https://pages.arham.im");
        assert.equal(requestUrl.searchParams.get("revision"), "7");
        const assetPath = decodeURIComponent(requestUrl.pathname.split("/files/")[1]);
        return new Response(assets.get(assetPath));
      },
    });

    assert.equal(result.name, "Current report");
    assert.equal(result.revision, 7);
    assert.equal(result.fileCount, 3);
    assert.equal(await readFile(join(result.path, "index.html"), "utf8"), assets.get("index.html").toString());
    assert.equal(await readFile(join(result.path, "assets", "site.css"), "utf8"), assets.get("assets/site.css").toString());
    assert.match(result.path, /arham-pages-pageid-/u);

    await writeFile(join(result.path, "index.html"), "<!doctype html><title>Edited revision</title>");
    const edited = await collectSource(result.path);
    const updateForm = createUploadForm(edited);
    assert.equal(updateForm.get("name"), null);
    assert.equal(await updateForm.getAll("file").find((file) => file.name === "index.html").text(), "<!doctype html><title>Edited revision</title>");
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test("pullPage removes its temporary directory when the manifest is unsafe", async () => {
  const tempRoot = await mkdtemp(join(tmpdir(), "arham-pages-pull-test-"));
  try {
    await assert.rejects(() => pullPage("page-id", {}, {
      tempRoot,
      async apiRequest() {
        return { page: { name: "Unsafe", id: "page-id", revision: 1, url: "https://pages.arham.im/p/ABC234/" }, files: [{ path: "../secret", size: 1 }] };
      },
      async rawRequest() { return new Response("x"); },
    }), /invalid asset path/u);
    assert.deepEqual(await readdir(tempRoot), []);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});
