---
name: dashboard-humanizer
description: |
  Design, build, audit or polish a Japanese admin screen or dashboard without AI slop —
  as a standalone HTML mock or inside a React, Next.js, Astro, Vue or Tailwind app. Pick
  from 12 screen archetypes, 21 section blocks and 11 measured design-token sets, pass
  static + multi-state browser checks with FAIL 0, audit or polish existing routes and
  live URLs while preserving wiring, or port approved HTML specs without token drift.

  English triggers: "mock up this admin screen", "make a dashboard", "build an admin UI from this spec", "implement this management screen in React/Next.js", "detect and fix AI slop on this admin screen"
  日本語トリガー: 「管理画面のモックを作って」「管理画面を作って」「ダッシュボード画面を実装」「この仕様で管理画面 UI を」「React/Next.js の管理画面」「この管理画面のAI臭さを検出して修正して」「既存管理画面のスロップ手直し」
license: MIT
---

# dashboard-humanizer — Japanese admin screens without AI slop

Build new admin screens (`full`), add or rebuild a child screen inside an already-tokenized app (`subpage`), polish existing framework routes in place (`polish`), or audit existing code and live URLs (`audit`). For greenfield builds and heavy rebuilds, lock one self-contained HTML file (or one multi-view HTML file) from an archetype + blocks + token set and pass `references/scripts/dashboard-humanizer-check.mjs` with `FAIL 0` before porting with `references/framework-porting.md`. For `subpage`, `polish`, and `audit` on `.tsx` / `.jsx` / `.astro` / `.vue` / `.module.css` routes or live URLs, follow `references/unslop-audit.md`.

## Language Rules

1. **Auto-detect input language** and output in the same language
2. Japanese input uses Japanese output and `references/*.ja.md`
3. English input uses English output and `references/*.md`
4. Explicit override takes priority (e.g., "in English", "日本語で")

The language rules govern conversation and reports. Text inside the UI is Japanese unless the user asks for another language. `<skill-dir>` means the directory containing this `SKILL.md`.

## Files

| Path | Use |
| --- | --- |
| `references/tokens/catalog.md` | Choose a token set; map brand colors onto the three knobs; web font link |
| `references/tokens/*.css` | The 11 token sets below; each defines the same 55 custom properties |
| `references/dashboard-rules.md` | Wording, sample data, subtraction, typesetting, focus and URL harness rules |
| `references/parts-index.md` | When to use each of the 33 patterns (12 archetypes and 21 blocks) |
| `references/archetypes/*.html` | Tier 1: 12 screen archetypes (table below) |
| `references/blocks/*.html` | Tier 2: 21 section blocks in three catalog files (table below) |
| `references/unslop-audit.md` | `audit` / `polish` / `subpage` / `full` routing, 3-tier triage, 4-role pipeline and wiring preservation |
| `references/adversarial-evaluator.md` | Role 4 read-only Adversarial Evaluator: context firewall, backend-reviewer non-overlap, `.dh-work/VOCAB-<slug>.md` gate, 16-point rubric (`D01`–`D16`) and Gate 1 / Gate 2 `VERDICT: PASS \| REJECT` |
| `references/framework-porting.md` | Porting an approved HTML spec to React, Next.js, Astro, Tailwind and shadcn |
| `references/scripts/extract-url-tokens.mjs` | Sample knob values from a reference URL (Playwright optional, exit 3 if missing) |
| `references/scripts/snapshot-url.mjs` | SSRF-safe live URL DOM + CSS snapshotter for auditing running admin pages |
| `references/scripts/wiring-check.mjs` | Extract & compare links/nav arrays, form/`fetch('/api/...')` actions, field names, `data-testid`s and headings across one or more paths |
| `references/scripts/render-check.mjs` | Headless browser verifier (`1440×900` & `1024×768`, HTTP `>=400` URLs, `--settle-ms`) + parallel `?state=` contact sheet |
| `references/scripts/dashboard-humanizer-check.mjs` | Static checker for `.html`, `.tsx`/`.jsx`/`.astro`/`.vue`, `.css`/`.module.css` & dirs (`--follow-imports`, `--render`) |
| `references/scripts/tests/run_tests.sh` | Contract tests for tokens, archetypes, blocks, TSX scanner and scripts |

