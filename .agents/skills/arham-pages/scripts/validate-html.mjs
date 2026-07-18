#!/usr/bin/env node
import { lstat, readFile, readdir } from "node:fs/promises";
import { extname, resolve } from "node:path";

const input = process.argv[2];
if (!input) {
  process.stderr.write("Usage: node scripts/validate-html.mjs <html-file-or-folder>\n");
  process.exit(2);
}

const source = resolve(input);
const stat = await lstat(source).catch(() => null);
if (!stat) throw new Error(`Source does not exist: ${input}`);
const htmlPath = stat.isDirectory() ? resolve(source, "index.html") : source;
if (extname(htmlPath).toLowerCase() !== ".html") throw new Error("The source must be an HTML file or a folder containing index.html");
const html = await readFile(htmlPath, "utf8");
const errors = [];
const warnings = [];

if (!/^\s*<!doctype html>/iu.test(html)) errors.push("Add <!doctype html> at the start of the document.");
if (!/<html\b[^>]*\blang=["'][^"']+["']/iu.test(html)) errors.push("Add a language to the <html> element.");
if (!/<title>\s*[^<]+\s*<\/title>/iu.test(html)) errors.push("Add a useful, non-empty <title>.");
if (!/<meta\b[^>]*name=["']viewport["'][^>]*content=["'][^"']*width=device-width/iu.test(html)) errors.push("Add the responsive viewport meta tag.");
if (!/<h1\b/iu.test(html)) errors.push("Add one primary h1 heading.");
if (!/<main\b/iu.test(html)) warnings.push("Use a <main> landmark for the primary content.");
if (/(?:min-width\s*:\s*[7-9]\d{2}px|min-width\s*:\s*\d{4,}px)/iu.test(html)) warnings.push("A large fixed min-width may cause horizontal scrolling on mobile.");
if (/<img\b(?![^>]*\balt=)/iu.test(html)) warnings.push("At least one image has no alt attribute.");
if (/<(?:button|input|select|textarea)\b/iu.test(html) && !/:focus-visible/iu.test(html)) warnings.push("Add a visible :focus-visible style for interactive controls.");
if (/(?:animation|transition)\s*:/iu.test(html) && !/prefers-reduced-motion/iu.test(html)) warnings.push("Respect prefers-reduced-motion for animation and transitions.");
if (/data:(?:font\/|application\/(?:font|x-font))/iu.test(html)) errors.push("Do not embed fonts as data URLs. Use /_pages/fonts/*.");
if (/(?:src|url\()\s*["']?[^"')]*Plantin|CommitMono/iu.test(html) && !/\/_pages\/fonts\//u.test(html)) warnings.push("Pages fonts should use the same-origin /_pages/fonts/* route.");

if (stat.isDirectory()) {
  const names = await readdir(source);
  if (names.some((name) => /^\.env(?:\.|$)/u.test(name))) errors.push("Remove .env files from the publish folder.");
}

for (const message of errors) process.stderr.write(`error: ${message}\n`);
for (const message of warnings) process.stderr.write(`warning: ${message}\n`);
if (errors.length) process.exit(1);
process.stdout.write(`Validated ${htmlPath}${warnings.length ? ` with ${warnings.length} warning(s)` : ""}.\n`);
