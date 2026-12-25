# Auditing and Polishing Existing Admin Screens

`dashboard-humanizer` supports existing React, Next.js, Astro, Vue and Tailwind CSS admin screens and live URLs as well as greenfield mocks. Use this guide when auditing an existing management screen for AI slop, polishing a route in place without breaking behavior, adding or rebuilding a child screen inside an app that already locked `--ui-*` tokens (`subpage`), or escalating to a full HTML-first build (`full`).

## 1. Choosing Between Audit, Polish, Subpage and Full Build

Select one of four entry modes from the user's request and repository state before touching code:

| Mode | When to choose | What changes | Required checks |
| --- | --- | --- | --- |
| `audit` | The user asks to inspect, review or score an existing `.tsx`/`.astro`/`.vue` route or live URL without editing code | No repository files modified; snapshots go to a scratch directory | `dashboard-humanizer-check.mjs` (plus `snapshot-url.mjs` and `render-check.mjs --contact-sheet` when a URL is available) |
| `polish` | An existing route's main layout region already suits its job, and the user wants AI slop removed in place | Components and `.module.css`/`.css` edited in place; routes, form fields and handlers stay intact | `wiring-check.mjs` (`extract` before, `compare` after), `dashboard-humanizer-check.mjs --follow-imports` (`FAIL 0`), and `render-check.mjs --slices-dir` + Independent Adversarial Evaluator if runnable |
| `subpage` | Adding a new child route or rebuilding a subpage inside an app that already locked `:root` `--ui-*` / `--brand-*` tokens and its admin shell | Draft/subtract complex screens in `.dh-work/<slug>-spec.html` (importing existing `--ui-*` tokens) first, then wire route components and `*.module.css` inside the existing shell | `dashboard-humanizer-check.mjs` (`--render` on `.dh-work/<slug>-spec.html`, then `--follow-imports` `FAIL 0`), `wiring-check.mjs` (when replacing a route or touching shared nav), and `render-check.mjs --slices-dir` + Independent Adversarial Evaluator if runnable |
| `full` | Building a greenfield admin app/screen without existing `--ui-*` tokens, or redesigning the shell and primary hierarchy from scratch | Lock and verify `mocks/<screen>.html` (`FAIL 0`) first, then port via `framework-porting.md` | `dashboard-humanizer-check.mjs --render --contact-sheet` on the HTML spec, then `dashboard-humanizer-check.mjs --follow-imports` + `wiring-check.mjs` on ported components |

## 2. Capturing Evidence from Code or a Live URL

1. **Repository component or route directory:**
   - Record the baseline wiring contract across the route directory and any shared shell/navigation components before editing anything (`extract` accepts multiple paths and `--out`, captures `{ href: '/...' }` nav arrays and `fetch('/api/...')` submit endpoints, normalizes `${id}` template URLs identically across `<a>` and `<Link>`, and strips raw `{...map(...)}` JSX blocks from headings):
     ```bash
     node <skill-dir>/references/scripts/wiring-check.mjs extract \
       <route-dir> [shared-components-dir ...] \
       --out <scratch>/wiring-before.json
     ```
   - Run the static checker with `--follow-imports` so local relative (`./`, `../`) and repo-root (`@/`, `~/`) imported `.tsx` / `.jsx` / `.astro` / `.vue` components and `.module.css` / `.css` stylesheets outside `<route-dir>` are scanned automatically (`:root` token blocks, `node_modules` and `.next` are skipped):
     ```bash
     node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs --follow-imports <route-dir>
     ```
2. **Live local dev server or staging URL (`http://localhost:3000/...` or public `https://...`):**
   - Capture an SSRF-safe static DOM + inlined-CSS snapshot and baseline screenshot (`file:`, `data:`, `169.254.*` and cloud metadata hosts are rejected with exit 2):
     ```bash
     node <skill-dir>/references/scripts/snapshot-url.mjs <url> <scratch>/live.html --screenshot <scratch>/before.png
     ```
   - Run both the static checker on `<scratch>/live.html` and the headless browser verifier on `<url>` (`render-check.mjs` records exact HTTP `>= 400` / `404` resource and prefetch URLs in `runtime-error`, and accepts `--settle-ms <ms>` when async hydration needs extra settle time):
     ```bash
     node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs <scratch>/live.html
     node <skill-dir>/references/scripts/render-check.mjs <url> --settle-ms 300 --contact-sheet <scratch>/states-before.png
     ```