Read `references/dashboard-rules.md` (or `.ja.md`) in full before editing or generating UI, and read `references/adversarial-evaluator.md` (or `.ja.md`) before Gate 1 and Gate 2 sign-off.

### Token Sets

| File | Suited screens | Character |
| --- | --- | --- |
| `jp-b2b-standard.css` | Japanese B2B back office | SmartHR-measured, white nav, `#0077C7`, 6px radius, 42px rows |
| `dev-dense-tool.css` | Developer and ops consoles | Primer-measured, `#151B23` dark nav, `#0969DA`, 4px, 34px |
| `linear-light.css` | Issue and product tools | `#F4F5F8` subtle nav, 1px hairlines, lavender-indigo `#525EC4`, 4px, 36px |
| `linear-dark.css` | Full dark-mode consoles | `#0F1012` / `#141518` surfaces, hairlines, lavender `#828FFF`, no glow, 6px, 36px |
| `stripe-fintech.css` | Payments, billing, SaaS revenue | `#F7F9FC` cool slate, crisp layered shadows, blurple `#533AFD`, 6px, 38px |
| `cal-monochrome.css` | Minimal monochrome SaaS | `#111827` charcoal primary button, color only in status badges, 6px, 38px |
| `ibm-carbon.css` | Enterprise core operations | Carbon Gray 10, 0px corners, `#161616` shell, `#0F62FE` |
| `supabase-emerald.css` | Data, AI and cloud infrastructure | Emerald `#047857`, `#11171D` dark slate nav, 6px, 36px |
| `terracotta-warm.css` | Hospitality, retail, HR operations | White and cool gray (never cream), terracotta `#C2410C`, 8px, 42px |
| `analytics-financial.css` | Commerce, inventory, numeric audit | Polaris-measured, `#EBEBEB` nav, `#005BD3`, 8px, 40px |
| `field-high-contrast.css` | Shop floor, tablets, healthcare, counters | DADS-measured, `#0017C1`, 16px body, 48px rows |

### Tier 1: Screen Archetypes

| File | Main region |
| --- | --- |
| `references/archetypes/01-table-list.html` | Count tabs, search and filter toolbar, dense data table |
| `references/archetypes/02-master-detail.html` | Master list and a hairline-divided detail inspector |
| `references/archetypes/03-stream-progress.html` | Live job progress bar and dark monospace log stream; developer and ops tools only |
| `references/archetypes/04-single-form-drawer.html` | Single-column settings form with sticky save bar, and a right slide-over drawer |
| `references/archetypes/05-minimal-auth.html` | Centered 380px B2B or internal sign-in card without split marketing panels |
| `references/archetypes/06-entity-detail.html` | Breadcrumb, action header, tabs, `<dl>` definition grid, related child table |
| `references/archetypes/07-analytics-report.html` | Period toolbar, one-line summary strip, main trend chart, breakdown table |
| `references/archetypes/08-batch-import-wizard.html` | Light-surface three-step business import with validation error rows (no CLI look) |
| `references/archetypes/09-kanban-board.html` | Four status columns with compact cards and a detail drawer |
| `references/archetypes/10-permission-matrix.html` | Feature-by-role checkbox matrix with an unsaved-changes bar |
| `references/archetypes/11-calendar-schedule.html` | Date navigation and a resource-by-time-slot schedule grid |
| `references/archetypes/12-ai-assistant-chat.html` | AI data assistant: thread list, grounded answers with source chips and compact tables, pinned `<textarea>` composer |

### Tier 2: Section Blocks

Each block is wrapped in `<!-- BLOCK:Bxx:slug:BEGIN -->` … `<!-- BLOCK:Bxx:slug:END -->`.

