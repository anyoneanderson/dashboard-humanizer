# Auditing and Polishing Existing Admin Screens

`dashboard-humanizer` supports existing React, Next.js, Astro, Vue and Tailwind CSS admin screens and live URLs as well as greenfield mocks. Use this guide when auditing an existing management screen for AI slop, polishing a route in place without breaking behavior, adding or rebuilding a child screen inside an app that already locked `--ui-*` tokens (`subpage`), or escalating to a full HTML-first build (`full`).

## 1. Choosing Between Audit, Polish, Subpage and Full Build

Select one of four entry modes from the user's request and repository state before touching code:

| Mode | When to choose | What changes | Required checks |
| --- | --- | --- | --- |
| `audit` | The user asks to inspect, review or score an existing `.tsx`/`.astro`/`.vue` route or live URL without editing code | No repository files modified; snapshots go to a scratch directory | `dashboard-humanizer-check.mjs` (plus `snapshot-url.mjs` and `render-check.mjs --contact-sheet` when a URL is available) |
| `polish` | An existing route's main layout region already suits its job, and the user wants AI slop removed in place | Lock `.dh-work/VOCAB-<slug>.md` (Role 2; add Role 3 `.dh-work/<slug>-spec.html` + Gate 1 if restructuring multiple regions), then edit components and `.module.css`/`.css` in place while keeping routes, form fields and handlers intact | `wiring-check.mjs` (`extract` before, `compare` after), `dashboard-humanizer-check.mjs --follow-imports` (`FAIL 0`), `render-check.mjs --slices-dir .dh-work/after-slices`, and Role 4 Gate 2 (`references/adversarial-evaluator.md`) |
| `subpage` | Adding a new child route or rebuilding a subpage inside an app that already locked `:root` `--ui-*` / `--brand-*` tokens and its admin shell | Run 4-Role pipeline: Role 1 Director -> Role 2 `.dh-work/VOCAB-<slug>.md` -> Role 3 `.dh-work/<slug>-spec.html` -> Role 4 Gate 1 (`references/adversarial-evaluator.md`) -> wire route components + `*.module.css` inside existing shell -> Gate 2 | `dashboard-humanizer-check.mjs` (`--render` on `.dh-work/<slug>-spec.html`, then `--follow-imports` `FAIL 0`), `wiring-check.mjs` (when replacing a route or touching shared nav), `render-check.mjs --slices-dir`, and Role 4 Gate 1 & Gate 2 (`VERDICT: PASS`) |
| `full` | Building a greenfield admin app/screen without existing `--ui-*` tokens, or redesigning the shell and primary hierarchy from scratch | Lock Role 2 `.dh-work/VOCAB-<slug>.md` and Role 3 `mocks/<screen>.html` (`FAIL 0` + Role 4 Gate 1) first, then port via `framework-porting.md` and pass Gate 2 | `dashboard-humanizer-check.mjs --render --contact-sheet` + Role 4 Gate 1 on the HTML spec, then `dashboard-humanizer-check.mjs --follow-imports` + `wiring-check.mjs` + Role 4 Gate 2 on ported components |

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
| `Light–Medium polish` | The main 70% region already matches an archetype (`01`–`12`), and findings are localized (`kpi-card-grid` above a sound table, `badge-flood`, `hidden-disabled-reason`, `misaligned-table-action`, `side-stripe-border`, `nested-boxed-cards`, `heavy-jp-heading`, `tiny-jp-text`, `gradient-text`, `decorative-gradient`, `glow-shadow`, `emoji-in-ui`, `arrow-suffix`, `invisible-ghost-button`, `hardcoded-hex-outside-tokens`, `excessive-motion`, or contrast/focus ring fixes) | Run `polish` in place (Section 4) with `.dh-work/VOCAB-<slug>.md` and Role 4 Gate 2 while preserving all existing wiring |
| `Heavy archetype rebuild` | No dominant 70% primary region (for example stacked card grids or 12-cell KPI strips where a multi-column table belongs, two-line `<br>` / badge-flooded lists for structured records, raw backend config/enums/UUIDs across layout structure, or broken viewport overflow) | Use `subpage` (full 4-Role pipeline with `.dh-work/VOCAB-<slug>.md` + `.dh-work/<slug>-spec.html` Gate 1) if the app already locked `--ui-*` tokens and its admin shell; otherwise escalate to `full` |

## 4. Token Locking and In-Place Polish Procedure

When triage selects `Light–Medium polish`:

1. **Run Role 2 Vocabulary & Disabled-Reason Audit first (`.dh-work/VOCAB-<slug>.md`).** Inventory every leaked config key (`consumer: sandbox`), parenthesized enum (`アプリ全体（app）`), engine version string, raw 36-char UUID, restating subtitle, AI prose summary wall, and `title="..."`-only disabled button on the route, and write their Japanese business replacements and inline disabled notes into `.dh-work/VOCAB-<slug>.md`. If the polish restructures multiple layout regions, run Role 3 `.dh-work/<slug>-spec.html` + Role 4 Gate 1 (`references/adversarial-evaluator.md`) before editing `.tsx`.
2. **Lock one token set without polluting unrelated routes.** Pick one of the 11 files in `references/tokens/*.css` (or sample an existing product surface via `extract-url-tokens.mjs` and override only `--brand-*`, `--radius-base` and `--density-row-h`). Follow `framework-porting.md` Section 3: put only `:root` custom properties and `@theme inline` mappings in `globals.css`, scope element rules to `.adminRoot` / CSS Modules, and set explicit `border-color: var(--ui-border)` so shadcn's `* { @apply border-border; }` does not override hairlines.
3. **Subtract structural and decorative slop in order:**
   - Move top 3–4 KPI card grids (`kpi-card-grid`) into tab counts or a single `1px` `B10` summary strip capped at `<= 5` numeric cells (never stack `2×6 = 12` metric cells or put engine/version strings inside metric cells).
   - Cap badges/tags at `<= 3` per row, cell or detail header (`badge-flood`), spell out cryptic 1-letter severity pills (`C 1` -> `重大 1` or dedicated columns), and remove filled green pills/dots from routine normal or completed states (`● 完了`, `網羅率: 完全 (3/3)`).
   - Replace `title="..."`-only disabled reasons with concise inline notes beside disabled primary controls (`hidden-disabled-reason`), remove `.num` right-alignment from `操作` / `詳細` action column headers (`misaligned-table-action`), and split mixed total + sub-badge table cells (`56 件 [未確認 46]`) into separate `tabular-nums` columns with `white-space: nowrap`.
   - Flatten nested bordered cards (`nested-boxed-cards`) into `1px` `border-t` hairlines and spacing, fixing any inner radius mismatch (`inner <= max(4px, outer - padding)`).
   - Remove `.module.css` / `.css` `border-left` / `border-inline-start` rules of `2px`+ solid and Tailwind `border-l-2`/`4`/`[2..8px]` accent stripes (`side-stripe-border`, including thick left bars on selected master-detail rows), `bg-clip-text` gradient text, decorative `bg-gradient-to-*` surfaces, colored glow shadows (`shadow-indigo-500/...`), emojis, trailing right-arrow glyphs (`->` / `U+2192`) and `<ArrowRight />` / `<ArrowUpRight />` / `<MoveRight />` icons inside text links or buttons (`arrow-suffix`), summary callouts repeating 2+ figures right above a metric strip/`<dl>`/`<table>` (`inline-metric-dump`), parenthetical remaining counts on buttons (`さらに表示（残り 64 件）` -> `さらに表示`, `verbose-action-button`), and `hover:scale-*` or non-skeleton `animate-pulse` motion (`excessive-motion`).
   - Lower Japanese headings (`h1`–`h3`) from `font-bold` (`700+`) to `font-semibold` (`600`), raise `text-[10px]` / `text-[11px]` Japanese labels and `.nav__count` pills to `12px` (`--ui-text-xs`), and replace arbitrary hex utilities (`bg-[#...]`) or odd pixel offsets (`mt-[13px]`) with token variables.
   - Give every text action button a `1px` border (`variant="outline"` mapped to `--ui-border-strong`), reserving borderless ghost buttons for icon-only controls with `aria-label` (such as an 8-char ID copy icon).

## 5. Adding or Rebuilding a Child Screen in a Tokenized App (`subpage` Mode)

When an application already has its `:root` `--ui-*` / `--brand-*` custom properties in `globals.css` (or `tokens.css`) and a shared admin shell (`.adminRoot`, sidebar, header and `<html>` font variables), run `subpage` mode through the **4-Role Pipeline** (`references/adversarial-evaluator.md`) to prevent token drift and implementation-first clutter:

1. **Role 1 (Admin UI & Domain Director) — Lock inherited tokens, shell hygiene and wiring baseline.** Read and reuse existing `--ui-*` and `--brand-*` variables and `.adminRoot` shell verbatim (do not re-run Step 1 token selection, add a second `:root` palette, or introduce `bg-[#...]`). Verify sidebar hygiene (`gap: 4–6px; min-height: 36px`, `>= 12px` count pills, no dead links falling back to `/`, no internal edition banners) and record `wiring-check.mjs extract` when replacing a route or editing shared nav.
2. **Role 2 (Business Vocabulary & Copy Subtraction Auditor) — Lock `.dh-work/VOCAB-<slug>.md` before HTML.** Translate every backend config/enum/engine/UUID string into Japanese business terms (8-char short IDs + icon copy button), delete restating `h1`–`h3` subtitles and heading-side count commentary, write inline reasons for any `disabled` buttons, and condense AI/report prose walls into a 1-line factual conclusion (`<= 60` JA chars) or structured fields.
3. **Role 3 (Admin Subtraction Designer) & Role 4 Gate 1 — Subtract in `.dh-work/<slug>-spec.html` before `.tsx` wiring.** Draft and subtract the screen in a single-file `.dh-work/<slug>-spec.html` (importing locked `:root` `--ui-*` tokens) at `1440×900` and `1024×768`, pass `dashboard-humanizer-check.mjs --render` (`FAIL 0`), export native `1:1` slices (`--slices-dir .dh-work/spec-slices`), and pass **Role 4 Adversarial Evaluator Gate 1** (`references/adversarial-evaluator.md`, `VERDICT: PASS`) *before* wiring React/Next.js state, tables and API hooks. Only when cloning an already-approved single-region sibling table with zero new block hierarchy or vocabulary types may `.tsx` be written directly.
4. **Framework Port & Role 4 Gate 2 — Map 1:1 into components and `*.module.css`.** Give the main table, master-detail split, `<dl>` inspector, form or log region ~70% of the viewport. Keep structure styles in `*.module.css` with explicit `border-color: var(--ui-border)` (`var(--ui-border-strong)` on controls), bind overlays directly to `@radix-ui/*` primitives, add `prefetch={false}` on `<Link>` items whose target routes are not built yet, avoid all subpage drift traps (`badge-flood`, `hidden-disabled-reason`, `misaligned-table-action`, `2×6` stacked `B10` strips, `border-left: 3px solid` callouts/rows, `<ArrowUpRight />` on text links, `(残り N 件)` buttons), and clear Section 6 verification + **Role 4 Gate 2**.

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
3. When a local dev server or HTML spec is available, verify desktop (`1440×900`) and narrow (`1024×768`) rendering across states, save both the overview contact sheet and native `1:1` (`1440×900` and `1024×768`) viewport slices via `--slices-dir .dh-work/after-slices`, and never rely on the downscaled contact sheet alone (pass `--settle-ms <ms>` if client data hooks settle asynchronously):
   ```bash
   node <skill-dir>/references/scripts/render-check.mjs <url-or-html> \
     --states default,empty,filtered,loading,error,dialog \
     --slices-dir .dh-work/after-slices \
     --contact-sheet <scratch>/states-after.png
   ```
4. **Run Role 4 — Independent Adversarial Evaluator (`references/adversarial-evaluator.md`, Gate 2).** Spawn a fresh, read-only, zero-code verifier subagent with **zero builder context** — **never** reusing an agent session that implemented or reviewed backend APIs, BFF contracts, auth or scanner internals (prefer a separate CLI/vendor) — and pass **only** the 4 inputs defined in `references/adversarial-evaluator.md` Section 2:
   - Native `1:1` `--slices-dir` PNGs across states (`1440×900` state slices plus `narrow-1024-01-fold.png` at `1024×768`), never `--contact-sheet` alone.
   - One native `1:1` reference slice of the app's flagship primary screen (or token-set spec in greenfield `full` mode).
   - `.dh-work/VOCAB-<slug>.md` vocabulary & inline disabled-reason ledger (if Role 2 or Gate 1 `.dh-work/<slug>-spec.html` was skipped when required, Role 4 immediately returns `VERDICT: REJECT`).
   - `references/adversarial-evaluator.md` Section 3 & Section 4 (`D01`–`D16` 16-Point Admin Deduction Rubric) using the Section 5 prompt template.
   Fix every `D01`–`D16` defect cited in `VERDICT: REJECT`, re-export `--slices-dir` PNGs, and re-run Role 4 until `VERDICT: PASS`.
