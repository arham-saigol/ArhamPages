# Arham Pages

Arham Pages publishes generated HTML to private short paths such as `pages.arham.im/p/7K2M9Q/`. A Cloudflare Worker handles the dashboard, publishing API, and hosted page paths. D1 stores page records, immutable revision manifests, login grants, and hashed publishing tokens. A private R2 bucket stores page files and the shared fonts.

The repository contains:

- `src/`: Worker routes, Access validation, dashboard, revision logic, and R2 delivery
- `cli/`: globally installable `pages` CLI
- `migrations/`: D1 schema
- `.agents/skills/arham-pages/`: Agent Skill, validator, and Pi, Paper, Linear, Notion, and Raycast HTML style references
- `fonts/`: source Plantin MT Pro and Commit Mono files uploaded to the private R2 bucket
- `tests/`: Worker-runtime integration tests and CLI source tests

## Prerequisites

You need a Cloudflare account with the `arham.im` zone, Node.js 20 or newer, and a Cloudflare Zero Trust organization. The commands below use Wrangler, which this project installs as a development dependency.

## 1. Install and test

```sh
npm install
npm run check
```

The Worker tests run inside Cloudflare's local Workers runtime with D1 and R2 bindings. They exercise signed Cloudflare Access assertions, browser login, token exchange, single-page and folder publishing, nested assets, shared fonts, wildcard viewing, concurrent immutable updates, listing, pinning, CSRF rejection, revision restore, retryable deletion failures, token revocation, and authentication failures.

## 2. Create D1 and R2

Authenticate Wrangler and create the two resources:

```sh
npx wrangler login
npx wrangler d1 create arham-pages
npx wrangler r2 bucket create arham-pages-content
```

Create the ignored production configuration, then replace its placeholders with the values for your Cloudflare account:

```sh
cp wrangler.example.jsonc wrangler.jsonc
```

Copy the D1 `database_id` into `wrangler.jsonc`, replacing the all-zero placeholder. The checked-in example remains safe to share; `wrangler.jsonc` is intentionally ignored so production IDs and authentication settings are not committed as a deployable template.

R2 buckets start private. Keep this bucket detached from R2 custom domains and disable the development URL:

```sh
npx wrangler r2 bucket dev-url disable arham-pages-content --force
```

The Worker reads R2 through its binding. Do not enable `r2.dev` or attach an R2 custom domain.

## 3. Configure routing and DNS

The configured `wrangler.jsonc` creates `pages.arham.im` as the Worker's exact custom domain. Cloudflare creates and manages the required DNS record and certificate for that hostname. Hosted pages stay under `/p/<short-code>/`, so the deployment does not need wildcard DNS, wildcard Worker routes, or a multi-level wildcard certificate.

## 4. Configure Cloudflare Access

Create two self-hosted Access applications. The more specific API path application lets the CLI reach the Worker, which then enforces its scoped publishing token.

| Application domain | Policy | Purpose |
| --- | --- | --- |
| `pages.arham.im/*` | Allow only your exact email | Dashboard, login approval, hosted pages, assets, and fonts |
| `pages.arham.im/_pages/api/*` | Bypass, Include Everyone | Narrow machine endpoint; the Worker requires a publishing token except for one-time PKCE exchange |

Scope the Bypass application to `/_pages/api/*`; do not bypass the dashboard, authorization page, hosted page paths, or font routes. Access protects the entire hostname, including `/p/*`, and the Worker validates the same Access audience for both dashboard and hosted page requests.

Copy the audience tag from the restricted application. Update these values in `wrangler.jsonc`:

```json
{
  "OWNER_EMAIL": "your@email.example",
  "TEAM_DOMAIN": "https://your-team.cloudflareaccess.com",
  "ACCESS_AUD_DASHBOARD": "dashboard-application-audience-tag"
}
```

The Worker validates each `Cf-Access-Jwt-Assertion` signature, issuer, audience, and email. Cloudflare Access remains the outer gate, while the Worker rejects requests that reach it without a valid assertion.

## 5. Apply the schema, upload fonts, and deploy

```sh
npm run db:migrate:remote
npm run fonts:remote
npx wrangler deploy
```

The font script uploads the original files under `system/fonts/` in private R2. The dashboard and hosted pages serve them through `/_pages/fonts/*`. Generated pages should use root-relative font URLs so each request remains same-origin.

## 6. Install the CLI

```sh
npm install -g ./cli
pages login
```

`pages login` generates a PKCE verifier, starts a temporary loopback callback on `127.0.0.1`, and opens the Access-protected approval page. The Worker issues a one-time code and returns a scoped `pages:read pages:write` token after the CLI proves possession of the verifier. The CLI never receives a Cloudflare API token, Access service token, R2 key, or D1 credential.

