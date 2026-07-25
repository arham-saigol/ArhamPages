import type { Env, ManifestEntry, PageResult, PageRow, RevisionRow } from "./types";
import { readBoundedBody } from "./request";
import { HttpError } from "./types";

const SHORT_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const MAX_FILE_COUNT = 500;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 25 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_TOTAL_BYTES + 1024 * 1024;
const MAX_REVISION_ATTEMPTS = 8;

const MIME_TYPES: Record<string, string> = {
  ".avif": "image/avif",
  ".css": "text/css; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".otf": "font/otf",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".ttf": "font/ttf",
  ".webm": "video/webm",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

export interface UploadPayload {
  name?: string;
  files: Array<{ file: File; path: string; contentType: string }>;
  manifest: ManifestEntry[];
  totalBytes: number;
}

function extension(path: string): string {
  const dot = path.lastIndexOf(".");
  return dot >= 0 ? path.slice(dot).toLowerCase() : "";
}

export function contentTypeFor(path: string): string {
  return MIME_TYPES[extension(path)] ?? "application/octet-stream";
}

function normalizeAssetPath(value: string): string {
  const path = value.replaceAll("\\", "/").replace(/^\.\//u, "");
  if (!path || path.startsWith("/") || path.includes("\0")) {
    throw new HttpError(400, `Invalid asset path: ${value}`, "invalid_asset_path");
  }
  const parts = path.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new HttpError(400, `Invalid asset path: ${value}`, "invalid_asset_path");
  }
  if (parts[0].toLowerCase() === "_pages") {
    throw new HttpError(400, "The _pages path is reserved", "reserved_asset_path");
  }
  return parts.join("/");
}

function validateName(value: string | undefined, required: boolean): string | undefined {
  if (value === undefined && !required) return undefined;
  const name = value?.trim() ?? "";
  if (!name) throw new HttpError(400, "A page name is required", "invalid_name");
  if (name.length > 120) throw new HttpError(400, "Page names can contain at most 120 characters", "invalid_name");
  if (/[\u0000-\u001f\u007f]/u.test(name)) throw new HttpError(400, "The page name contains control characters", "invalid_name");
  return name;
}

export async function parseUpload(request: Request, requireName: boolean): Promise<UploadPayload> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new HttpError(415, "Uploads must use multipart/form-data", "unsupported_media_type");
  }

  const body = await readBoundedBody(request, MAX_MULTIPART_BYTES, "The multipart request is too large");
  const form = await new Response(body, { headers: { "content-type": contentType } }).formData();
  const rawName = form.get("name");
  const name = validateName(typeof rawName === "string" ? rawName : undefined, requireName);
  const files: UploadPayload["files"] = [];
  const seen = new Set<string>();
  let totalBytes = 0;

  for (const value of form.getAll("file")) {
    if (!(value instanceof File)) continue;
    const path = normalizeAssetPath(value.name);
    if (seen.has(path)) throw new HttpError(400, `Duplicate asset path: ${path}`, "duplicate_asset");
    if (value.size > MAX_FILE_BYTES) throw new HttpError(413, `${path} exceeds the 10 MiB file limit`, "file_too_large");
    totalBytes += value.size;
    if (totalBytes > MAX_TOTAL_BYTES) throw new HttpError(413, "The upload exceeds the 25 MiB total limit", "upload_too_large");
    seen.add(path);
    files.push({ file: value, path, contentType: value.type || contentTypeFor(path) });
  }

  if (!files.length) throw new HttpError(400, "The upload contains no files", "empty_upload");
  if (files.length > MAX_FILE_COUNT) throw new HttpError(413, `Uploads can contain at most ${MAX_FILE_COUNT} files`, "too_many_files");
  if (!seen.has("index.html")) throw new HttpError(400, "The upload must contain index.html", "missing_index");
  files.sort((a, b) => a.path.localeCompare(b.path));

  return {
    name,
    files,
    manifest: files.map(({ file, path, contentType }) => ({ path, contentType, size: file.size })),
    totalBytes,
  };
}

function objectKey(pageId: string, storageKey: string, path: string): string {
  return `pages/${pageId}/revisions/${storageKey}/${path}`;
}

function revisionStorageKey(revision: RevisionRow): string {
  return revision.storage_key || String(revision.revision);
}

