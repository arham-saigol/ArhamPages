import { createHash, randomBytes } from "node:crypto";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { describe, expect, it, vi } from "vitest";
import { env } from "cloudflare:workers";
import worker from "../src/index";
import { parseUpload, toPageResult } from "../src/storage";
import type { Env } from "../src/types";

const ownerHeaders = { "x-pages-local-user": "arham@example.com" };
const dashboardMutationHeaders = {
  ...ownerHeaders,
  "content-type": "application/json",
  origin: "https://pages.arham.im",
};
const testEnv = env as unknown as Env;

function run(url: string, init: RequestInit = {}) {
  return worker.fetch(new Request(url, init), testEnv);
}

async function login(): Promise<{ token: string; tokenId: string }> {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = randomBytes(24).toString("base64url");
  const redirectUri = "http://127.0.0.1:49612/callback";
  const authorize = new URL("https://pages.arham.im/_pages/auth/authorize");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("challenge", challenge);
  authorize.searchParams.set("redirect_uri", redirectUri);

  const screen = await run(authorize.toString(), { headers: ownerHeaders });
  expect(screen.status).toBe(200);
  expect(screen.headers.get("referrer-policy")).toBe("origin");
  expect(screen.headers.get("content-security-policy")).toContain("form-action 'self' http://127.0.0.1:49612");
  expect(await screen.text()).toContain("Authorize the Pages CLI");

  const form = new FormData();
  form.set("state", state);
  form.set("challenge", challenge);
  form.set("redirect_uri", redirectUri);
  const approved = await run("https://pages.arham.im/_pages/auth/authorize", {
    method: "POST",
    headers: { ...ownerHeaders, origin: "https://pages.arham.im" },
    body: form,
  });
  expect(approved.status).toBe(302);
  const callback = new URL(approved.headers.get("location")!);
  expect(callback.searchParams.get("state")).toBe(state);
  const code = callback.searchParams.get("code")!;

  const exchanged = await run("https://pages.arham.im/_pages/api/auth/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, verifier, redirectUri }),
  });
  expect(exchanged.status).toBe(201);
  const data = await exchanged.json<{ token: string; tokenId: string }>();
  expect(data.token).toMatch(/^pgs_/u);

  const reused = await run("https://pages.arham.im/_pages/api/auth/token", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, verifier, redirectUri }),
  });
  expect(reused.status).toBe(400);
  return data;
}

function uploadForm(name: string | undefined, html: string, css: string): FormData {
  const form = new FormData();
  if (name !== undefined) form.set("name", name);
  form.append("file", new File([html], "index.html", { type: "text/html" }));
  form.append("file", new File([css], "assets/site.css", { type: "text/css" }));
  return form;
}

async function revisionAsset(pageId: string, revision: number, path: string): Promise<R2ObjectBody | null> {
  const row = await testEnv.DB.prepare("SELECT storage_key FROM revisions WHERE page_id = ? AND revision = ?")
    .bind(pageId, revision)
    .first<{ storage_key: string }>();
  return row ? testEnv.CONTENT.get(`pages/${pageId}/revisions/${row.storage_key}/${path}`) : null;
}

describe("page URLs", () => {
  it("uses the dashboard host accepted by hosted-page routing", () => {
    const result = toPageResult(
      {
        id: "page-id",
        short_code: "ABC234",
        name: "Host routing test",
        pinned: 0,
        deleting: 0,
        current_revision: 1,
        created_at: "2026-07-18T00:00:00.000Z",
        updated_at: "2026-07-18T00:00:00.000Z",
      },
      { ...testEnv, BASE_DOMAIN: "legacy.example.com", DASHBOARD_HOST: "pages.example.com" },
    );

    expect(result.url).toBe("https://pages.example.com/p/ABC234/");
  });
});

