import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { requestApi, requestRaw } from "./client.mjs";

function safeAssetPath(root, value) {
  if (typeof value !== "string" || !value || value.includes("\0")) {
    throw new Error("Pages returned an invalid asset path");
  }
  const parts = value.replaceAll("\\", "/").split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error(`Pages returned an invalid asset path: ${value}`);
  }
  const destination = resolve(root, ...parts);
  if (!destination.startsWith(`${resolve(root)}${sep}`)) {
    throw new Error(`Pages returned an unsafe asset path: ${value}`);
  }
  return destination;
}

function assetUrl(id, revision, path) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  return `/_pages/api/pages/${encodeURIComponent(id)}/files/${encodedPath}?revision=${encodeURIComponent(revision)}`;
}

export async function pullPage(
  id,
  credentials,
  {
    tempRoot = tmpdir(),
    apiRequest = requestApi,
    rawRequest = requestRaw,
  } = {},
) {
  const data = await apiRequest(`/_pages/api/pages/${encodeURIComponent(id)}`, credentials);
  if (!data?.page || !Array.isArray(data.files)) throw new Error("Pages returned an invalid pull manifest");

  const safeId = id.replace(/[^a-z0-9]/giu, "").slice(0, 8) || "page";
  const directory = await mkdtemp(join(tempRoot, `arham-pages-${safeId}-`));
  try {
    for (const file of data.files) {
      const destination = safeAssetPath(directory, file.path);
      const response = await rawRequest(assetUrl(id, data.page.revision, file.path), credentials);
      const content = Buffer.from(await response.arrayBuffer());
      if (Number.isFinite(file.size) && content.byteLength !== file.size) {
        throw new Error(`Pages returned the wrong size for ${file.path}`);
      }
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, content);
    }
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }

  return {
    name: data.page.name,
    id: data.page.id,
    revision: data.page.revision,
    url: data.page.url,
    path: directory,
    fileCount: data.files.length,
  };
}