On Windows, the CLI encrypts the token with current-user DPAPI. On macOS it uses Keychain without placing the token in process arguments. On Linux it requires Secret Service through `secret-tool`. If you deliberately accept plaintext storage on a machine without Secret Service, set `PAGES_ALLOW_PLAINTEXT_CREDENTIALS=1` before login; the CLI will then use a mode `0600` credentials file. The dashboard lists active publishing tokens under **Tokens** and can revoke one at once. D1 stores only a SHA-256 token hash and the last six characters for identification.

Use the CLI:

```sh
pages publish ./report.html --name "Systems report"
pages publish ./site-folder --name "Release notes" --json
pages pull 09b34e77-cd8b-40b7-8c85-dce5b38941a1 --json
pages update 09b34e77-cd8b-40b7-8c85-dce5b38941a1 ./site-folder --json
pages update 09b34e77-cd8b-40b7-8c85-dce5b38941a1 ./site-folder --name "New exact name"
pages list --json
pages delete 09b34e77-cd8b-40b7-8c85-dce5b38941a1 --json
```

A single HTML file becomes `index.html`. A folder must contain `index.html` at its root; the CLI preserves nested asset paths. It rejects symbolic links, common credential filenames, common secret patterns, more than 500 files, files over 10 MiB, and uploads over 25 MiB.

Hosted folders support both prefix-relative references such as `assets/site.css` and origin-root references such as `/assets/site.css` or `/`. For an origin-root request coming from `/p/<code>/...`, the Worker issues a private, non-cacheable redirect to the same path beneath that page's prefix. The final prefixed URL ensures dependent CSS, module, and media requests remain associated with the correct artifact. Reserved `/_pages/*` URLs continue to address Pages system resources directly.

`pages pull <id>` downloads the current immutable revision through the authenticated Worker API into a new directory under the operating system's temporary directory. It preserves nested assets and returns the page name, ID, revision, URL, file count, and temporary path. Edit that directory, then pass it to `pages update`; no original local source folder is required.

New publishes receive a UUID page ID and a collision-checked six-character path code. Updates keep the ID, name, and URL. Each update writes to a unique R2 prefix before atomically claiming its D1 revision number; concurrent updates retry without sharing or deleting one another's objects. Restoring an old revision copies it into another immutable revision and moves the page pointer to that copy. Deletion marks a page unavailable first, retains its metadata while R2 cleanup is retryable, and removes the D1 record only after object deletion succeeds.

## 7. Install the Agent Skill

```sh
npm run skill:install
```

The installer copies the skill to `~/.agents/skills/arham-pages`, a global location supported by Pi and Agent Skills-compatible tools. Codex can also use the project copy in `.agents/skills/arham-pages`. Install to another skill directory with:

```sh
npm run skill:install -- --target /absolute/path/to/skills/arham-pages
```

The skill triggers for HTML, reports, plans, dashboards, visualizations, interactive pages, and similar browser artifacts. It publishes by default unless the user requests a local-only result. Pi, Paper, Linear, Notion, and Raycast provide optional visual systems for content and data artifacts. Product and component prototypes use a visual system derived from their own brief or brand. Existing page edits start with `pages pull`, stay in an OS temporary directory, preserve the current name during normal updates, and can rename a revision when the user requests it or the old name no longer describes the content.

## Local development

Copy `.dev.vars.example` to `.dev.vars`, set your local email, and run:

```sh
npm run db:migrate:local
npm run fonts:local
npm run dev
```

With `LOCAL_AUTH_BYPASS=true`, `http://127.0.0.1:8787` treats the loopback browser as the configured owner. Tests send `x-pages-local-user` against production-shaped URLs, so they still verify email rejection and protected page paths. Never deploy with `LOCAL_AUTH_BYPASS=true`.

To run the CLI against local development:

```sh
PAGES_BASE_URL=http://127.0.0.1:8787 pages login
```

Use the dashboard or the integration test suite to inspect hosted path behavior locally. Production URLs use the same Access-protected custom domain as the dashboard.

## Security boundaries

- R2 has no public URL. Only the Worker binding reads objects.
- Dashboard and hosted page requests require a verified Access JWT for the configured email.
- Publishing endpoints accept revocable application tokens with fixed read and write scope.
- Login codes expire after five minutes, bind to the loopback redirect URI, use PKCE S256, and work once.
- Hosted content runs on the dashboard origin and is trusted code. Arham Pages does not sanitize or sandbox uploaded HTML.
- Hosted responses prevent framing, object embedding, cross-origin referrer leakage, browser indexing, and access to sensitive device capabilities without restricting ordinary HTML, CSS, JavaScript, or folder assets.
- HTML and assets use private, revalidated responses so an update appears at the permanent URL without stale shared caching.

Cloudflare references: [Worker custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/), [Access application paths](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/), [Access JWT validation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/), [private R2 buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/), and [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/).
