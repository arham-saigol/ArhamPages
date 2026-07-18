---
name: arham-pages
description: Create and publish private browser-based artifacts with Arham Pages. Use whenever a user asks for HTML, an HTML report or plan, a dashboard, visualization, interactive page, or a similar browser artifact. Publish the result and return its hosted URL and ID unless the user explicitly requests a local-only file or says not to publish. Also use for pulling, updating, listing, or deleting existing Pages.
---

# Arham Pages

Build finished browser artifacts in a temporary working directory, validate them, and publish them with the `pages` CLI. Return the hosted URL and permanent Pages ID.

## Decide whether to publish

Publish by default. A request for HTML, a report, plan, dashboard, visualization, interactive page, or a similar browser artifact implies publishing through Pages.

Keep the result local only when the user explicitly asks for a local file, says not to publish, or says local-only. In that case, still create it in an OS temporary directory rather than the active repository. Return the temporary path and state that you did not publish it.

## Decide the visual direction

A Pages theme is an optional visual-system reference: a specimen sheet for color, type, spacing, density, surfaces, controls, data styling, code presentation, motion, and accessibility. Derive the artifact's information architecture, layout, component hierarchy, and interaction model from its purpose.

Choose one of two branches after identifying the artifact's purpose and content:

- **Theme-backed artifact**: use a Pages theme when a coherent reading or data-display system helps present the material. Reports, implementation plans, research briefs, documentation, and data dashboards fit this branch.
- **Bespoke artifact**: create a visual system from the product brief, brand, or supplied reference when the design itself is under evaluation. Landing-page prototypes, app screens, product flows, UI component prototypes, and design-system specimens fit this branch.

Examples:

- An implementation plan can use Linear for compact hierarchy, restrained surfaces, and status treatments. Its phases and dependencies determine the page structure.
- A research report can use Paper or Notion for reading rhythm and typography. Its evidence and conclusions determine the sections.
- An operations dashboard can use Pi or Raycast when dense status and command-like controls suit the task. Its metrics and operator actions determine the grid.
- For a SaaS landing-page prototype, build the visual system from its audience, positioning, and brand.
- For a date-picker prototype, design the visual system around its states, calendar geometry, and interaction feedback.

Honor an explicit theme request. Apply the user's visual reference, brand system, typography request, or design direction across the artifact. With no user direction, choose the branch that fits the artifact.

Pages provides five theme references for the theme-backed branch:

- **Pi**: high-contrast technical material and dense data. Read [references/pi.html](references/pi.html).
- **Paper**: reports and reading-heavy artifacts that benefit from a warm light canvas. Read [references/paper.html](references/paper.html).
- **Linear**: structured product, engineering, and planning material. Read [references/linear.html](references/linear.html).
- **Notion**: documents, knowledge bases, and editorial material. Read [references/notion.html](references/notion.html).
- **Raycast**: command-oriented tools, shortcuts, and compact operational views. Read [references/raycast.html](references/raycast.html).

Read the reference selected for the artifact. Build the artifact structure on a blank page, with a content-specific masthead, sections, grids, and component order. Borrow the visual relationships that serve the content. A theme can contribute type and color alone, or it can contribute surfaces and controls. Add new tokens, components, layouts, and interaction patterns when the artifact needs them. Keep one theme as the visual foundation unless the user requests a hybrid.

## Choose the operation and name

For a new page, use `pages publish`. Give the page a clear title of two to five words that identifies its subject or purpose at a glance. Use the same title for the HTML `<title>` and the Pages name. Preserve a user-supplied title when it meets this rule; shorten it without changing its meaning when needed. Skip marketing names and descriptions.

For an existing Pages ID, pull the current revision before editing:

```bash
pages pull <id> --json
```

The command returns the current name, ID, revision, URL, file count, and a fresh OS temporary path containing `index.html` and all nested assets. Work in that returned path. This workflow does not depend on files from an earlier conversation or machine.

Preserve the existing page name during a normal update by omitting `--name`. Pass `--name "<replacement>"` only when:

- the user explicitly requests a different name; or
- the revision changes the subject or purpose enough that the current name no longer describes the page accurately.

Use the current name returned by `pages pull` when deciding whether the second rule applies.

## List or delete existing pages

List the user's Pages with:

```bash
pages list --json
```

Parse the JSON array. Report each page's name, ID, revision, and URL.

Delete a page with its permanent Pages ID. Run `pages list --json` and resolve the supplied ID, name, or URL to one record. Ask for the permanent ID when no record matches or several records match. Verify the record's name, ID, and URL against the request, then run:

```bash
pages delete <id> --json
```

Parse the JSON response. Report its name, ID, and URL, and state that Pages cannot recover the deleted page.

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

- `<!doctype html>`, the chosen page title in `<title>`, and `<meta name="viewport" content="width=device-width, initial-scale=1">`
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

Publish a new page:

```bash
pages publish <temporary-html-file-or-folder> --name "<short title>" --json
```

Update an existing page while preserving its name:

```bash
pages update <id> <pulled-temporary-folder> --json
```

Add `--name "<replacement>"` only under the two naming conditions above.

Parse the JSON response. Report the hosted `url`, permanent `id`, name, and revision. Do not return only a local path after a successful publish. If the CLI reports an invalid or revoked token, run `pages login` and retry once.