| File | Blocks |
| --- | --- |
| `references/blocks/states-and-feedback.html` | `B01` empty-initial, `B02` empty-filtered, `B03` inline-banner, `B04` confirm-dialog, `B05` skeleton-rows, `B06` partial-error-retry, `B07` action-toast |
| `references/blocks/data-and-actions.html` | `B08` bulk-action-bar, `B09` filter-popover, `B10` inline-summary-strip, `B11` audit-timeline, `B12` code-markdown-preview, `B13` command-palette-dialog, `B21` table-total-footer |
| `references/blocks/forms-and-settings.html` | `B14` file-dropzone, `B15` api-key-row-list, `B16` slim-step-header, `B17` member-role-list, `B18` danger-zone-section, `B19` demo-controls-panel, `B20` ai-chat-panel |

## Execution Flow

### 4-Role Subagent Division (Preventing Implementation-First Slop)

Separate vocabulary subtraction, `1440×900` HTML subtraction, `.tsx` wiring and visual acceptance so TypeScript/API plumbing never crowds out UI density (`references/adversarial-evaluator.md`):

- **Role 1 — Admin UI & Domain Director:** Locks mode (`full`, `subpage`, `polish`, `audit`), `--ui-*`/`--brand-*` token set (or existing shell inheritance), 70% primary archetype (`01`–`12`) + blocks (`B01`–`B21`), nav/shell hygiene and baseline `wiring-check.mjs extract`.
- **Role 2 — Business Vocabulary & Copy Subtraction Auditor:** Writes `.dh-work/VOCAB-<slug>.md` *before* HTML/JSX — translates every backend config key, enum, engine version and raw UUID into plain Japanese business terms, deletes restating `h1`–`h3` subtitles and heading-side count captions, writes concise inline reasons for `disabled` buttons, and replaces free-form AI summary prose walls with a 1-line factual conclusion (`<= 60` JA chars) or structured `<dl>`/`B10` fields.
- **Role 3 — Admin Subtraction Designer:** Builds and subtracts the single-file HTML spec (`mocks/<screen>.html` in `full`; `.dh-work/<slug>-spec.html` importing `:root` `--ui-*` tokens in `subpage` and structural `polish`) at `1440×900` & `1024×768`, passing `dashboard-humanizer-check.mjs --render` (`FAIL 0`) and exporting native `1:1` slices (`--slices-dir .dh-work/spec-slices`) *before* React/Next.js state, tables and API hooks are wired.
- **Role 4 — Independent Adversarial Evaluator (`references/adversarial-evaluator.md`):** Fresh, zero-code, read-only verifier scoring native `1:1` slices + `.dh-work/VOCAB-<slug>.md` against the 16-Point Admin Deduction Rubric (`D01`–`D16`) at **Gate 1** (`.dh-work/spec-slices/` before `.tsx` porting) and **Gate 2** (`.dh-work/after-slices/` across `default,empty,filtered,loading,error,dialog` at `1440×900` & `1024×768`). **Backend-Reviewer Non-Overlap:** never reuse a session that implemented or reviewed backend APIs, BFF contracts, auth or scanner internals as Gate 1/2 UI Evaluator (prefer a different CLI/vendor; on single-agent hosts, enforce a hard sequential stop-and-audit boundary).

### Step 0: Select Mode (`full`, `subpage`, `polish` or `audit`)

