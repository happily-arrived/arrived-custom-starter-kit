# AGENTS.md

This file provides guidance to AI coding agents (Codex, Claude Code, and others) when working with
code in this repository. `CLAUDE.md` just imports this file (`@AGENTS.md`) — edit this one.

## Read the docs first

This repo pins **Next.js 16.2.6** and **React 19.2.4**. APIs, conventions, and file structure differ
from older Next. Before writing or modifying code that touches routing, caching, metadata, server
components, or server actions, read the relevant guide in `node_modules/next/dist/docs/` (Next ships
its full docs there; available after `npm install`). Heed deprecation notices.

## Commands

```bash
npm install
cp .env.example .env.local    # fill in HAPPILY_EVENT_ID before anything else
npm run api:types             # regenerate lib/happily/generated/schema.d.ts from the live OpenAPI schema
npm run dev                   # http://localhost:3000
npm run build
npm run start
npm run lint                  # bare `eslint` (flat config), not `next lint`
```

Env vars: only `HAPPILY_EVENT_ID` is required. The rest are optional overrides:
`HAPPILY_API_BASE_URL` (defaults to `https://app.happily.events` in code),
`HAPPILY_API_SCHEMA_URL` (used only by `api:types`; defaults to the schema URL derived from the
base URL), and `HAPPILY_EVENT_ENV` (`staging` | `prod`, defaults to `prod` — the published event;
anything else silently becomes `prod`). All are server-side only.

`npm run api:types` runs `scripts/generate-api-types.mjs`, which parses `.env.local` itself (no
dotenv dep), fetches `HAPPILY_API_SCHEMA_URL` (or derives it from `HAPPILY_API_BASE_URL` +
`/api/openapi.json` when unset), aliases `schema.definitions ??= schema.components.schemas`
(workaround for an upstream `$ref` quirk), and writes the generated file. Run it whenever the
upstream API changes. `lib/happily/generated/` is committed but effectively read-only —
regenerate, never hand-edit.

**There is no test runner in this repo.** Verify changes with `npm run lint` and `npm run build`.

## Rule: event data comes from the API — never override it

**Never hardcode or override any data the Arrived API provides.** This applies to new components
*and* existing ones. Customizing a component means changing how the data *looks*, never replacing
the data with literals. Content the API doesn't have may be added; content it has may not be
replaced.

- **Covered:** event name, dates, times, timezone, venue/location, descriptions and body copy,
  agenda items, speakers, hosts, sponsors, FAQs, images and logos, links and CTAs, registration
  form fields and options, capacity/active state, feature toggles, and page metadata/SEO. If it's in
  the event payload, render it from the payload.
- **Check the schema before writing a literal.** Search `lib/happily/generated/schema.d.ts` (and
  `lib/happily/types.ts`) for a matching field. If one exists, use it, even when the design wants
  different wording: content changes are made in Arrived, not in code.
- **Adding content the API doesn't have is allowed.** If the design calls for content with no API
  field (an extra tagline, a decorative illustration, a section the payload doesn't model), it may
  be added in the component. Get the actual content from the user or the design; never invent it.
- **No placeholder content.** When a field exists but is null or empty for this event, use the
  `components/helpers.ts` fallbacks or hide the element/section. Don't fill the gap with sample
  text, stock images, or made-up names; the content belongs in Arrived.
- **Existing hardcoded data is a bug.** If you touch a component and find a literal that duplicates
  an API field, wire it to the payload rather than editing the literal.
- **Colors and fonts are defaults, not data.** `event.styles` carries the theme set in Arrived:
  colors and border radius, which the layout applies as the nine `--event-*` vars, and fonts
  (`fontPrimary`/`fontSecondary`, not wired up yet; the starter ships Open Sans). The design may
  override them: use the design's own colors/fonts where it calls for them, and keep the
  `--event-*` vars everywhere it doesn't, so those parts still follow the Arrived settings. The vars are set as
  inline styles on `<body>`, so redefining `--event-*` in a stylesheet has no effect: apply the
  design's values directly (Tailwind classes, or your own CSS custom properties in
  `app/globals.css`).