async function deleteKeys(bucket: R2Bucket, keys: string[]): Promise<void> {
  if (!keys.length) return;
  try {
    await bucket.delete(keys);
  } catch (error) {
    console.error("Could not clean up revision objects", error);
  }
}

async function putUpload(
  env: Env,
  pageId: string,
  revision: number,
  storageKey: string,
  payload: UploadPayload,
): Promise<string[]> {
  const keys: string[] = [];
  try {
    for (const item of payload.files) {
      const key = objectKey(pageId, storageKey, item.path);
      await env.CONTENT.put(key, item.file.stream(), {
        httpMetadata: { contentType: item.contentType },
        customMetadata: { pageId, revision: String(revision), storageKey, path: item.path },
      });
      keys.push(key);
    }
    return keys;
  } catch (error) {
    await deleteKeys(env.CONTENT, keys);
    throw error;
  }
}

async function revisionRaceState(env: Env, id: string): Promise<{ current_revision: number; deleting: number } | null> {
  return env.DB.prepare("SELECT current_revision, deleting FROM pages WHERE id = ?")
    .bind(id)
    .first<{ current_revision: number; deleting: number }>();
}

async function shouldRetryRevision(env: Env, id: string, attemptedRevision: number): Promise<boolean> {
  const state = await revisionRaceState(env, id);
  if (!state || state.deleting) throw new HttpError(404, "Page not found", "page_not_found");
  return state.current_revision >= attemptedRevision;
}

function isRevisionConstraint(error: unknown): boolean {
  return error instanceof Error && /UNIQUE constraint failed:\s*revisions\.page_id,\s*revisions\.revision/iu.test(error.message);
}

async function generateShortCode(env: Env): Promise<string> {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const random = new Uint8Array(6);
    crypto.getRandomValues(random);
    const code = Array.from(random, (value) => SHORT_ALPHABET[value % SHORT_ALPHABET.length]).join("");
    const existing = await env.DB.prepare("SELECT 1 FROM pages WHERE short_code = ?").bind(code).first();
    if (!existing) return code;
  }
  throw new HttpError(503, "Could not allocate a short URL", "short_code_exhausted");
}

export function toPageResult(page: PageRow, env: Env): PageResult {
  return {
    name: page.name,
    id: page.id,
    revision: page.current_revision,
    url: `https://${env.DASHBOARD_HOST}/p/${page.short_code}/`,
    pinned: Boolean(page.pinned),
    createdAt: page.created_at,
    updatedAt: page.updated_at,
    revisionCount: page.revision_count,
  };
}