- **`audit` (inspect only):** When asked to diagnose an existing `.tsx`/`.jsx`/`.astro`/`.vue` route or live URL without modifying files, read `references/unslop-audit.md` (or `.ja.md`). Snapshot live URLs via `snapshot-url.mjs`, run `dashboard-humanizer-check.mjs` (plus `render-check.mjs --contact-sheet` on URLs/HTML), and report findings + 3-tier triage (`No slop` / `Light–Medium polish` / `Heavy archetype rebuild`).
- **`polish` (in-place cleanup):** When an existing route already has a sound 70% primary region (`Light–Medium polish`), read `references/unslop-audit.md` and `references/adversarial-evaluator.md`. Extract baseline wiring (`wiring-check.mjs extract`), lock `.dh-work/VOCAB-<slug>.md` (Role 2) and a token set (Step 1; run Role 3 `.dh-work/<slug>-spec.html` + Gate 1 first whenever restructuring multiple regions), remove slop in place across components and `.module.css`/`.css`, pass `dashboard-humanizer-check.mjs --follow-imports` (`FAIL 0`), and verify zero dropped routes/fields/testids (`wiring-check.mjs compare`) plus `render-check.mjs --slices-dir .dh-work/after-slices --contact-sheet <scratch>/states-after.png` and Role 4 Gate 2 (`references/adversarial-evaluator.md`). If triage is `Heavy archetype rebuild`, escalate to `subpage` (when `--ui-*` tokens and shell already exist) or `full`.
- **`subpage` (add or rebuild a screen inside an app with locked `--ui-*` tokens and shell):** When the repository already defines `:root` `--ui-*` / `--brand-*` tokens (`globals.css` / `tokens.css`) and a shared admin shell (`.adminRoot`), read `references/unslop-audit.md` Section 5 and `references/adversarial-evaluator.md`. Skip Step 1 token selection and outer shell recreation — inherit existing `--ui-*` tokens and shell verbatim, run Role 2 (`.dh-work/VOCAB-<slug>.md`), have Role 3 draft and subtract `.dh-work/<slug>-spec.html` at `1440×900` & `1024×768` (`FAIL 0` + `--slices-dir .dh-work/spec-slices`), and clear **Role 4 Gate 1** (`VERDICT: PASS`) *before* wiring React/Next.js state, tables and API hooks. Then pass `dashboard-humanizer-check.mjs --follow-imports <route-dir>` (`FAIL 0`), `wiring-check.mjs compare` (when replacing a route or editing shared nav), `render-check.mjs --slices-dir .dh-work/after-slices --contact-sheet <scratch>/states-after.png`, and **Role 4 Gate 2** (`references/adversarial-evaluator.md`).
- **`full` (greenfield screen or full app shell + token setup):** Proceed through Steps 1–5 below (with Role 2 `.dh-work/VOCAB-<slug>.md`, Role 4 Gate 1 on `mocks/<screen>.html`, and Gate 2 after Step 5 porting).

### Step 1: Choose the Token Set

1. Look for a reference in the conversation: a URL, screenshot, named product or brand colors.
2. External lookup or URL sampling: if none of the 11 sets covers a named product and UI-reference catalog tools are connected, query them; otherwise with a URL run `node <skill-dir>/references/scripts/extract-url-tokens.mjs <url>` (exit 3 = Playwright missing, continue without it; exit 4 = load failed). Read only accent color, surface polarity, corner radius and font character; discard hero gradients, glow and warm cream (`#F5F3EE`, `#FAF8F5`). Apply extracted values only to `--brand-*`, `--radius-base` and `--density-row-h`.
3. If no reference exists and the user has not said to choose freely, ask once with AskUserQuestion:

   ```
   question: "Is there a reference site or existing brand color to follow?" / "参考にしたいサイトや既存のブランド色はありますか？"
   options:
     - label: "Choose for me" / "おまかせ"
       description: "Pick the token set from the screen's purpose" / "画面の用途から系統を選ぶ"
     - label: "Business standard" / "業務の標準"
       description: "Japanese B2B, enterprise, warm hospitality or field use" / "国内 B2B、基幹業務、温かみのある現場、高コントラスト"
     - label: "Modern product tool" / "モダンなプロダクト"
       description: "Linear light or dark, monochrome SaaS, developer and cloud consoles" / "Linear 系のライトとダーク、モノクロ SaaS、開発者・クラウド向け"
     - label: "Numbers and payments" / "数値・決済"
       description: "Payments, billing, commerce and numeric reports" / "決済、請求、コマース、数値レポート"
   ```

4. Pick the token set with `catalog.md` section 1, keep the Google Fonts `<link>` (`catalog.md` section 4), translate any brand/slide hex colors onto the knobs (`catalog.md` section 3), and record the choice in one line (e.g. `Tokens: jp-b2b-standard (accent #0047AB)`).

### Step 2: Clean the Vocabulary and Pick the Parts

