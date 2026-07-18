import { lstat, readFile, readdir } from "node:fs/promises";
import { basename, extname, relative, resolve, sep } from "node:path";

const MAX_FILE_COUNT = 500;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 25 * 1024 * 1024;

const TYPES = new Map([
  [".avif", "image/avif"], [".css", "text/css"], [".csv", "text/csv"], [".gif", "image/gif"],
  [".html", "text/html"], [".ico", "image/x-icon"], [".jpeg", "image/jpeg"], [".jpg", "image/jpeg"],
  [".js", "text/javascript"], [".json", "application/json"], [".map", "application/json"], [".mp3", "audio/mpeg"],
  [".mp4", "video/mp4"], [".otf", "font/otf"], [".pdf", "application/pdf"], [".png", "image/png"],
  [".svg", "image/svg+xml"], [".txt", "text/plain"], [".ttf", "font/ttf"], [".webm", "video/webm"],
  [".webp", "image/webp"], [".woff", "font/woff"], [".woff2", "font/woff2"], [".xml", "application/xml"],
]);

const TEXT_EXTENSIONS = new Set([".css", ".csv", ".html", ".js", ".json", ".map", ".md", ".svg", ".txt", ".xml"]);
const SENSITIVE_FILENAMES = /^(?:\.env(?:\..+)?|id_(?:rsa|dsa|ecdsa|ed25519)|credentials(?:\.json)?|secrets?\.json)$/iu;
const SECRET_PATTERNS = [
  { label: "private key", pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/u },
  { label: "AWS access key", pattern: /\bAKIA[A-Z0-9]{16}\b/u },
  { label: "GitHub token", pattern: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/u },
  { label: "OpenAI-style key", pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/u },
  { label: "Cloudflare credential", pattern: /\b(?:CLOUDFLARE_API_TOKEN|CF_API_TOKEN|CF_API_KEY)\s*[:=]/iu },
  { label: "bearer token", pattern: /\bAuthorization\s*:\s*Bearer\s+[A-Za-z0-9._~-]{20,}/iu },
];

function mime(path) {
  return TYPES.get(extname(path).toLowerCase()) ?? "application/octet-stream";
}

function scanSecrets(path, content) {
  if (SENSITIVE_FILENAMES.test(basename(path))) {
    throw new Error(`Refusing to publish sensitive file: ${path}`);
  }
  if (!TEXT_EXTENSIONS.has(extname(path).toLowerCase())) return;
  const text = content.toString("utf8");
  for (const candidate of SECRET_PATTERNS) {
    if (candidate.pattern.test(text)) throw new Error(`Possible ${candidate.label} found in ${path}`);
  }
}

async function collectFolder(root) {
  const files = [];
  async function visit(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const absolute = resolve(directory, entry.name);
      const stat = await lstat(absolute);
      if (stat.isSymbolicLink()) throw new Error(`Symbolic links are not allowed: ${relative(root, absolute)}`);
      if (stat.isDirectory()) await visit(absolute);
      else if (stat.isFile()) {
        if (files.length >= MAX_FILE_COUNT) throw new Error(`A publish can contain at most ${MAX_FILE_COUNT} files`);
        files.push({ path: absolute, size: stat.size });
      }
    }
  }
  await visit(root);
  return files;
}

export async function collectSource(input) {
  const absolute = resolve(input);
  const stat = await lstat(absolute).catch(() => null);
  if (!stat) throw new Error(`Source does not exist: ${input}`);
  if (stat.isSymbolicLink()) throw new Error("The source cannot be a symbolic link");

  let root;
  let paths;
  let single = false;
  if (stat.isFile()) {
    if (extname(absolute).toLowerCase() !== ".html") throw new Error("A single-file publish must use an .html file");
    root = resolve(absolute, "..");
    paths = [{ path: absolute, size: stat.size }];
    single = true;
  } else if (stat.isDirectory()) {
    root = absolute;
    paths = await collectFolder(root);
  } else {
    throw new Error("The source must be an HTML file or a folder");
  }

  if (!paths.length) throw new Error("The source folder is empty");

  const files = [];
  let totalBytes = 0;
  for (const item of paths) {
    const { path, size } = item;
    const relativePath = single ? "index.html" : relative(root, path).split(sep).join("/");
    if (size > MAX_FILE_BYTES) throw new Error(`${relativePath} exceeds the 10 MiB file limit`);
    totalBytes += size;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error("The publish exceeds the 25 MiB total limit");
    const content = await readFile(path);
    if (content.byteLength > MAX_FILE_BYTES) throw new Error(`${relativePath} exceeds the 10 MiB file limit`);
    totalBytes += content.byteLength - size;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error("The publish exceeds the 25 MiB total limit");
    scanSecrets(relativePath, content);
    files.push({ path: relativePath, content, type: mime(relativePath) });
  }

  if (!files.some((file) => file.path === "index.html")) throw new Error("The source folder must contain index.html at its root");
  return { files, totalBytes };
}

export function createUploadForm(source, name) {
  const form = new FormData();
  if (name !== undefined) form.set("name", name);
  for (const file of source.files) form.append("file", new Blob([file.content], { type: file.type }), file.path);
  return form;
}
