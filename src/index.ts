import { randomOpaque, requireAccessIdentity, requirePublishingToken, sha256, validateLoopbackRedirect, validatePkceChallenge, validateState } from "./auth";
import { authorizeHtml, dashboardHtml, dashboardScript, htmlError } from "./dashboard";
import { readBoundedBody } from "./request";
import {
  createPage,
  deletePage,
  getPageById,
  getPageByShortCode,
  getPageObject,
  getRevision,
  getRevisionObject,
  listPages,
  listRevisions,
  parseUpload,
  restoreRevision,
  setPinned,
  toPageResult,
  updatePage,
} from "./storage";
import type { Env, ManifestEntry } from "./types";
import { HttpError } from "./types";

const FONT_FILES = new Set([
  "CommitMono-400-Italic.otf",
  "CommitMono-400-Regular.otf",
  "CommitMono-700-Italic.otf",
  "CommitMono-700-Regular.otf",
  "PlantinMTProBold.TTF",
  "PlantinMTProBoldIt.TTF",
  "PlantinMTProCnBd.TTF",
  "PlantinMTProLight.TTF",
  "PlantinMTProLightIt.TTF",
  "PlantinMTProRg.TTF",
  "PlantinMTProRgIt.TTF",
  "PlantinMTProSemiBdIt.TTF",
  "PlantinMTProSmBd.TTF",
]);