1. Replace every env var, HTTP path, argument name, DB column, enum value and schedule note with Japanese business terms (`dashboard-rules.md` 1.1–1.3). Move any preview/state switches into `#demo-controls`.
2. Write the screen's user purpose in one sentence (e.g. 「未承認の経費申請を見つけて承認する」) and give the main region ~70% of the content area.
3. Tier 1: pick one of the 12 archetypes (`parts-index.md` section 2). Use `03-stream-progress.html` only for dev/ops tools (`08-batch-import-wizard.html` for business batches); `02-master-detail.html` for inline reading vs `06-entity-detail.html` for full tabbed pages; `12-ai-assistant-chat.html` for full-screen AI queries vs `B20` for a right-docked panel.
4. Tier 2: pick only needed state/action blocks from `B01`–`B21` (`parts-index.md` section 3). Rebuild any domain widget inside the archetype using `--ui-*` / `--brand-*` tokens only.
5. For multi-screen flows in one HTML file, share one `:root` block and shell, toggle `[data-view]` with `hidden`, and drive views/states via `#demo-controls` (`?view=<id>&state=<state>`).

### Step 3: Build the Single HTML File

1. Copy the chosen archetype to the output path, swap `/* TOKENS:BEGIN` … `/* TOKENS:END */` with the chosen token `:root` block + knob overrides, and paste chosen `BLOCK:Bxx` markup and matching CSS.
2. Style new elements only with `--ui-*` and `--brand-*`. Keep the pinned Lucide 1.77.0 SRI `<script>` and `lucide.createIcons({ attrs: { "stroke-width": 1.75 } })`; never hand-draw `<svg>` except `<svg data-brand-logo="...">` and `<svg data-chart>`.
3. Populate 6–10 realistic synthetic Japanese rows (`tabular-nums` right-aligned numbers, full `YYYY/MM/DD` dates, 1–2 rows needing action; never reuse real client/repo names from `CLAUDE.md`/`AGENTS.md` or cliché 山田太郎/サンプル株式会社).
4. Apply all subtraction rules (`dashboard-rules.md` sections 3–6): no restating `<p>` captions, no 3–4 KPI card rows (use tab counts, 1 `B10` strip of `<=5` numeric cells, or rightmost `B21` `<tfoot>`), no nested bordered boxes, `<=3` badges per row/header (filled color only for actionable states; spell out `C 1` -> `重大 1`; drop routine green `完了`/`完全` pills), no `>=2px` side stripes, `<=3` items in horizontal meta strips, `<=18`-unit button labels, inline reasons next to `disabled` buttons (never hidden in `title="..."`), 1px borders on all text buttons (`.btn--ghost` only on icon-only `.btn--icon`), 1-line table cells with `tabular-nums` `.num` reserved for numbers (never on `操作`/`詳細` headers) and a pager, `?` tooltips for field notes, no gradients/glow/emoji/trailing-arrow-glyphs/`!`/hover-scale bounce, basis-named deltas (「前年比 +12.4%」), matching button/toast verbs, and grounded unboxed AI answers with file attachment in `12`/`B20`.
5. Keep all mock switches inside `B19` (`<details id="demo-controls" data-demo-controls>`) with `data-demo-state` attributes and its `?view=&state=` URL boot script.

### Step 4: Check, Fix and Present

1. Run static (and browser render + multi-state contact sheet when Playwright is available) checks:

   ```bash
   node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs --render --contact-sheet <scratch>/states.png <output.html>
   ```

   If Playwright is unavailable (exit 3), run `dashboard-humanizer-check.mjs <output.html>` without `--render` and note it in one line. On `.tsx`/`.jsx`/`.astro`/`.vue` and `.module.css`/`.css` files or directories, pass `--follow-imports <path>` without `--render`.
