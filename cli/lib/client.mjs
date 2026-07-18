import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { saveCredentials } from "./credentials.mjs";

const base64url = (value) => Buffer.from(value).toString("base64url");
const REQUEST_TIMEOUT_MS = 30_000;

function requestSignal(signal) {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export function openBrowser(
  url,
  { platform = process.platform, spawnProcess = spawn, stderr = process.stderr } = {},
) {
  const command = platform === "win32" ? "rundll32.exe" : platform === "darwin" ? "open" : "xdg-open";
  const args = platform === "win32" ? ["url.dll,FileProtocolHandler", url] : [url];
  return new Promise((resolve) => {
    let child;
    const manualFallback = () => stderr.write(`Open this URL to authorize Pages:\n${url}\n`);
    try {
      child = spawnProcess(command, args, { detached: true, stdio: "ignore", windowsHide: true });
    } catch {
      manualFallback();
      resolve(false);
      return;
    }
    child.once("error", () => {
      manualFallback();
      resolve(false);
    });
    child.once("spawn", () => {
      child.once("exit", (code) => {
        if (code && code !== 0) manualFallback();
      });
      child.unref();
      resolve(true);
    });
  });
}

function waitForCallback(server, expectedState) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      server.close();
      reject(new Error("Login timed out"));
    }, 5 * 60 * 1000);
    server.on("request", (request, response) => {
      const url = new URL(request.url, "http://127.0.0.1");
      if (url.pathname !== "/callback") {
        response.writeHead(404).end("Not found");
        return;
      }
      const code = url.searchParams.get("code");
      const state = url.searchParams.get("state");
      if (state !== expectedState) {
        response.writeHead(400, { "content-type": "text/plain; charset=utf-8" }).end("Login state did not match. Return to the terminal and try again.");
        return;
      }
      const authorizationError = url.searchParams.get("error");
      if (authorizationError || !code) {
        const message = url.searchParams.get("error_description") || (authorizationError ? "Authorization was denied" : "Login callback did not include an authorization code");
        response.writeHead(400, { "content-type": "text/plain; charset=utf-8" }).end(message);
        clearTimeout(timer);
        server.close();
        reject(new Error(message));
        return;
      }
      response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      response.end("<!doctype html><meta charset=utf-8><title>Pages CLI authorized</title><style>body{background:#0d1319;color:#d5dce2;font:18px Georgia,serif;display:grid;place-items:center;min-height:100vh;margin:0}main{border:1px solid #3a4651;padding:28px;max-width:440px}h1{font-weight:400}</style><main><h1>Pages CLI authorized</h1><p>You can close this tab and return to the terminal.</p></main>");
      clearTimeout(timer);
      server.close();
      resolve(code);
    });
  });
}

export async function login(baseUrl = process.env.PAGES_BASE_URL || "https://pages.arham.im") {
  const verifier = base64url(randomBytes(32));
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const state = base64url(randomBytes(24));
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  const redirectUri = `http://127.0.0.1:${address.port}/callback`;
  const authorize = new URL("/_pages/auth/authorize", baseUrl);
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("challenge", challenge);
  authorize.searchParams.set("redirect_uri", redirectUri);
  await openBrowser(authorize.toString());
  const code = await waitForCallback(server, state);
  const response = await fetch(new URL("/_pages/api/auth/token", baseUrl), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code, verifier, redirectUri }),
    signal: requestSignal(),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error?.message || `Login failed with HTTP ${response.status}`);
  if (![data?.token, data?.tokenId, data?.scope].every((value) => typeof value === "string" && value.trim())) {
    throw new Error("Login failed because the server returned incomplete authorization details");
  }
  await saveCredentials({ token: data.token, baseUrl });
  return { tokenId: data.tokenId, scope: data.scope, baseUrl };
}

export async function requestRaw(path, { token, baseUrl }, options = {}) {
  const headers = new Headers(options.headers);
  headers.set("authorization", `Bearer ${token}`);
  const response = await fetch(new URL(path, baseUrl), { ...options, headers, signal: requestSignal(options.signal) });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const error = new Error(data?.error?.message || `Pages returned HTTP ${response.status}`);
    error.code = data?.error?.code;
    throw error;
  }
  return response;
}

export async function requestApi(path, credentials, options = {}) {
  const response = await requestRaw(path, credentials, options);
  const data = await response.json().catch(() => null);
  if (data === null) throw new Error("Pages returned an invalid JSON response");
  return data;
}