const JSON_HEADERS = {
  "cache-control": "no-store",
  "content-type": "application/json; charset=utf-8",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function pageHeaders(contentType = "text/html; charset=utf-8", formAction = "'self'"): Headers {
  return new Headers({
    "cache-control": "no-store",
    "content-security-policy": `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action ${formAction}`,
    "content-type": contentType,
    // Chrome derives the Origin header for native form posts from this policy.
    // `no-referrer` produces `Origin: null`, which breaks the CSRF check below.
    "referrer-policy": "origin",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
  });
}

async function readJson<T>(request: Request): Promise<T> {
  const body = await readBoundedBody(request, 64 * 1024, "The JSON request is too large");
  try {
    return JSON.parse(new TextDecoder().decode(body)) as T;
  } catch {
    throw new HttpError(400, "The request body is not valid JSON", "invalid_json");
  }
}

function routeMatch(pathname: string, pattern: RegExp): RegExpMatchArray | null {
  return pathname.match(pattern);
}

function requireDashboardOrigin(request: Request, env: Env): void {
  if (request.method === "GET" || request.method === "HEAD") return;
  const requestUrl = new URL(request.url);
  const expectedOrigin = env.LOCAL_AUTH_BYPASS === "true"
    ? requestUrl.origin
    : `https://${env.DASHBOARD_HOST}`;
  if (request.headers.get("origin") !== expectedOrigin) {
    throw new HttpError(403, "The dashboard request origin is invalid", "invalid_origin");
  }
}

async function authorizeGet(request: Request, env: Env): Promise<Response> {
  const email = await requireAccessIdentity(request, env, env.ACCESS_AUD_DASHBOARD);
  const url = new URL(request.url);
  const state = validateState(url.searchParams.get("state") ?? "");
  const challenge = validatePkceChallenge(url.searchParams.get("challenge") ?? "");
  const redirectUri = validateLoopbackRedirect(url.searchParams.get("redirect_uri") ?? "").toString();
  const headers = pageHeaders(
    "text/html; charset=utf-8",
    `'self' ${new URL(redirectUri).origin}`,
  );
  return new Response(authorizeHtml({ state, challenge, redirectUri, email }), { headers });
}

async function authorizePost(request: Request, env: Env): Promise<Response> {
  const email = await requireAccessIdentity(request, env, env.ACCESS_AUD_DASHBOARD);
  requireDashboardOrigin(request, env);

  const form = await request.formData();
  const state = validateState(String(form.get("state") ?? ""));
  const challenge = validatePkceChallenge(String(form.get("challenge") ?? ""));
  const redirectUri = validateLoopbackRedirect(String(form.get("redirect_uri") ?? "")).toString();
  const code = `pac_${randomOpaque(32)}`;
  const now = new Date();
  const expires = new Date(now.getTime() + 5 * 60 * 1000);

  await env.DB.batch([
    env.DB.prepare("DELETE FROM auth_codes WHERE expires_at < ? OR consumed_at IS NOT NULL").bind(now.toISOString()),
    env.DB.prepare(
      `INSERT INTO auth_codes (code_hash, code_challenge, redirect_uri, owner_email, expires_at, consumed_at, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, ?)`,
    ).bind(await sha256(code), challenge, redirectUri, email, expires.toISOString(), now.toISOString()),
  ]);

  const callback = new URL(redirectUri);
  callback.searchParams.set("code", code);
  callback.searchParams.set("state", state);
  return Response.redirect(callback.toString(), 302);
}

async function exchangeToken(request: Request, env: Env): Promise<Response> {
  const body = await readJson<{ code?: string; verifier?: string; redirectUri?: string }>(request);
  const code = body.code ?? "";
  const verifier = body.verifier ?? "";
  if (!/^pac_[A-Za-z0-9_-]{40,}$/u.test(code) || !/^[A-Za-z0-9._~-]{43,128}$/u.test(verifier)) {
    throw new HttpError(400, "The authorization code or verifier is invalid", "invalid_grant");
  }
  const redirectUri = validateLoopbackRedirect(body.redirectUri ?? "").toString();
  const codeHash = await sha256(code);
  const row = await env.DB.prepare(
    `SELECT code_challenge, redirect_uri, owner_email, expires_at, consumed_at
       FROM auth_codes WHERE code_hash = ?`,
  )
    .bind(codeHash)
    .first<{ code_challenge: string; redirect_uri: string; owner_email: string; expires_at: string; consumed_at: string | null }>();
  if (
    !row ||
    row.consumed_at ||
    row.redirect_uri !== redirectUri ||
    new Date(row.expires_at).getTime() <= Date.now() ||
    (await sha256(verifier)) !== row.code_challenge
  ) {
    throw new HttpError(400, "The authorization grant is invalid or expired", "invalid_grant");
  }

  const consumedAt = new Date().toISOString();
  const consumed = await env.DB.prepare(
    "UPDATE auth_codes SET consumed_at = ? WHERE code_hash = ? AND consumed_at IS NULL",
  )
    .bind(consumedAt, codeHash)
    .run();
  if (!consumed.meta.changes) throw new HttpError(400, "The authorization grant was already used", "invalid_grant");

  const rawToken = `pgs_${randomOpaque(32)}`;
  const tokenId = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO publishing_tokens (id, token_hash, token_hint, owner_email, scope, created_at, last_used_at, revoked_at)
     VALUES (?, ?, ?, ?, 'pages:read pages:write', ?, NULL, NULL)`,
  )
    .bind(tokenId, await sha256(rawToken), rawToken.slice(-6), row.owner_email, consumedAt)
    .run();

  return json({ token: rawToken, tokenId, scope: "pages:read pages:write" }, 201);
}

async function handlePublishingApi(request: Request, env: Env, url: URL): Promise<Response> {
  if (url.pathname === "/_pages/api/auth/token" && request.method === "POST") {
    return exchangeToken(request, env);
  }
  await requirePublishingToken(request, env);

  if (url.pathname === "/_pages/api/pages" && request.method === "GET") {
    return json({ pages: await listPages(env) });
  }
  if (url.pathname === "/_pages/api/pages" && request.method === "POST") {
    const page = await createPage(env, await parseUpload(request, true));
    return json({ page }, 201);
  }
  const fileMatch = routeMatch(url.pathname, /^\/_pages\/api\/pages\/([^/]+)\/files\/(.+)$/u);
  if (fileMatch && request.method === "GET") {
    const page = await getPageById(env, decodeURIComponent(fileMatch[1]));
    const revisionNumber = Number(url.searchParams.get("revision"));
    if (!Number.isSafeInteger(revisionNumber) || revisionNumber < 1) {
      throw new HttpError(400, "A valid revision is required", "invalid_revision");
    }
    const path = requestedAssetPath(`/${fileMatch[2]}`);
    const object = await getRevisionObject(env, page.id, revisionNumber, path);
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("cache-control", "no-store");
    headers.set("etag", object.httpEtag);
    headers.set("x-content-type-options", "nosniff");
    headers.set("x-pages-id", page.id);
    headers.set("x-pages-revision", String(revisionNumber));
    return new Response(object.body, { headers });
  }
  const match = routeMatch(url.pathname, /^\/_pages\/api\/pages\/([^/]+)$/u);
  if (match && request.method === "GET") {
    const page = await getPageById(env, decodeURIComponent(match[1]));
    const revision = await getRevision(env, page.id, page.current_revision);
    return json({
      page: toPageResult(page, env),
      files: JSON.parse(revision.manifest_json) as ManifestEntry[],
    });
  }
  if (match && request.method === "PUT") {
    const page = await updatePage(env, decodeURIComponent(match[1]), await parseUpload(request, false));
    return json({ page });
  }
  if (match && request.method === "DELETE") {
    const deleted = await deletePage(env, decodeURIComponent(match[1]));
    return json({ deleted });
  }
  throw new HttpError(404, "API route not found", "route_not_found");
}

async function handleDashboard(request: Request, env: Env, url: URL): Promise<Response> {
  requireDashboardOrigin(request, env);
  if (url.pathname === "/" && request.method === "GET") {
    return new Response(dashboardHtml(), { headers: pageHeaders() });
  }
  if (url.pathname === "/_pages/dashboard.js" && request.method === "GET") {
    const headers = pageHeaders("text/javascript; charset=utf-8");
    headers.set("cache-control", "private, max-age=300");
    return new Response(dashboardScript, { headers });
  }
  if (url.pathname === "/_pages/dashboard/pages" && request.method === "GET") {
    return json({ pages: await listPages(env) });
  }
  if (url.pathname === "/_pages/dashboard/tokens" && request.method === "GET") {
    const rows = await env.DB.prepare(
      `SELECT id, token_hint, scope, created_at, last_used_at
         FROM publishing_tokens WHERE revoked_at IS NULL ORDER BY created_at DESC`,
    ).all<{ id: string; token_hint: string; scope: string; created_at: string; last_used_at: string | null }>();
    return json({
      tokens: rows.results.map((row) => ({
        id: row.id,
        hint: row.token_hint,
        scope: row.scope,
        createdAt: row.created_at,
        lastUsedAt: row.last_used_at,
      })),
    });
  }
  const tokenMatch = routeMatch(url.pathname, /^\/_pages\/dashboard\/tokens\/([^/]+)$/u);
  if (tokenMatch && request.method === "DELETE") {
    const result = await env.DB.prepare(
      "UPDATE publishing_tokens SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL",
    )
      .bind(new Date().toISOString(), decodeURIComponent(tokenMatch[1]))
      .run();
    if (!result.meta.changes) throw new HttpError(404, "Publishing token not found", "token_not_found");
    return json({ revoked: true });
  }

  const pageMatch = routeMatch(url.pathname, /^\/_pages\/dashboard\/pages\/([^/]+)$/u);
  if (pageMatch && request.method === "PATCH") {
    const body = await readJson<{ pinned?: unknown }>(request);
    if (typeof body.pinned !== "boolean") throw new HttpError(400, "pinned must be a boolean", "invalid_request");
    return json({ page: await setPinned(env, decodeURIComponent(pageMatch[1]), body.pinned) });
  }
  if (pageMatch && request.method === "DELETE") {
    return json({ deleted: await deletePage(env, decodeURIComponent(pageMatch[1])) });
  }
  const revisionListMatch = routeMatch(url.pathname, /^\/_pages\/dashboard\/pages\/([^/]+)\/revisions$/u);
  if (revisionListMatch && request.method === "GET") {
    const revisions = await listRevisions(env, decodeURIComponent(revisionListMatch[1]));
    return json({
      revisions: revisions.map((revision) => ({
        revision: revision.revision,
        fileCount: revision.file_count,
        totalBytes: revision.total_bytes,
        restoredFrom: revision.restored_from,
        createdAt: revision.created_at,
      })),
    });
  }
  const restoreMatch = routeMatch(
    url.pathname,
    /^\/_pages\/dashboard\/pages\/([^/]+)\/revisions\/(\d+)\/restore$/u,
  );
  if (restoreMatch && request.method === "POST") {
    await readJson<Record<string, never>>(request);
    return json({
      page: await restoreRevision(env, decodeURIComponent(restoreMatch[1]), Number(restoreMatch[2])),
    });
  }
  throw new HttpError(404, "Dashboard route not found", "route_not_found");
}

async function serveFont(request: Request, env: Env, filename: string): Promise<Response> {
  if (!FONT_FILES.has(filename)) throw new HttpError(404, "Font not found", "font_not_found");
  const object = await env.CONTENT.get(`system/fonts/${filename}`);
  if (!object) throw new HttpError(404, "Font not found", "font_not_found");
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("cache-control", "private, max-age=31536000, immutable");
  headers.set("etag", object.httpEtag);
  headers.set("x-content-type-options", "nosniff");
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}

function requestedAssetPath(pathname: string): string {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    throw new HttpError(400, "The asset path is invalid", "invalid_asset_path");
  }
  let path = decoded.replace(/^\/+/, "");
  if (!path || path.endsWith("/")) path += "index.html";
  const parts = path.split("/");
  if (parts.some((part) => !part || part === "." || part === "..") || parts[0].toLowerCase() === "_pages") {
    throw new HttpError(404, "Asset not found", "asset_not_found");
  }
  return parts.join("/");
}

async function handleHostedPage(request: Request, env: Env, shortCode: string, assetPath: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    throw new HttpError(405, "Hosted pages are read-only", "method_not_allowed");
  }
  const page = await getPageByShortCode(env, shortCode);
  const object = await getPageObject(env, page, requestedAssetPath(assetPath));
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("cache-control", "private, no-cache");
  headers.set("content-security-policy", "frame-ancestors 'none'; object-src 'none'");
  headers.set("etag", object.httpEtag);
  headers.set("permissions-policy", "camera=(), geolocation=(), microphone=(), payment=(), usb=()");
  // Same-origin referrers let the router recover the page prefix when an
  // artifact uses an origin-root URL such as `/assets/app.js`. Cross-origin
  // navigations still receive no referrer.
  headers.set("referrer-policy", "same-origin");
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-frame-options", "DENY");
  headers.set("x-pages-id", page.id);
  headers.set("x-pages-revision", String(page.current_revision));
  headers.set("x-robots-tag", "noindex, nofollow, noarchive");
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}

function hostedPagePath(pathname: string): { shortCode: string; assetPath: string; canonical: boolean } | null {
  const match = pathname.match(/^\/p\/([a-z0-9]{6})(?:\/(.*))?$/iu);
  if (!match) return null;
  return {
    shortCode: match[1],
    assetPath: match[2] ? `/${match[2]}` : "/",
    canonical: pathname.endsWith("/") || Boolean(match[2]),
  };
}

function rootRelativeArtifactRedirect(request: Request, requestUrl: URL): Response | null {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  if (requestUrl.pathname.startsWith("/_pages/")) return null;

  const referrer = request.headers.get("referer");
  if (!referrer) return null;

  let referrerUrl: URL;
  try {
    referrerUrl = new URL(referrer);
  } catch {
    return null;
  }
  if (referrerUrl.origin !== requestUrl.origin) return null;

  const hostedReferrer = hostedPagePath(referrerUrl.pathname);
  if (!hostedReferrer) return null;

  // Redirect instead of serving the object at the origin-root URL so CSS,
  // modules, and other dependent resources inherit the canonical page prefix.
  const destination = new URL(requestUrl);
  destination.pathname = `/p/${hostedReferrer.shortCode}${requestUrl.pathname}`;
  return new Response(null, {
    status: 307,
    headers: {
      "cache-control": "private, no-store",
      location: destination.toString(),
      vary: "Referer",
    },
  });
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const host = url.hostname.toLowerCase();
  const dashboardHost = env.DASHBOARD_HOST.toLowerCase();
  const localDashboard = env.LOCAL_AUTH_BYPASS === "true" && (host === "localhost" || host === "127.0.0.1");

  if (host === dashboardHost || localDashboard) {
    if (url.pathname.startsWith("/_pages/api/")) return handlePublishingApi(request, env, url);
    if (url.pathname === "/_pages/auth/authorize" && request.method === "GET") return authorizeGet(request, env);
    if (url.pathname === "/_pages/auth/authorize" && request.method === "POST") return authorizePost(request, env);
    await requireAccessIdentity(request, env, env.ACCESS_AUD_DASHBOARD);
    if ((request.method === "GET" || request.method === "HEAD") && url.pathname.startsWith("/_pages/fonts/")) {
      return serveFont(request, env, decodeURIComponent(url.pathname.slice("/_pages/fonts/".length)));
    }
    const hosted = hostedPagePath(url.pathname);
    if (hosted) {
      if (!hosted.canonical && (request.method === "GET" || request.method === "HEAD")) {
        url.pathname += "/";
        return Response.redirect(url.toString(), 308);
      }
      return handleHostedPage(request, env, hosted.shortCode, hosted.assetPath);
    }
    const artifactRedirect = rootRelativeArtifactRedirect(request, url);
    if (artifactRedirect) return artifactRedirect;
    return handleDashboard(request, env, url);
  }
  throw new HttpError(404, "Host not found", "host_not_found");
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await handle(request, env);
    } catch (error) {
      console.error(error instanceof Error ? error.message : error);
      const httpError = error instanceof HttpError ? error : new HttpError(500, "Internal server error", "internal_error");
      const url = new URL(request.url);
      if (url.pathname.startsWith("/_pages/api/") || url.pathname.startsWith("/_pages/dashboard/")) {
        return json({ error: { code: httpError.code, message: httpError.message } }, httpError.status);
      }
      return new Response(htmlError(httpError.status === 404 ? "Page not found" : "Request failed", httpError.message), {
        status: httpError.status,
        headers: pageHeaders(),
      });
    }
  },
} satisfies ExportedHandler<Env>;