2. Fix every FAIL on the markup/styles (never hide product UI inside `#demo-controls`) and rerun until exit 0:

   | Rule ID | Fix |
   | --- | --- |
   | `tiny-jp-text` | Use `--ui-text-xs` (12px) or larger |
   | `cream-background` | Restore the token set's cool off-white or white `--ui-bg` |
   | `side-stripe-border` | Remove `>=2px` `.css`/`.module.css` `border-left`/`border-inline-start` or Tailwind `border-l-2`/`4`; show state with a badge or text color |
   | `nested-boxed-cards` | Drop inner card borders (`border-top` + spacing); keep `innerRadius <= max(4, outer - pad)` |
   | `kpi-card-grid` | Move 3–4 KPI cards into tab counts or block `B10` |
   | `redundant-heading-caption` | Delete captions restating `h1`–`h3` |
   | `leaked-backend-jargon` | Translate to Japanese business terms, or move mock switches into `#demo-controls` |
   | `heavy-jp-heading` | Cap Japanese headings/labels at `--ui-weight-semibold` (`600` / `font-semibold`) |
   | `inline-metric-dump` | Delete summary callouts repeating figures above metric strips/`<dl>`/`<table>`, and move chained figures into tabs, `B10`, `B21` `<tfoot>` or pager |
   | `overloaded-meta-bar` | Cap horizontal metadata at 3 items; move the rest to a side `<dl>` |
   | `verbose-action-button` | Shorten button label to `<=18` units and strip parenthetical remaining counts (`さらに表示（残り 64 件）` -> `さらに表示`) |
   | `ui-tutorial-copy` | Delete click instructions, restated filters, truncation excuses, AI narration and greetings |
   | `hand-drawn-svg-icon` | Use Lucide icons; mark official SSO logos `data-brand-logo` and charts `data-chart` |
   | `invisible-ghost-button` | Give text buttons a 1px border (`.btn` / `outline`); reserve ghost for icon-only buttons |
   | `two-line-table-cell` | Keep 1 row = 1 line; move secondary values to a column, drawer or `?` tooltip |
   | `badge-flood` | Cap row/cell/header badges at `<=3`, spell out cryptic 1-letter pills (`C 1` -> `重大 1` or columns), and drop routine green `完全`/`完了` header pills |
   | `hidden-disabled-reason` | Never hide a `disabled` button's reason in `title="..."`; render a concise inline note beside the control |
   | `misaligned-table-action` | Do not put `.num` / right-align on `操作`/`詳細` headers; reserve `.num` (`tabular-nums`) for numeric columns |
   | `heading-caption-habit` | Keep at most one heading subtitle per screen |
   | `gradient-text` | Remove `background-clip: text` / `bg-clip-text`; use solid `--ui-ink` or `--brand-heading` |
   | `decorative-gradient` | Replace vivid gradients with flat `--ui-*` surfaces (charts and neutral shimmer exempt) |
   | `glow-shadow` | Replace colored glow (`shadow-indigo-500/...`, `shadow-[0_0_20px_#...]`) with neutral `--ui-shadow-*` or 1px border |
   | `emoji-in-ui` | Replace emoji with a Lucide icon or plain words |
   | `arrow-suffix` | Drop trailing right-arrow glyphs (`->` / `↗` / `U+2192`) and `<ArrowRight>`/`<ArrowUpRight>`/`<MoveRight>` (`data-lucide="arrow-right"`) from text links and buttons |
   | `excessive-motion` | Remove `hover:scale-*`, `group-hover:scale-*`, `animate-bounce` and non-skeleton `animate-pulse` |
   | `hardcoded-hex-outside-tokens` (WARN) | Replace `bg-[#...]` and odd `mt-[13px]` utilities with `--ui-*` / `--brand-*` tokens |
   | `placeholder-name` (WARN) | Replace 山田太郎, サンプル株式会社, `Acme Corp` with varied synthetic names |
   | `runtime-error` / `horizontal-overflow` / `clipped-grid-control` / `low-contrast-text` / `missing-focus-ring` | Fix JS errors, contain wide tables in `.table-wrap`, add `min-width: 0`, raise contrast `>=3.5:1`, restore `:focus-visible` ring |

3. Re-read for non-automated checks (business terms, 70% main region, `<=5%` accent area, `[tabindex="-1"]` outline suppression, dark-sidebar badge pill contrast) and report token set, archetype/blocks (or triage tier), and `FAIL 0 / WARN n`.