export async function createPage(env: Env, payload: UploadPayload): Promise<PageResult> {
  const id = crypto.randomUUID();
  const shortCode = await generateShortCode(env);
  const revision = 1;
  const now = new Date().toISOString();
  const revisionId = crypto.randomUUID();
  const storageKey = revisionId;
  const keys = await putUpload(env, id, revision, storageKey, payload);

  try {
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO pages (id, short_code, name, pinned, deleting, current_revision, created_at, updated_at)
         VALUES (?, ?, ?, 0, 0, 1, ?, ?)`,
      ).bind(id, shortCode, payload.name, now, now),
      env.DB.prepare(
        `INSERT INTO revisions
           (id, page_id, revision, manifest_json, file_count, total_bytes, restored_from, storage_key, created_at)
         VALUES (?, ?, 1, ?, ?, ?, NULL, ?, ?)`,
      ).bind(revisionId, id, JSON.stringify(payload.manifest), payload.manifest.length, payload.totalBytes, storageKey, now),
    ]);
  } catch (error) {
    await deleteKeys(env.CONTENT, keys);
    throw error;
  }

  return toPageResult(
    { id, short_code: shortCode, name: payload.name!, pinned: 0, deleting: 0, current_revision: 1, created_at: now, updated_at: now },
    env,
  );
}

export async function getPageById(env: Env, id: string, includeDeleting = false): Promise<PageRow> {
  const page = await env.DB.prepare("SELECT * FROM pages WHERE id = ?").bind(id).first<PageRow>();
  if (!page || (!includeDeleting && page.deleting)) throw new HttpError(404, "Page not found", "page_not_found");
  return page;
}

export async function getPageByShortCode(env: Env, code: string): Promise<PageRow> {
  const page = await env.DB.prepare("SELECT * FROM pages WHERE short_code = ? COLLATE NOCASE AND deleting = 0")
    .bind(code)
    .first<PageRow>();
  if (!page) throw new HttpError(404, "Page not found", "page_not_found");
  return page;
}

export async function updatePage(env: Env, id: string, payload: UploadPayload): Promise<PageResult> {
  for (let attempt = 0; attempt < MAX_REVISION_ATTEMPTS; attempt += 1) {
    const page = await getPageById(env, id);
    const revision = page.current_revision + 1;
    const revisionId = crypto.randomUUID();
    const storageKey = revisionId;
    const now = new Date().toISOString();
    const nextName = payload.name ?? page.name;
    const keys = await putUpload(env, id, revision, storageKey, payload);

    try {
      const results = await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO revisions
             (id, page_id, revision, manifest_json, file_count, total_bytes, restored_from, storage_key, created_at)
           SELECT ?, ?, ?, ?, ?, ?, NULL, ?, ?
            WHERE EXISTS (
              SELECT 1 FROM pages WHERE id = ? AND current_revision = ? AND deleting = 0
            )`,
        ).bind(
          revisionId,
          id,
          revision,
          JSON.stringify(payload.manifest),
          payload.manifest.length,
          payload.totalBytes,
          storageKey,
          now,
          id,
          page.current_revision,
        ),
        env.DB.prepare(
          `UPDATE pages
              SET name = ?, current_revision = ?, updated_at = ?
            WHERE id = ? AND current_revision = ? AND deleting = 0`,
        ).bind(nextName, revision, now, id, page.current_revision),
      ]);
      if (results[0].meta.changes === 1 && results[1].meta.changes === 1) {
        return toPageResult({ ...page, name: nextName, current_revision: revision, updated_at: now }, env);
      }
      await deleteKeys(env.CONTENT, keys);
      if (!(await shouldRetryRevision(env, id, revision))) {
        throw new HttpError(409, "The page changed during this update", "revision_conflict");
      }
    } catch (error) {
      await deleteKeys(env.CONTENT, keys);
      if (isRevisionConstraint(error) && await shouldRetryRevision(env, id, revision)) {
        if (attempt + 1 < MAX_REVISION_ATTEMPTS) continue;
        throw new HttpError(409, "The page is receiving too many concurrent updates", "revision_conflict");
      }
      throw error;
    }
  }
  throw new HttpError(409, "The page is receiving too many concurrent updates", "revision_conflict");
}

export async function listPages(env: Env): Promise<PageResult[]> {
  const result = await env.DB.prepare(
    `SELECT p.*, COUNT(r.id) AS revision_count
       FROM pages p
       LEFT JOIN revisions r ON r.page_id = p.id
      WHERE p.deleting = 0
      GROUP BY p.id
      ORDER BY p.updated_at DESC`,
  ).all<PageRow>();
  return result.results.map((page) => toPageResult(page, env));
}

export async function listRevisions(env: Env, id: string): Promise<RevisionRow[]> {
  await getPageById(env, id);
  const result = await env.DB.prepare(
    `SELECT id, page_id, revision, manifest_json, file_count, total_bytes, restored_from, storage_key, created_at
       FROM revisions WHERE page_id = ? ORDER BY revision DESC`,
  )
    .bind(id)
    .all<RevisionRow>();
  return result.results;
}

export async function setPinned(env: Env, id: string, pinned: boolean): Promise<PageResult> {
  const page = await getPageById(env, id);
  const now = new Date().toISOString();
  const result = await env.DB.prepare("UPDATE pages SET pinned = ?, updated_at = ? WHERE id = ? AND deleting = 0")
    .bind(pinned ? 1 : 0, now, id)
    .run();
  if (!result.meta.changes) throw new HttpError(404, "Page not found", "page_not_found");
  return toPageResult({ ...page, pinned: pinned ? 1 : 0, updated_at: now }, env);
}