## 3. Three-Tier Triage Rules

After collecting static and browser findings, classify the screen into one of three tiers and report the tier in one line before applying edits:

| Tier | Diagnosis criteria | Action |
| --- | --- | --- |
| `No slop` | `FAIL 0` on static and render checks; dominant 70% primary region; single-line rows at `--density-row-h`; `>= 3.5:1` text contrast and visible `:focus-visible` rings | Stop in `audit` or `polish`; report the clean findings without cosmetic churn |
| `Light–Medium polish` | The main 70% region already matches an archetype (`01`–`12`), and findings are localized (`kpi-card-grid` above a sound table, `side-stripe-border`, `nested-boxed-cards`, `heavy-jp-heading`, `tiny-jp-text`, `gradient-text`, `decorative-gradient`, `glow-shadow`, `emoji-in-ui`, `arrow-suffix`, `invisible-ghost-button`, `hardcoded-hex-outside-tokens`, `excessive-motion`, or contrast/focus ring fixes) | Run `polish` in place (Section 4) while preserving all existing wiring |
| `Heavy archetype rebuild` | No dominant 70% primary region (for example stacked card grids where a multi-column table belongs, two-line `<br>` card lists for structured records, raw backend paths/enums across layout structure, or broken viewport overflow) | Use `subpage` if the app already locked `--ui-*` tokens and its admin shell; otherwise escalate to `full` (`mocks/<screen>.html` first, then `framework-porting.md` and `wiring-check.mjs`) |

## 4. Token Locking and In-Place Polish Procedure

When triage selects `Light–Medium polish`:

1. **Lock one token set without polluting unrelated routes.** Pick one of the 11 files in `references/tokens/*.css` (or sample an existing product surface via `extract-url-tokens.mjs` and override only `--brand-*`, `--radius-base` and `--density-row-h`). Follow `framework-porting.md` Section 3: put only `:root` custom properties and `@theme inline` mappings in `globals.css`, scope element rules to `.adminRoot` / CSS Modules, and set explicit `border-color: var(--ui-border)` so shadcn's `* { @apply border-border; }` does not override hairlines.
2. **Subtract structural and decorative slop in order:**
   - Move top 3–4 KPI card grids (`kpi-card-grid`) into tab counts or a 1px `B10` summary strip.
   - Flatten nested bordered cards (`nested-boxed-cards`) into `1px` `border-t` hairlines and spacing, fixing any inner radius mismatch (`inner <= max(4px, outer - padding)`).
   - Remove `.module.css` / `.css` `border-left` / `border-inline-start` rules of `2px`+ solid and Tailwind `border-l-2`/`4`/`[2..8px]` accent stripes (`side-stripe-border`), `bg-clip-text` gradient text, decorative `bg-gradient-to-*` surfaces, colored glow shadows (`shadow-indigo-500/...`), emojis, trailing right-arrow glyphs (`->` / `U+2192`) and `<ArrowRight />` / `<ArrowUpRight />` / `<MoveRight />` icons inside text links or buttons (`arrow-suffix`), summary callouts repeating 2+ figures right above a metric strip/`<dl>`/`<table>` (`inline-metric-dump`), parenthetical remaining counts on buttons (`さらに表示（残り 64 件）` -> `さらに表示`, `verbose-action-button`), and `hover:scale-*` or non-skeleton `animate-pulse` motion (`excessive-motion`).
   - Lower Japanese headings (`h1`–`h3`) from `font-bold` (`700+`) to `font-semibold` (`600`), raise `text-[10px]` / `text-[11px]` Japanese labels to `12px` (`--ui-text-xs`), and replace arbitrary hex utilities (`bg-[#...]`) or odd pixel offsets (`mt-[13px]`) with token variables.
   - Give every text action button a `1px` border (`variant="outline"` mapped to `--ui-border-strong`), reserving borderless ghost buttons for icon-only controls with `aria-label`.

## 5. Adding or Rebuilding a Child Screen in a Tokenized App (`subpage` Mode)

When an application already has its `:root` `--ui-*` / `--brand-*` custom properties in `globals.css` (or `tokens.css`) and a shared admin shell (`.adminRoot`, sidebar, header and `<html>` font variables), use `subpage` mode to add or rebuild secondary routes without token drift:

1. **Read the locked tokens and shell first.** Reuse the existing `--ui-*` and `--brand-*` variables and shell layout verbatim. Do not re-run Step 1 token selection, add a second `:root` palette, or introduce hardcoded hex classes (`bg-[#...]`).
2. **Preserve separation between UI Subtraction Design and Framework Wiring.** For complex child screens, multi-region detail/report views, or `Heavy archetype rebuild` targets, draft and subtract the screen in a fast single-file `.dh-work/<slug>-spec.html` (importing the app's locked `:root` `--ui-*` tokens) at `1440×900` and pass `dashboard-humanizer-check.mjs --render` (`FAIL 0`) *before* wiring React/Next.js state, tables, i18n dictionaries and API hooks. Separating subtraction design from `.tsx` plumbing stops TypeScript props, query hooks and component slots from crowding out label and chrome subtraction. Only when cloning an already-ported single-region sibling screen with no new block hierarchy may you implement directly in `.tsx` + `*.module.css`.
3. **Map the primary region to one archetype (`01`–`12`) and needed blocks (`B01`–`B21`).** Give the main table, `<dl>` inspector, form or log region ~70% of the content area. Keep structure styles in `*.module.css` with explicit `border-color: var(--ui-border)` (`var(--ui-border-strong)` on controls), bind overlays directly to `@radix-ui/*` primitives, and add `prefetch={false}` on `<Link>` items whose target routes are not built yet.
4. **Avoid subpage drift traps.** Do not add `border-left: 3px solid` callouts in `.module.css`, `<ArrowRight />` / `<ArrowUpRight />` icons inside text-bearing `<Link>` or `<Button>` elements, introductory summary callout paragraphs/divs above a metric strip, `<dl>` or `<table>` that repeat 2+ figures shown immediately below, or remaining-count clutter inside action buttons (`さらに表示（残り 64 件）` -> `さらに表示`).

## 6. Wiring Preservation, Multi-State Verification, and Independent Adversarial Evaluator

1. Re-run the static component scan with `--follow-imports` until `FAIL 0`:
   ```bash
   node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs --follow-imports <route-dir>
   ```
2. Verify zero dropped routes, `{ href }` nav entries, form actions / `fetch('/api/...')` submit endpoints, input/register field names, `data-testid` attributes or headings (`--after` accepts multiple paths or repeatable `--after` flags when components were split across route and shared folders):
   ```bash
   node <skill-dir>/references/scripts/wiring-check.mjs compare \
     --before <scratch>/wiring-before.json \
     --after <route-dir> [shared-components-dir ...]
   ```
   Pass `--allow-drop <category:item>` (for example `--allow-drop testIds:kpi-summary-card,headings:概要カード`) only when removing a flagged slop element intentionally retired that specific identifier.
3. When a local dev server or HTML spec is available, verify desktop (`1440×900`) and narrow (`1024×768`) rendering across states, save both the overview contact sheet and native `1:1` (`1440×900` and `1024×768`) viewport slices via `--slices-dir`, and never rely on the downscaled contact sheet alone (pass `--settle-ms <ms>` if client data hooks settle asynchronously):
   ```bash
   node <skill-dir>/references/scripts/render-check.mjs <url-or-html> \
     --states default,empty,filtered,loading,error,dialog \
     --slices-dir <scratch>/slices \
     --contact-sheet <scratch>/states-after.png
   ```
4. **Run the 4th Role — Independent Adversarial Evaluator.** Spawn a read-only, zero-code verifier subagent with **zero builder context** (no implementation diff, no framework excuses, no prior chat history) and hand it **only**:
   - The native `1:1` `--slices-dir` PNGs (`1440×900` state slices plus `narrow-1024-01-fold.png` at `1024×768`).
   - One native `1:1` reference slice of the app's flagship primary screen to compare shell chrome, sidebar, `--ui-*` surface/border tokens, row height and typography side by side.
   - `references/dashboard-rules.md` as the anti-slop rubric.
   Instruct the evaluator to operate from a **default-reject stance** and issue `VERDICT: REJECT` on even a single token or shell discrepancy, redundant heading caption, 3–4 card KPI row, `>= 2px` side stripe, nested bordered card, two-line table cell, parenthetical remaining-count button label, trailing arrow icon/glyph, or clipped control at `1440×900` or `1024×768`. Fix every cited defect and re-capture `--slices-dir` slices until the evaluator returns `VERDICT: PASS`.