- **What may be literal:** layout, spacing, typography scale, icons, decorative styling, the
  design's own colors and fonts, content the API doesn't model (see above), and generic UI chrome
  (e.g. a "Close" button's aria-label).

## Architecture

A single-event marketing/registration site. There is no database and no local content: env vars
select which Happily event to render, and the entire page is fetched server-side at request time.

**Data flow (one-way, server-only):**

`HAPPILY_*` env → `lib/happily/config.ts` (`getEventId` throws if unset; `getApiBaseUrl` defaults
to production; `getEventEnv` normalizes to `prod`) → `lib/happily/client.ts` (single
`openapi-fetch` client typed against generated `paths`) → `lib/happily/queries.ts` → async server
components in `app/(event)/` → presentational components in `components/`.

Inside a request, the env comes from `resolveEventEnv()` (preview-aware), not `getEventEnv()`
directly: the queries call it themselves when no `env` is passed, so layout, `generateMetadata`,
and page resolve the same env and Next dedupes the identical fetches.

**Preview mode.** `proxy.ts` at the repo root (Next 16 renamed `middleware` to `proxy`) is the only
place that interprets `?preview=true`/`?preview=false` and the `happily-preview` session cookie; it
translates them into an internal request header (constants in `lib/happily/preview.ts`, which must
stay free of runtime imports). Server code reads only the header, via `resolveEventEnv()` /
`isPreviewRequest()` in `config.ts` — never the URL or cookies. Preview requests render draft
(staging) data plus the `<PreviewBanner>` (kit chrome, no `--event-*` vars; its "Exit preview" link
is a plain `<a>` on purpose — a `<Link>` would soft-navigate and the layout, banner included, does
not re-render on soft navigations, and an anchor never prefetches the cookie-clearing URL).
Reading `headers()` makes every `(event)` route dynamic (`ƒ` in the build output) — expected.

**Analytics.** `app/(event)/layout.tsx` injects a `<script defer>` (native, not `next/script`)
pointing at `https://hx.happily.events` when `env === "prod"` **and** `event.analytics_id` is set —
never in preview or staging, so metrics only count real visits. Keep all analytics naming
vendor-neutral (host, comments, docs) — it's "analytics", nothing more specific.

**Social sharing.** The Share Event button on the confirmation page (`components/share-event.tsx`)
is gated by `event.display_settings.displayShareButton`. The shared URL and `og:url` both come from
`resolveShareUrl(event.public_url)` in `lib/happily/config.ts`: the request host is used only when
the API returns null, and it is never sent to the API. The link-preview tags in `generateMetadata`
come from `event.metadata.share_title`, `share_description` and `share_image_url` (null in staging,
so previews have no image there). The kit computes no share defaults: titles, descriptions and the
image are resolved by the API. UTMs and share intents live in `lib/happily/share-links.ts`.

`queries.ts` exports the three canonical entry points — reuse them rather than calling
`happilyClient` directly (the registration action is the one deliberate exception):

| Function | Endpoint | On missing |
| --- | --- | --- |
| `getPublicEvent` | `GET /api/public/{eventId}` | `notFound()` |
| `getPublicPhotos` | `GET /api/public/{eventId}/photos` | `notFound()` |
| `getPublicAttendees` | `GET /api/public/{eventId}/attendees` | returns `null` |

That asymmetry is load-bearing: the confirmation page renders with or without an attendee list.
Don't "normalize" it without checking callers.

**Layout vs. shell — don't conflate them.** `app/(event)/layout.tsx` is the Next.js layout: it
fetches the event, maps `event.styles` onto the nine `--event-*` CSS custom properties on `<body>`
(via `styleValue()` from `components/helpers.ts`, which supplies the fallbacks), derives
title/description/robots in `generateMetadata` from `event.metadata` and the Open Graph / Twitter
tags from its `share_*` fields (see "Social sharing"), and owns the analytics script gate and the
`<PreviewBanner>` (see above). Theming changes go here.
`components/event-shell.tsx` is a *presentational* wrapper rendered inside that layout: it owns
`Header`/`Footer` and builds the nav. Structural changes go there.

**Page composition** lives in `components/event-page.tsx`. Each section (about, agenda, speakers,
register, host, sponsors, faqs) renders only when its data or content is non-empty **and**
`event.display_settings.sections.<key>.display` isn't `false`; `visibleSections()` in
`components/helpers.ts` holds both checks, and the nav in `event-shell.tsx` reads the same result,
so a section and its nav link never disagree. Hiding `register` also hides the hero and nav CTAs.
Section visibility is not plan-gated: the API returns each flag as saved, so never check plans here,
and it still returns hidden sections' content (agenda sessions keep their speakers). Adding a section
means dropping a component into `components/` and rendering it from here. Conditional pages
(`confirmation`, `livestream`, `photos`) are sibling routes in the `(event)` group and call
`notFound()` themselves when their toggle is off.

**Adding or changing pages.** Most sites are a single page, but a design may add pages or rework
the existing ones. Put a new page in the `(event)` group (`app/(event)/<name>/page.tsx`) so it
inherits the layout: theme vars, metadata, preview mode, analytics and the shell. Fetch with
`getPublicEvent` (Next dedupes it with the layout's fetch), render through components in
`components/`, and follow the same data rule as everywhere else. If the page maps to a toggle, gate
it with `notFound()` like the existing conditional pages. Link it from the nav in
`components/event-shell.tsx`, which is hand-built, so new pages don't appear there on their own.
Keep `/confirmation` working: the registration form redirects there (`components/event-page.tsx`).

**Feature gating.** There is no central `event.features` object. Conditionals read straight off the
event payload: `event.photos_toggle`, `event.live_toggle`, `event.display_add_to_calendar`,
`event.display_settings.{buttonLinks,hideNavigation,sections,displayShareButton}`,
`event.content.displayAttendeesList`, plus sub-resource flags like `photo_gallery.enabled` and
`livestream.enabled`. Grep for these names when adding a gated section. `displayShareButton` is the
one `display_settings` flag that is off unless it is `=== true`: null or missing means hidden, the
opposite of the others (`?? true`).

**Registration.** `<RegistrationForm>` (`"use client"`) drives React 19's `useActionState` against
`submitRegistration` in `app/actions/register.ts`, bound with config first — signature is
`(config, prevState, formData)`. The form itself renders from `form.content.formSchema` +
`fieldOrder`, and handles `!form.is_active` / `form.at_capacity` client-side before ever submitting.
The action:
- accepts `firstName`/`first_name`, `lastName`/`last_name`, `email`/`emailAddress`/`email_address`
  interchangeably (`CORE_FIELD_KEYS`);
- folds every *other* `FormData` key into a custom `data` object, skipping keys starting with
  `$ACTION_` (Next.js internals) — so custom CMS fields flow through with no code change;
- `POST`s to `/api/events/{eventId}/register` and returns `{ ok, message }`, where `message` is the
  raw API error string. There is no error-code field on `RegistrationState`.

Only attendee data is sent; the API sends the confirmation email.

**Domain types.** Import event types from `lib/happily/types.ts` (`PublicEventData`, `PublicEvent`,
`PublicForm`, `PublicPhotoData`, `PublicAttendeesData`, `HappilyEnv`, `RegistrationFormType`), not
from `generated/schema`.

**Reuse before writing new utilities:**
- `components/helpers.ts` — `text`, `hasText`, `styleValue`, `heroImage`, `formatEventDate`,
  `eventDateRange`, `eventTimeRange`, `ordered`. Most event fields are nullable; these are the
  established fallback patterns.
- `lib/happily/calendar.ts` — Google / Outlook / Office365 / Yahoo URL builders, ICS generation and
  download. Use these before hand-rolling calendar logic.
- `lib/happily/share-links.ts` — share platforms, UTM tagging (`withShareUtm`), per-platform share
  intents (`buildShareLink`) and the scheme-less display URL (`displayShareUrl`).
- `lib/utils.ts` — `cn` (clsx + tailwind-merge) and `scrollToTargetAdjusted` (sticky-header-aware
  smooth scroll).

## Conventions and gotchas

- **Tailwind v4 with an explicit source list.** `app/globals.css` uses
  `@import "tailwindcss" source(none)` plus `@source "../app"` and `@source "../components"`. Classes
  in any *new* top-level directory are not scanned until you add an `@source` line for it.
- **Tailwind v4 native CSS-var syntax**: `bg-(--event-primary-bg)`, `text-(--event-base-text)` — not
  the older `bg-[var(--event-primary-bg)]` arbitrary-value form. Match the surrounding code.
- **`<Container>` is a `<section>`, not a `<div>`.** `wrapperClassName` styles the outer full-bleed
  section (use for backgrounds); `className` styles the inner `max-w-7xl` div (use for layout).
  Mixing these up is the most common silent bug when restyling a section.
- **`next/image` with `unoptimized: true`** (`next.config.ts`). Source images must already be sized
  appropriately; don't rely on the Next image optimizer.
- **Server components by default.** Only a handful of interactive components carry `"use client"`.
  Don't add it reflexively — check whether a server component will do.
- **No explicit fetch caching directives.** Queries are bare `await` calls. If you need revalidation,
  decide deliberately.
- **shadcn primitives** live in `components/ui/` (`radix-vega` style, `lucide` icons; see
  `components.json`). Path alias `@/*` maps to the repo root.
- **Customization scope:** everything in `components/` is meant to be redesigned per-event, and
  pages in `app/(event)/` may be added or changed when the design calls for it. The data layer
  (`lib/happily/`) and the registration contract stay the same — don't fork them per event.
- **Never commit or push to `main`.** Before your first commit, check the current branch
  (`git branch --show-current`); if it's `main`, create a feature branch first
  (`git switch -c <name>`; uncommitted changes come along). Then push the branch and open a PR.
  Git hooks in `.githooks/` (`pre-commit` and `pre-push`, enabled by `npm install` via
  `scripts/setup.mjs`) block commits and pushes to `main`. A Claude Code `PreToolUse` hook
  (`.claude/hooks/`) also blocks pushes to `main`, but not commits, so if `npm install` hasn't
  run, nothing stops a commit on `main`: check the branch yourself. Don't bypass the hooks with
  `--no-verify`.
- **Every PR gets a preview deploy; Happily handles merging and publishing.** Opening a PR into
  `main` (and each push to it) makes a Happily bot build a preview and comment on the PR: "⏳
  Building…", then "✅ Ready" with the preview link, or the tail of the build log if it failed.
  Use that link to check the change on a real deployment. Don't merge the PR (Happily HQ reviews
  and merges it), and don't connect the repo to Vercel or any other host: Happily builds every
  preview and production deploy, and merging never publishes on its own.
- `internal-app-that-has-api-routes/` is excluded in `tsconfig.json` and `eslint.config.mjs`. It is
  not part of this starter and does not exist in the tree; leave the exclusions alone.

## Skills

Two repo-local skills carry the deep detail and auto-trigger by topic — prefer them over re-deriving:

- `.agents/skills/happily-api/` — data layer, queries, registration action, type generation.
- `.agents/skills/event-components/` — the `components/` presentation layer, theming, gating.

`.agents/skills/` is the canonical location (Codex discovers it directly). `.claude/skills` is a
symlink to it so Claude Code finds the same skills — edit files under `.agents/skills/`, never
replace the symlink with a copy. Keep `SKILL.md` frontmatter to the portable `name` +
`description` fields so both tools load it.

**Windows: the symlink may be a plain file.** Unless symlink support is enabled, git on Windows
checks `.claude/skills` out as a 17-byte text file containing `../.agents/skills`, and Claude Code
silently loads no skills (`npm install` prints a `[setup]` warning when this happens). If you're
Claude Code and the `happily-api` / `event-components` skills aren't in your skill list, read the
matching `.agents/skills/<name>/SKILL.md` directly before working in its area, and tell the user
how to fix the checkout: enable Windows Developer Mode, run `git config core.symlinks true`, delete
`.claude/skills`, then `git checkout -- .claude/skills`. Never "fix" it by committing a copied
directory or a regular file in its place.

## Reference

- API docs: `https://app.happily.events/api/docs`
- OpenAPI schema: `https://app.happily.events/api/openapi.json`