export async function restoreRevision(env: Env, id: string, sourceRevision: number): Promise<PageResult> {
  await getPageById(env, id);
  const source = await env.DB.prepare("SELECT * FROM revisions WHERE page_id = ? AND revision = ?")
    .bind(id, sourceRevision)
    .first<RevisionRow>();
  if (!source) throw new HttpError(404, "Revision not found", "revision_not_found");

  const manifest = JSON.parse(source.manifest_json) as ManifestEntry[];
  const sourceStorageKey = revisionStorageKey(source);
  for (let attempt = 0; attempt < MAX_REVISION_ATTEMPTS; attempt += 1) {
    const page = await getPageById(env, id);
    const revision = page.current_revision + 1;
    const revisionId = crypto.randomUUID();
    const storageKey = revisionId;
    const copiedKeys: string[] = [];
    try {
      for (const entry of manifest) {
        const sourceObject = await env.CONTENT.get(objectKey(id, sourceStorageKey, entry.path));
        if (!sourceObject) throw new HttpError(500, `Revision asset is missing: ${entry.path}`, "missing_revision_asset");
        const targetKey = objectKey(id, storageKey, entry.path);
        await env.CONTENT.put(targetKey, sourceObject.body, {
          httpMetadata: { contentType: entry.contentType },
          customMetadata: { pageId: id, revision: String(revision), storageKey, path: entry.path },
        });
        copiedKeys.push(targetKey);
      }

      const now = new Date().toISOString();
      const results = await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO revisions
             (id, page_id, revision, manifest_json, file_count, total_bytes, restored_from, storage_key, created_at)
           SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
            WHERE EXISTS (
              SELECT 1 FROM pages WHERE id = ? AND current_revision = ? AND deleting = 0
            )`,
        ).bind(
          revisionId,
          id,
          revision,
          source.manifest_json,
          source.file_count,
          source.total_bytes,
          sourceRevision,
          storageKey,
          now,
          id,
          page.current_revision,
        ),
        env.DB.prepare(
          `UPDATE pages SET current_revision = ?, updated_at = ?
            WHERE id = ? AND current_revision = ? AND deleting = 0`,
        ).bind(revision, now, id, page.current_revision),
      ]);
      if (results[0].meta.changes === 1 && results[1].meta.changes === 1) {
        return toPageResult({ ...page, current_revision: revision, updated_at: now }, env);
      }
      await deleteKeys(env.CONTENT, copiedKeys);
      if (!(await shouldRetryRevision(env, id, revision))) {
        throw new HttpError(409, "The page changed during this restore", "revision_conflict");
      }
    } catch (error) {
      await deleteKeys(env.CONTENT, copiedKeys);
      if (isRevisionConstraint(error) && await shouldRetryRevision(env, id, revision)) {
        if (attempt + 1 < MAX_REVISION_ATTEMPTS) continue;
        throw new HttpError(409, "The page is receiving too many concurrent updates", "revision_conflict");
      }
      throw error;
    }
  }
  throw new HttpError(409, "The page is receiving too many concurrent updates", "revision_conflict");
}

async function deletePrefix(bucket: R2Bucket, prefix: string): Promise<void> {
  let cursor: string | undefined;
  do {
    const listed = await bucket.list({ prefix, cursor });
    if (listed.objects.length) await bucket.delete(listed.objects.map((object) => object.key));
    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);
}

export async function deletePage(env: Env, id: string): Promise<PageResult> {
  const page = await getPageById(env, id, true);
  await env.DB.prepare("UPDATE pages SET deleting = 1, updated_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), id)
    .run();
  await deletePrefix(env.CONTENT, `pages/${id}/`);
  await env.DB.prepare("DELETE FROM pages WHERE id = ? AND deleting = 1").bind(id).run();
  return toPageResult(page, env);
}

export async function getRevision(env: Env, pageId: string, revision: number): Promise<RevisionRow> {
  const row = await env.DB.prepare("SELECT * FROM revisions WHERE page_id = ? AND revision = ?")
    .bind(pageId, revision)
    .first<RevisionRow>();
  if (!row) throw new HttpError(404, "Revision not found", "revision_not_found");
  return row;
}

export async function getPageObject(env: Env, page: PageRow, path: string): Promise<R2ObjectBody> {
  return getRevisionObject(env, page.id, page.current_revision, path);
}

export async function getRevisionObject(
  env: Env,
  pageId: string,
  revisionNumber: number,
  path: string,
): Promise<R2ObjectBody> {
  const revision = await getRevision(env, pageId, revisionNumber);
  const manifest = JSON.parse(revision.manifest_json) as ManifestEntry[];
  const entry = manifest.find((item) => item.path === path);
  if (!entry) throw new HttpError(404, "Asset not found", "asset_not_found");
  const object = await env.CONTENT.get(objectKey(pageId, revisionStorageKey(revision), entry.path));
  if (!object) throw new HttpError(404, "Asset not found", "asset_not_found");
  return object;
}
