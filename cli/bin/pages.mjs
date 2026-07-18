#!/usr/bin/env node
import { loadCredentials } from "../lib/credentials.mjs";
import { login, requestApi } from "../lib/client.mjs";
import { collectSource, createUploadForm } from "../lib/files.mjs";
import { pullPage } from "../lib/pull.mjs";

const rawArgs = process.argv.slice(2);
const jsonMode = rawArgs.includes("--json");
const args = rawArgs.filter((arg) => arg !== "--json");

function usage() {
  return `Usage:
  pages login [--json]
  pages publish <html-file-or-folder> --name <name> [--json]
  pages update <id> <html-file-or-folder> [--name <name>] [--json]
  pages pull <id> [--json]
  pages list [--json]
  pages delete <id> [--json]`;
}

function option(name) {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  if (!value || value.startsWith("--")) throw new Error(`${name} requires a value`);
  args.splice(index, 2);
  return value;
}

function printPage(page) {
  process.stdout.write(`Name      ${page.name}\nID        ${page.id}\nRevision  ${page.revision}\nURL       ${page.url}\n`);
}

function output(value, printer) {
  if (jsonMode) process.stdout.write(`${JSON.stringify(value)}\n`);
  else printer(value);
}

async function main() {
  const command = args.shift();
  if (!command || command === "help" || command === "--help" || command === "-h") {
    process.stdout.write(`${usage()}\n`);
    return;
  }
  if (command === "login") {
    if (args.length) throw new Error(`Unexpected argument: ${args[0]}`);
    const result = await login();
    output(result, (value) => process.stdout.write(`Pages CLI authorized\nScope     ${value.scope}\nServer    ${value.baseUrl}\n`));
    return;
  }

  if (command === "publish") {
    const name = option("--name");
    const sourcePath = args.shift();
    if (!sourcePath || !name || args.length) throw new Error(usage());
    const credentials = await loadCredentials();
    const source = await collectSource(sourcePath);
    const data = await requestApi("/_pages/api/pages", credentials, { method: "POST", body: createUploadForm(source, name) });
    output(data.page, printPage);
    return;
  }
  if (command === "update") {
    const name = option("--name");
    const id = args.shift();
    const sourcePath = args.shift();
    if (!id || !sourcePath || args.length) throw new Error(usage());
    const credentials = await loadCredentials();
    const source = await collectSource(sourcePath);
    const data = await requestApi(`/_pages/api/pages/${encodeURIComponent(id)}`, credentials, { method: "PUT", body: createUploadForm(source, name) });
    output(data.page, printPage);
    return;
  }
  if (command === "list") {
    if (args.length) throw new Error(`Unexpected argument: ${args[0]}`);
    const credentials = await loadCredentials();
    const data = await requestApi("/_pages/api/pages", credentials);
    output(data.pages, (pages) => {
      if (!pages.length) return process.stdout.write("No pages\n");
      for (const page of pages) process.stdout.write(`${page.id}  r${page.revision}  ${page.name}  ${page.url}\n`);
    });
    return;
  }
  if (command === "pull") {
    const id = args.shift();
    if (!id || args.length) throw new Error(usage());
    const credentials = await loadCredentials();
    const pulled = await pullPage(id, credentials);
    output(pulled, (value) => process.stdout.write(
      `Name      ${value.name}\nID        ${value.id}\nRevision  ${value.revision}\nURL       ${value.url}\nFiles     ${value.fileCount}\nPath      ${value.path}\n`,
    ));
    return;
  }
  if (command === "delete") {
    const id = args.shift();
    if (!id || args.length) throw new Error(usage());
    const credentials = await loadCredentials();
    const data = await requestApi(`/_pages/api/pages/${encodeURIComponent(id)}`, credentials, { method: "DELETE" });
    output(data.deleted, (page) => process.stdout.write(`Deleted   ${page.name}\nID        ${page.id}\nURL       ${page.url}\n`));
    return;
  }
  throw new Error(`Unknown command: ${command}\n${usage()}`);
}

main().catch((error) => {
  if (jsonMode) process.stdout.write(`${JSON.stringify({ error: { code: error.code || "cli_error", message: error.message } })}\n`);
  else process.stderr.write(`pages: ${error.message}\n`);
  process.exitCode = 1;
});
