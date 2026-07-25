import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import test from "node:test";

const execFileAsync = promisify(execFile);
const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const skillRoot = join(repositoryRoot, ".agents", "skills", "arham-pages");
const skillPath = join(skillRoot, "SKILL.md");

test("Arham Pages skill triggers for browser artifacts and publishes by default", async () => {
  const skill = await readFile(skillPath, "utf8");
  const description = skill.match(/^description:\s*(.+)$/mu)?.[1] ?? "";
  for (const term of ["HTML", "report", "plan", "dashboard", "visualization", "interactive page"]) {
    assert.match(description, new RegExp(term, "iu"));
  }
  assert.match(description, /Publish the result and return its hosted URL and ID unless/u);
  assert.doesNotMatch(description, /Use when an agent should return a hosted Pages URL and ID instead of a local HTML path/u);
  assert.match(skill, /Publish by default/u);
  assert.match(skill, /local file, says not to publish, or says local-only/u);
});

test("Arham Pages skill exposes five optional visual systems and a bespoke branch", async () => {
  const skill = await readFile(skillPath, "utf8");
  for (const [theme, reference] of [
    ["Pi", "pi.html"],
    ["Paper", "paper.html"],
    ["Linear", "linear.html"],
    ["Notion", "notion.html"],
    ["Raycast", "raycast.html"],
  ]) {
    assert.match(skill, new RegExp(`\\*\\*${theme}\\*\\*[^\\n]+${reference.replace(".", "\\.")}`, "u"));
  }
  assert.match(skill, /\*\*Theme-backed artifact\*\*/u);
  assert.match(skill, /\*\*Bespoke artifact\*\*/u);
  assert.match(skill, /With no user direction, choose the branch that fits the artifact/u);
  assert.match(skill, /Build the artifact structure on a blank page/u);
});

test("Arham Pages skill defines pull-edit-update and accurate revision naming", async () => {
  const skill = await readFile(skillPath, "utf8");
  assert.match(skill, /pages pull <id> --json/u);
  assert.match(skill, /fresh OS temporary path/u);
  assert.match(skill, /Do not create generated HTML or assets inside the active repository/u);
  assert.match(skill, /Preserve the existing page name during a normal update by omitting `--name`/u);
  assert.match(skill, /user explicitly requests a different name/u);
  assert.match(skill, /current name no longer describes the page accurately/u);
});

test("Arham Pages skill defines list and exact-target delete branches", async () => {
  const skill = await readFile(skillPath, "utf8");
  assert.match(skill, /pages list --json/u);
  assert.match(skill, /resolve the supplied ID, name, or URL to one record/u);
  assert.match(skill, /Verify the record's name, ID, and URL/u);
  assert.match(skill, /pages delete <id> --json/u);
  assert.match(skill, /cannot recover the deleted page/u);
});

test("all five theme references pass the bundled HTML validator", async () => {
  const validator = join(skillRoot, "scripts", "validate-html.mjs");
  for (const reference of ["pi.html", "paper.html", "linear.html", "notion.html", "raycast.html"]) {
    const referencePath = join(skillRoot, "references", reference);
    const html = await readFile(referencePath, "utf8");
    assert.match(html, /@media\(max-width:/u);
    assert.match(html, /prefers-reduced-motion/u);
    assert.match(html, /\/_pages\/fonts\//u);
    const { stdout, stderr } = await execFileAsync(process.execPath, [validator, referencePath]);
    assert.match(stdout, /Validated/u);
    assert.equal(stderr, "");
  }
  assert.match(await readFile(join(skillRoot, "references", "notion.html"), "utf8"), /color-scheme:\s*dark/u);
  assert.match(await readFile(join(skillRoot, "references", "raycast.html"), "utf8"), /color-scheme:\s*dark/u);
});

test("product-inspired references define visual systems without content or shell assumptions", async () => {
  for (const reference of ["linear.html", "notion.html", "raycast.html"]) {
    const html = await readFile(join(skillRoot, "references", reference), "utf8");
    for (const section of ["Color", "Typography", "Spacing", "Width", "Surfaces", "Data", "Code", "Responsive", "Access"]) {
      assert.match(html, new RegExp(`>[^<]*${section}[^<]*<`, "iu"));
    }
    assert.doesNotMatch(html, /\b(?:document|workspace|application|breadcrumb|dashboard|report|plan)\b/iu);
    assert.doesNotMatch(html, /class=["'][^"']*(?:frame|chrome|sidebar)[^"']*["']/iu);
    assert.match(html, /without treating this reference as a layout/u);
  }
});

test("the skill installer removes obsolete files from an existing target", async () => {
  const temporaryRoot = await mkdtemp(join(tmpdir(), "arham-pages-skill-"));
  const target = join(temporaryRoot, "arham-pages");
  try {
    await mkdir(target, { recursive: true });
    await writeFile(join(target, "obsolete.txt"), "stale");
    await execFileAsync(process.execPath, [join(repositoryRoot, "scripts", "install-skill.mjs"), "--target", target]);
    await assert.rejects(() => readFile(join(target, "obsolete.txt")), { code: "ENOENT" });
    assert.match(await readFile(join(target, "SKILL.md"), "utf8"), /^---/u);
  } finally {
    await rm(temporaryRoot, { recursive: true, force: true });
  }
});
