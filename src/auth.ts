import { createRemoteJWKSet, jwtVerify } from "jose";
import type { Env } from "./types";
import { HttpError } from "./types";

const jwksByTeam = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return base64Url(new Uint8Array(digest));
}

export function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

export function randomOpaque(bytes = 32): string {
  const value = new Uint8Array(bytes);
  crypto.getRandomValues(value);
  return base64Url(value);
}

function configured(value: string, label: string): string {
  if (!value || value.startsWith("REPLACE_WITH_")) {
    throw new HttpError(503, `${label} is not configured`, "configuration_error");
  }
  return value;
}

function configuredOwnerEmail(env: Env): string {
  return configured(env.OWNER_EMAIL, "OWNER_EMAIL").toLowerCase();
}

export async function requireAccessIdentity(
  request: Request,
  env: Env,
  audience: string,
): Promise<string> {
  const expectedEmail = configuredOwnerEmail(env);
  if (env.LOCAL_AUTH_BYPASS === "true") {
    const localEmail = request.headers.get("x-pages-local-user")?.trim().toLowerCase() || expectedEmail;
    if (localEmail !== expectedEmail) throw new HttpError(403, "This account cannot access Pages", "access_denied");
    return localEmail;
  }

  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) throw new HttpError(403, "Cloudflare Access authentication is required", "access_denied");

  const teamDomain = configured(env.TEAM_DOMAIN, "TEAM_DOMAIN").replace(/\/$/u, "");
  const expectedAudience = configured(audience, "Cloudflare Access audience");
  let jwks = jwksByTeam.get(teamDomain);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${teamDomain}/cdn-cgi/access/certs`));
    jwksByTeam.set(teamDomain, jwks);
  }

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: teamDomain,
      audience: expectedAudience,
    });
    const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
    if (email !== expectedEmail) throw new HttpError(403, "This account cannot access Pages", "access_denied");
    return email;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(403, "Cloudflare Access token validation failed", "access_denied");
  }
}

export async function requirePublishingToken(request: Request, env: Env): Promise<string> {
  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(pgs_[A-Za-z0-9_-]{20,})$/u);
  if (!match) throw new HttpError(401, "A publishing token is required", "invalid_token");

  const tokenHash = await sha256(match[1]);
  const ownerEmail = configuredOwnerEmail(env);
  const row = await env.DB.prepare(
    `SELECT id, owner_email, scope
       FROM publishing_tokens
      WHERE token_hash = ? AND owner_email = ? AND revoked_at IS NULL`,
  )
    .bind(tokenHash, ownerEmail)
    .first<{ id: string; owner_email: string; scope: string }>();

  if (!row) throw new HttpError(401, "The publishing token is invalid or revoked", "invalid_token");
  if (!row.scope.split(" ").includes("pages:write")) {
    throw new HttpError(403, "The publishing token lacks pages:write scope", "insufficient_scope");
  }

  await env.DB.prepare("UPDATE publishing_tokens SET last_used_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), row.id)
    .run();
  return row.owner_email;
}

export function validateLoopbackRedirect(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(400, "The CLI callback URL is invalid", "invalid_redirect_uri");
  }
  const validHost = url.hostname === "127.0.0.1" || url.hostname === "[::1]";
  const port = Number(url.port);
  if (
    url.protocol !== "http:" ||
    !validHost ||
    !Number.isInteger(port) ||
    port < 1024 ||
    port > 65535 ||
    url.pathname !== "/callback" ||
    url.username ||
    url.password
  ) {
    throw new HttpError(400, "The CLI callback must use an explicit loopback port and /callback", "invalid_redirect_uri");
  }
  url.search = "";
  url.hash = "";
  return url;
}

export function validatePkceChallenge(value: string): string {
  if (!/^[A-Za-z0-9_-]{43}$/u.test(value)) {
    throw new HttpError(400, "The PKCE challenge is invalid", "invalid_request");
  }
  return value;
}

export function validateState(value: string): string {
  if (!/^[A-Za-z0-9_-]{24,128}$/u.test(value)) {
    throw new HttpError(400, "The login state is invalid", "invalid_request");
  }
  return value;
}
