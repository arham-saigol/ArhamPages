import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { collectSource, createUploadForm } from "../lib/files.mjs";

test("collectSource maps a single HTML file to index.html", async () => {
  const root = await mkdtemp(join(tmpdir(), "arham-pages-cli-"));
  try {
    const file = join(root, "report.html");
    await writeFile(file, "<!doctype html><title>Report</title>");
    const source = await collectSource(file);
    assert.deepEqual(source.files.map((item) => item.path), ["index.html"]);
    const form = createUploadForm(source, "Report");
    assert.equal(form.get("name"), "Report");
    assert.equal(form.getAll("file")[0].name, "index.html");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("collectSource preserves nested folder assets", async () => {
  const root = await mkdtemp(join(tmpdir(), "arham-pages-cli-"));
  try {
    await mkdir(join(root, "assets", "icons"), { recursive: true });
    await writeFile(join(root, "index.html"), "<!doctype html><link rel=stylesheet href=assets/site.css>");
    await writeFile(join(root, "assets", "site.css"), "body{color:black}");
    await writeFile(join(root, "assets", "icons", "mark.svg"), "<svg xmlns='http://www.w3.org/2000/svg'></svg>");
    const source = await collectSource(root);
    assert.deepEqual(source.files.map((item) => item.path), ["assets/icons/mark.svg", "assets/site.css", "index.html"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("collectSource rejects common secret patterns", async () => {
  const root = await mkdtemp(join(tmpdir(), "arham-pages-cli-"));
  try {
    const file = join(root, "leak.html");
    await writeFile(file, "<!doctype html><script>const key='AKIAABCDEFGHIJKLMNOP'</script>");
    await assert.rejects(() => collectSource(file), /AWS access key/u);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("collectSource rejects a folder as soon as it encounters a 501st file", async () => {
  const root = await mkdtemp(join(tmpdir(), "arham-pages-cli-"));
  try {
    await writeFile(join(root, "index.html"), "<!doctype html>");
    await Promise.all(Array.from({ length: 500 }, (_, index) =>
      writeFile(join(root, `asset-${String(index).padStart(3, "0")}.txt`), "x")));
    await assert.rejects(() => collectSource(root), /at most 500 files/u);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