### Step 5: Port to the App Framework (`full` Mode Inside Framework Repositories)

1. Follow `references/framework-porting.md` (or `.ja.md`) after `mocks/<screen>.html` passes Step 4 and Role 4 Gate 1 (`references/adversarial-evaluator.md` on `--slices-dir .dh-work/spec-slices` + `.dh-work/VOCAB-<slug>.md`).
2. Put only `:root` `--ui-*`/`--brand-*` and `@theme inline` mappings in `globals.css`; scope element rules to `.adminRoot` / CSS Modules, set explicit `border-color: var(--ui-border)` against shadcn `* { @apply border-border; }`, and place `next/font` variable classes on `<html>` (never only `<body>`).
3. Bind modals/popovers/tabs/tooltips directly to `@radix-ui/*` primitives styled with `--ui-*`, strip `#demo-controls`, disable unbuilt actions honestly with inline reasons, set `prefetch={false}` on `<Link>` targets that are not built yet, reserve `min-height: 1lh` for field errors, and pass `dashboard-humanizer-check.mjs --follow-imports <route-dir>`, `wiring-check.mjs compare --compare-html mocks/<screen>.html --after <route-dir>`, `render-check.mjs --slices-dir .dh-work/after-slices --contact-sheet <scratch>/port-states.png`, and Role 4 Gate 2 (`references/adversarial-evaluator.md`, never reusing a backend code-review session).

### Do Not

- Do not write a new dashboard from scratch without an archetype, mix token sets, or present before `FAIL 0` without `--allow` on the first turn.
- Do not drop existing links, form field `name`s / `register(...)` bindings or `data-testid`s during `polish` or porting.
- Do not leak env vars, HTTP paths, enum values, `#demo-controls` or fake `setTimeout` saves into production UI.

## Error Handling

| Situation | Response |
| --- | --- |
| `node` unavailable | Tell the user Node.js 18+ is required and report that checks were skipped. |
| Playwright scripts exit 3 | State in one line that Playwright is unavailable and continue with static checks and `catalog.md`. |
| URL scripts exit 4 (or `snapshot-url.mjs` exits 2 on unsafe URL) | Report that the URL could not be loaded (or was blocked by SSRF rules) and audit local source files instead. |
| Checker exits 1 after three fix rounds | Show remaining FAILs and ask via AskUserQuestion: `"Keep fixing or show the mock with known FAILs?" / "修正を続けますか、既知の FAIL を残したまま見ますか？"` (`"Keep fixing" / "修正を続ける"`, `"Show as is" / "このまま見る"`). |
| Checker or wiring-check exits 2 | Fix CLI arguments or paths and rerun. |
| Follow-up turn user explicitly insists on a flagged pattern | Never use `--allow` on turn 1. Only after explaining once and receiving explicit user override, rerun with `--allow <rule-id>` and name each `WAIV` rule. |
| No output directory exists for a mock | Ask once via AskUserQuestion: `"Where should the mock be saved?" / "モックをどこに保存しますか？"` (`"Create ./mocks/" / "./mocks/ を作る"`, `"Current directory" / "現在のディレクトリ"`). |

## Usage Examples

```text
User: 経費申請の承認一覧のモックを作って。ブランド色は #0047AB。
Agent: Mode: full | Tokens: jp-b2b-standard (accent #0047AB)
       Archetype 01-table-list.html + blocks B08, B09, B02, B04, B07, B19
       Checker (--render): FAIL 0 / WARN 0 -> mocks/expense-approvals.html
```

```text
User: この管理画面のAI臭さを検出して修正して (app/admin/invoices)
Agent: Mode: polish | Triage: Light–Medium polish | Tokens: stripe-fintech
       Removed 4-card KPI grid -> count tabs, dropped border-l-4 & font-bold JP headings
       Checker: FAIL 0 / WARN 0 | Wiring: PASS (0 regressions)
```

Verify the skill contract tests after editing tokens, archetypes, blocks or scripts:

```bash
bash <skill-dir>/references/scripts/tests/run_tests.sh
```
