---
name: arham-pages
description: Create and publish private browser-based artifacts with Arham Pages. Use whenever a user asks for HTML, an HTML report or plan, a dashboard, visualization, interactive page, or a similar browser artifact. Publish the result and return its hosted URL and ID unless the user explicitly requests a local-only file or says not to publish. Also use for pulling, updating, listing, or deleting existing Pages.
---

# Arham Pages

Build finished browser artifacts in a temporary working directory, validate them, and publish them with the `pages` CLI. Return the hosted URL and permanent Pages ID.

## Decide whether to publish

Publish by default. A request for HTML, a report, plan, dashboard, visualization, interactive page, or a similar browser artifact implies publishing through Pages.

Keep the result local only when the user explicitly asks for a local file, says not to publish, or says local-only. In that case, still create it in an OS temporary directory rather than the active repository. Return the temporary path and state that you did not publish it.

## Choose a theme

Pages provides four visual directions:

- **Dark**: the default. Read [references/dark.html](references/dark.html).
- **Light**: use only when the user requests Light or light mode. Read [references/light.html](references/light.html).
- **Linear**: use only when the user requests the Linear theme or Linear as the visual direction. It uses cool near-black layers, strong sans hierarchy, compact controls, hairline edges, and restrained accent color. Read [references/linear.html](references/linear.html).
- **Notion**: use only when the user requests the Notion theme or Notion as the visual direction. It uses Notion dark mode: warm graphite layers, system sans, compact controls, small radii, quiet rules, and blue action color. Read [references/notion.html](references/notion.html).

Resolve the theme before designing. Follow an explicit theme request. Use Dark when the user names no theme. Read the one matching reference; do not blend themes unless the user asks for a hybrid.

Choose the artifact structure from its content and the user's goal. A theme controls color, type, spacing, density, widths, surfaces, controls, data styling, code presentation, motion, and accessibility. It does not supply information architecture or a layout. A user-supplied visual reference, typography request, or design direction can replace the selected theme across the full visual system.

## Choose the operation and name

For a new page, use `pages publish`. Use the user's exact title or topic as the name. If the user supplied neither, use the document's accurate `<title>`. Do not invent a marketing name or add a description.

For an existing Pages ID, pull the current revision before editing:

```bash
pages pull <id> --json
```

The command returns the current name, ID, revision, URL, file count, and a fresh OS temporary path containing `index.html` and all nested assets. Work in that returned path. This workflow does not depend on files from an earlier conversation or machine.

Preserve the existing page name during a normal update by omitting `--name`. Pass `--name "<replacement>"` only when:

- the user explicitly requests a different name; or
- the revision changes the subject or purpose enough that the current name no longer describes the page accurately.

Use the current name returned by `pages pull` when deciding whether the second rule applies.

## Work outside the repository

Create each new artifact in a unique directory under the operating system's temporary directory. Do not create generated HTML or assets inside the active repository, project folder, or its hidden subdirectories. Use the platform's secure temporary-directory facility rather than a hard-coded path.

Keep every file for a folder-based artifact under that temporary root. Reject paths that escape it. After a successful publish or update, remove only the temporary directory created for this artifact. Keep a local-only artifact so the user can open it.

## Typography

Use the Pages fonts when the chosen direction calls for them:

```css
@font-face {
  font-family: "Plantin Pages";
  src: url("/_pages/fonts/PlantinMTProRg.TTF") format("truetype");
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: "Commit Pages";
  src: url("/_pages/fonts/CommitMono-400-Regular.otf") format("opentype");
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}
```

Matching files under `/_pages/fonts/` provide Plantin styles at 300, 400, 600, and 700 and Commit Mono at 400 and 700. Put Georgia or Times New Roman after Plantin and SFMono-Regular, Consolas, or Liberation Mono after Commit Mono. Keep font URLs same-origin and root-relative. Do not copy fonts into the artifact or embed them as base64.

Use a different type system when the theme or user direction calls for one. Apply that choice to every type role.

## Build and validate

Create one self-contained `.html` file or a folder with `index.html` and nested local assets. Include:

- `<!doctype html>`, a useful `<title>`, and `<meta name="viewport" content="width=device-width, initial-scale=1">`
- semantic landmarks and a logical heading order
- visible keyboard focus, labeled controls, sufficient contrast, and reduced-motion handling
- flexible widths, wrapping text, fluid media, and breakpoints that work at 390, 768, and 1280 CSS pixels

Avoid horizontal page scrolling at those widths. Tables may scroll inside a labeled container. Do not set a fixed minimum page width.

Run the bundled validator from the skill directory before publishing:

```bash
node scripts/validate-html.mjs <temporary-html-file-or-folder>
```

Fix each error. Review warnings against the chosen design. Search the full temporary source folder for secrets, private keys, credentials, `.env` files, and bearer tokens. The CLI repeats this scan and refuses common secret patterns.

## Publish or update

The CLI needs a one-time browser login:

```bash
pages login
```

Publish a new page:

```bash
pages publish <temporary-html-file-or-folder> --name "<accurate name>" --json
```

Update an existing page while preserving its name:

```bash
pages update <id> <pulled-temporary-folder> --json
```

Add `--name "<replacement>"` only under the two naming conditions above.

Parse the JSON response. Report the hosted `url`, permanent `id`, name, and revision. Do not return only a local path after a successful publish. If the CLI reports an invalid or revoked token, run `pages login` and retry once.