describe("Cloudflare Access validation", () => {
  it("accepts only signed assertions with the configured audience and email", async () => {
    const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
    const jwk = await exportJWK(publicKey);
    Object.assign(jwk, { alg: "RS256", kid: "access-test-key", use: "sig" });
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === "https://test.cloudflareaccess.com/cdn-cgi/access/certs") {
        return Response.json({ keys: [jwk] });
      }
      throw new Error(`Unexpected fetch in Access test: ${url}`);
    });

    const assertion = (email: string, audience: string) => new SignJWT({ email })
      .setProtectedHeader({ alg: "RS256", kid: "access-test-key" })
      .setIssuer("https://test.cloudflareaccess.com")
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(privateKey);
    const productionEnv = { ...testEnv, LOCAL_AUTH_BYPASS: "false" };

    try {
      const accepted = await worker.fetch(new Request("https://pages.arham.im/", {
        headers: { "cf-access-jwt-assertion": await assertion("arham@example.com", "dashboard-audience") },
      }), productionEnv);
      expect(accepted.status).toBe(200);
      expect(accepted.headers.get("content-security-policy")).toContain("form-action 'self'");
      expect(accepted.headers.get("content-security-policy")).not.toContain("127.0.0.1");
      expect(await accepted.text()).toContain('href="/cdn-cgi/access/logout"');

      const wrongAudience = await worker.fetch(new Request("https://pages.arham.im/", {
        headers: { "cf-access-jwt-assertion": await assertion("arham@example.com", "other-audience") },
      }), productionEnv);
      expect(wrongAudience.status).toBe(403);

      const wrongEmail = await worker.fetch(new Request("https://pages.arham.im/", {
        headers: { "cf-access-jwt-assertion": await assertion("other@example.com", "dashboard-audience") },
      }), productionEnv);
      expect(wrongEmail.status).toBe(403);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("request body limits", () => {
  it("caps streamed JSON without relying on Content-Length", async () => {
    const request = new Request("https://pages.arham.im/_pages/api/auth/token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ padding: "x".repeat(64 * 1024) }),
    });
    expect(request.headers.get("content-length")).toBeNull();
    const response = await worker.fetch(request, testEnv);
    expect(response.status).toBe(413);
  });

  it("caps the complete multipart body before parsing non-file fields", async () => {
    const boundary = "pages-test-boundary";
    const body = `--${boundary}\r\nContent-Disposition: form-data; name="name"\r\n\r\n${"x".repeat(26 * 1024 * 1024)}\r\n--${boundary}--\r\n`;
    const request = new Request("https://pages.arham.im/_pages/api/pages", {
      method: "POST",
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      body,
    });
    await expect(parseUpload(request, true)).rejects.toMatchObject({ status: 413, code: "request_too_large" });
  });
});

describe("Arham Pages lifecycle", () => {
  it("validates auth and completes publish, view, update, list, restore, and delete", async () => {
    const denied = await worker.fetch(
      new Request("https://pages.arham.im/"),
      { ...testEnv, LOCAL_AUTH_BYPASS: "false" },
    );
    expect(denied.status).toBe(403);
    const wrongUser = await run("https://pages.arham.im/", { headers: { "x-pages-local-user": "other@example.com" } });
    expect(wrongUser.status).toBe(403);
    const dashboardAsset = await run("https://pages.arham.im/_pages/dashboard.js", { headers: ownerHeaders });
    expect(dashboardAsset.status).toBe(200);
    expect(dashboardAsset.headers.get("cache-control")).toBe("private, no-store");

    const { token, tokenId } = await login();
    const bearer = { authorization: `Bearer ${token}` };
    const previousOwner = await worker.fetch(new Request("https://pages.arham.im/_pages/api/pages", { headers: bearer }), {
      ...testEnv,
      OWNER_EMAIL: "replacement@example.com",
    });
    expect(previousOwner.status).toBe(401);
    const htmlV1 = '<!doctype html><html><head><link rel="stylesheet" href="assets/site.css"><style>@font-face{font-family:Commit;src:url("/_pages/fonts/CommitMono-400-Regular.otf")}</style></head><body>Revision one</body></html>';
    const cssV1 = "body{color:#d5dce2;background:#0d1319}";
    const published = await run("https://pages.arham.im/_pages/api/pages", {
      method: "POST",
      headers: bearer,
      body: uploadForm("Systems report", htmlV1, cssV1),
    });
    expect(published.status).toBe(201);
    const first = (await published.json<{ page: { id: string; name: string; revision: number; url: string } }>()).page;
    expect(first.name).toBe("Systems report");
    expect(first.revision).toBe(1);
    expect(first.id).toMatch(/^[0-9a-f-]{36}$/u);
    expect(first.url).toMatch(/^https:\/\/pages\.arham\.im\/p\/[A-Z0-9]{6}\/$/u);

    const canonical = await run(first.url.slice(0, -1), { headers: ownerHeaders });
    expect(canonical.status).toBe(308);
    expect(canonical.headers.get("location")).toBe(first.url);

    const pageRoot = await run(first.url, { headers: ownerHeaders });
    expect(pageRoot.status).toBe(200);
    expect(pageRoot.headers.get("x-pages-revision")).toBe("1");
    expect(pageRoot.headers.get("content-security-policy")).toBe("frame-ancestors 'none'; object-src 'none'");
    expect(pageRoot.headers.get("permissions-policy")).toContain("camera=()");
    expect(pageRoot.headers.get("referrer-policy")).toBe("same-origin");
    expect(pageRoot.headers.get("x-robots-tag")).toBe("noindex, nofollow, noarchive");
    expect(await pageRoot.text()).toContain("Revision one");
    const nested = await run(`${first.url}assets/site.css`, { headers: ownerHeaders });
    expect(nested.status).toBe(200);
    expect(await nested.text()).toBe(cssV1);

    const rootRelative = await run("https://pages.arham.im/assets/site.css?theme=dark", {
      headers: { ...ownerHeaders, referer: first.url },
    });
    expect(rootRelative.status).toBe(307);
    expect(rootRelative.headers.get("location")).toBe(`${first.url}assets/site.css?theme=dark`);
    expect(rootRelative.headers.get("cache-control")).toBe("private, no-store");
    expect(rootRelative.headers.get("vary")).toBe("Referer");
    expect(await (await run(rootRelative.headers.get("location")!, { headers: ownerHeaders })).text()).toBe(cssV1);

    const rootLink = await run("https://pages.arham.im/", {
      headers: { ...ownerHeaders, referer: `${first.url}reports/current/` },
    });
    expect(rootLink.status).toBe(307);
    expect(rootLink.headers.get("location")).toBe(first.url);

    const crossOriginReferrer = await run("https://pages.arham.im/assets/site.css", {
      headers: { ...ownerHeaders, referer: "https://evil.example/p/ABC234/" },
    });
    expect(crossOriginReferrer.status).toBe(404);

    const missingReferrer = await run("https://pages.arham.im/assets/site.css", { headers: ownerHeaders });
    expect(missingReferrer.status).toBe(404);
    expect((await run("https://ABC234.pages.arham.im/", { headers: ownerHeaders })).status).toBe(404);

    await testEnv.CONTENT.put("system/fonts/CommitMono-400-Regular.otf", "font-data", {
      httpMetadata: { contentType: "font/otf" },
    });
    const font = await run("https://pages.arham.im/_pages/fonts/CommitMono-400-Regular.otf", {
      headers: { ...ownerHeaders, referer: first.url },
    });
    expect(font.status).toBe(200);
    expect(font.headers.get("content-type")).toBe("font/otf");
    expect(new TextDecoder().decode(await font.arrayBuffer())).toBe("font-data");

    const htmlV2 = "<!doctype html><html><body>Revision two</body></html>";
    const updated = await run(`https://pages.arham.im/_pages/api/pages/${first.id}`, {
      method: "PUT",
      headers: bearer,
      body: uploadForm(undefined, htmlV2, "body{color:white}"),
    });
    expect(updated.status).toBe(200);
    const second = (await updated.json<{ page: { name: string; revision: number; url: string } }>()).page;
    expect(second.name).toBe(first.name);
    expect(second.url).toBe(first.url);
    expect(second.revision).toBe(2);

    expect(await (await revisionAsset(first.id, 1, "index.html"))!.text()).toContain("Revision one");
    expect(await (await revisionAsset(first.id, 2, "index.html"))!.text()).toContain("Revision two");

    const pullManifest = await run(`https://pages.arham.im/_pages/api/pages/${first.id}`, { headers: bearer });
    expect(pullManifest.status).toBe(200);
    const pullData = await pullManifest.json<{
      page: { id: string; name: string; revision: number; url: string };
      files: Array<{ path: string; size: number }>;
    }>();
    expect(pullData.page).toMatchObject({ id: first.id, name: first.name, revision: 2, url: first.url });
    expect(pullData.files.map((file) => file.path)).toEqual(["assets/site.css", "index.html"]);
    const pulledAsset = await run(`https://pages.arham.im/_pages/api/pages/${first.id}/files/assets/site.css?revision=2`, { headers: bearer });
    expect(pulledAsset.status).toBe(200);
    expect(pulledAsset.headers.get("x-pages-revision")).toBe("2");
    expect(await pulledAsset.text()).toBe("body{color:white}");
    expect((await run(`https://pages.arham.im/_pages/api/pages/${first.id}/files/index.html?revision=2`)).status).toBe(401);
    expect((await run(`https://pages.arham.im/_pages/api/pages/${first.id}/files/index.html`, { headers: bearer })).status).toBe(400);

    const listed = await run("https://pages.arham.im/_pages/api/pages", { headers: bearer });
    const pages = (await listed.json<{ pages: Array<{ id: string; revision: number }> }>()).pages;
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatchObject({ id: first.id, revision: 2 });

    const pinned = await run(`https://pages.arham.im/_pages/dashboard/pages/${first.id}`, {
      method: "PATCH",
      headers: dashboardMutationHeaders,
      body: JSON.stringify({ pinned: true }),
    });
    expect((await pinned.json<{ page: { pinned: boolean } }>()).page.pinned).toBe(true);
    const revisionResponse = await run(`https://pages.arham.im/_pages/dashboard/pages/${first.id}/revisions`, { headers: ownerHeaders });
    const revisions = (await revisionResponse.json<{ revisions: Array<{ revision: number }> }>()).revisions;
    expect(revisions.map((revision) => revision.revision)).toEqual([2, 1]);

    const forgedRestore = await run(`https://pages.arham.im/_pages/dashboard/pages/${first.id}/revisions/1/restore`, {
      method: "POST",
      headers: { ...ownerHeaders, "content-type": "application/x-www-form-urlencoded", origin: "https://evil.example" },
      body: "restore=true",
    });
    expect(forgedRestore.status).toBe(403);

    const restored = await run(`https://pages.arham.im/_pages/dashboard/pages/${first.id}/revisions/1/restore`, {
      method: "POST",
      headers: dashboardMutationHeaders,
      body: "{}",
    });
    expect((await restored.json<{ page: { revision: number } }>()).page.revision).toBe(3);
    const restoredView = await run(first.url, { headers: ownerHeaders });
    expect(restoredView.headers.get("x-pages-revision")).toBe("3");
    expect(await restoredView.text()).toContain("Revision one");

    let waitingUpdates = 0;
    let releaseUpdates!: () => void;
    const updateBarrier = new Promise<void>((resolve) => { releaseUpdates = resolve; });
    const raceContent = new Proxy(testEnv.CONTENT, {
      get(target, property) {
        if (property === "put") {
          return async (...parameters: Parameters<R2Bucket["put"]>) => {
            const result = await target.put(...parameters);
            if (String(parameters[0]).endsWith("/index.html")) {
              waitingUpdates += 1;
              if (waitingUpdates === 2) releaseUpdates();
              await updateBarrier;
            }
            return result;
          };
        }
        const value = Reflect.get(target, property);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const raceEnv = { ...testEnv, CONTENT: raceContent };
    const concurrent = await Promise.all([
      worker.fetch(new Request(`https://pages.arham.im/_pages/api/pages/${first.id}`, {
        method: "PUT",
        headers: bearer,
        body: uploadForm(undefined, "<!doctype html><body>Concurrent alpha</body>", "body{color:orange}"),
      }), raceEnv),
      worker.fetch(new Request(`https://pages.arham.im/_pages/api/pages/${first.id}`, {
        method: "PUT",
        headers: bearer,
        body: uploadForm(undefined, "<!doctype html><body>Concurrent beta</body>", "body{color:blue}"),
      }), raceEnv),
    ]);
    expect(concurrent.map((response) => response.status)).toEqual([200, 200]);
    const concurrentRevisions = await testEnv.DB.prepare(
      "SELECT revision, storage_key FROM revisions WHERE page_id = ? AND revision IN (4, 5) ORDER BY revision",
    ).bind(first.id).all<{ revision: number; storage_key: string }>();
    expect(concurrentRevisions.results).toHaveLength(2);
    expect(new Set(concurrentRevisions.results.map((row) => row.storage_key)).size).toBe(2);
    const concurrentBodies = await Promise.all(concurrentRevisions.results.map(async (row) =>
      (await testEnv.CONTENT.get(`pages/${first.id}/revisions/${row.storage_key}/index.html`))!.text()));
    expect(concurrentBodies.sort()).toEqual([
      "<!doctype html><body>Concurrent alpha</body>",
      "<!doctype html><body>Concurrent beta</body>",
    ]);

    let waitingRestores = 0;
    let releaseRestores!: () => void;
    const restoreBarrier = new Promise<void>((resolve) => { releaseRestores = resolve; });
    const restoreRaceContent = new Proxy(testEnv.CONTENT, {
      get(target, property) {
        if (property === "put") {
          return async (...parameters: Parameters<R2Bucket["put"]>) => {
            const result = await target.put(...parameters);
            if (String(parameters[0]).endsWith("/index.html")) {
              waitingRestores += 1;
              if (waitingRestores === 2) releaseRestores();
              await restoreBarrier;
            }
            return result;
          };
        }
        const value = Reflect.get(target, property);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const restoreRaceEnv = { ...testEnv, CONTENT: restoreRaceContent };
    const concurrentRestores = await Promise.all([
      worker.fetch(new Request(`https://pages.arham.im/_pages/dashboard/pages/${first.id}/revisions/1/restore`, {
        method: "POST",
        headers: dashboardMutationHeaders,
        body: "{}",
      }), restoreRaceEnv),
      worker.fetch(new Request(`https://pages.arham.im/_pages/dashboard/pages/${first.id}/revisions/1/restore`, {
        method: "POST",
        headers: dashboardMutationHeaders,
        body: "{}",
      }), restoreRaceEnv),
    ]);
    expect(concurrentRestores.map((response) => response.status)).toEqual([200, 200]);
    const restoredRows = await testEnv.DB.prepare(
      "SELECT revision, storage_key FROM revisions WHERE page_id = ? AND revision IN (6, 7) ORDER BY revision",
    ).bind(first.id).all<{ revision: number; storage_key: string }>();
    expect(new Set(restoredRows.results.map((row) => row.storage_key)).size).toBe(2);
    for (const row of restoredRows.results) {
      expect(await (await testEnv.CONTENT.get(`pages/${first.id}/revisions/${row.storage_key}/index.html`))!.text())
        .toContain("Revision one");
    }

    const tokens = await run("https://pages.arham.im/_pages/dashboard/tokens", { headers: ownerHeaders });
    expect((await tokens.json<{ tokens: Array<{ id: string }> }>()).tokens[0].id).toBe(tokenId);

    let failDeleteList = true;
    const failingContent = new Proxy(testEnv.CONTENT, {
      get(target, property) {
        if (property === "list") {
          return (...parameters: Parameters<R2Bucket["list"]>) => {
            if (failDeleteList) {
              failDeleteList = false;
              throw new Error("Injected R2 listing failure");
            }
            return target.list(...parameters);
          };
        }
        const value = Reflect.get(target, property);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const failedDelete = await worker.fetch(new Request(`https://pages.arham.im/_pages/api/pages/${first.id}`, {
      method: "DELETE",
      headers: bearer,
    }), { ...testEnv, CONTENT: failingContent });
    expect(failedDelete.status).toBe(500);
    expect(await testEnv.DB.prepare("SELECT deleting FROM pages WHERE id = ?").bind(first.id).first("deleting")).toBe(1);
    expect((await run(first.url, { headers: ownerHeaders })).status).toBe(404);

    const deleted = await run(`https://pages.arham.im/_pages/api/pages/${first.id}`, { method: "DELETE", headers: bearer });
    expect(deleted.status).toBe(200);
    expect((await testEnv.CONTENT.list({ prefix: `pages/${first.id}/` })).objects).toHaveLength(0);
    expect((await run(first.url, { headers: ownerHeaders })).status).toBe(404);

    const revoked = await run(`https://pages.arham.im/_pages/dashboard/tokens/${tokenId}`, {
      method: "DELETE",
      headers: dashboardMutationHeaders,
    });
    expect(revoked.status).toBe(200);
    expect((await run("https://pages.arham.im/_pages/api/pages", { headers: bearer })).status).toBe(401);
  });
});
