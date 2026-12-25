# Role 4: Independent Adversarial Evaluator Playbook

Use this playbook to run **Role 4 (Independent Adversarial Evaluator)** in `subpage`, `polish` and `full` workflows. Static and headless-DOM scripts (`dashboard-humanizer-check.mjs`, `render-check.mjs` and `wiring-check.mjs`) catch mechanical rule violations, while an independent visual and operational gate stops crowded summary chrome, leaked backend enums, cryptic badge rows and hidden disabled-action reasons from reaching production admin screens.

## 1. Why an Independent Adversarial Evaluator Exists

When a single agent session translates domain terms, subtracts chrome and debugs React state, table columns, TypeScript types and API hooks at once, making `.tsx` compile crowds out visual subtraction. Peer review by a backend or API-contract reviewer — or glancing at a downscaled `--contact-sheet` overview where multi-state `1440×900` screens are shrunk into tiny thumbnails — produces rubber-stamp approvals that miss `2×6` (`12`-cell) stacked KPI strips, `8`-badge master-list rows, cryptic `C 1 / H 10` severity pills, disabled buttons whose reason is hidden inside `title="..."`, and restating `<p>` subtitles under headings.

`dashboard-humanizer` enforces a **4-Role Separation** so vocabulary cleanup, `1440×900` HTML subtraction, framework wiring and visual acceptance never collapse into one pass:

- **Role 1 (Admin UI & Domain Director)** locks the entry mode (`full`, `subpage`, `polish` or `audit`), the `--ui-*` / `--brand-*` token set (or existing repository shell inheritance), the primary `70%` screen archetype (`01`–`12`) plus needed section blocks (`B01`–`B21`), navigation and shell hygiene, and the baseline `wiring-check.mjs extract` manifest.
- **Role 2 (Business Vocabulary & Copy Subtraction Auditor)** produces `.dh-work/VOCAB-<slug>.md` *before* any HTML or JSX is written: translates every backend config key, enum value, internal engine/version string and raw UUID into plain Japanese business terms, deletes restating `h1`–`h3` subtitles and heading-side count commentary, writes concise inline reasons for every `disabled` action button, and condenses any AI or diagnostic report summary into a factual 1-line conclusion (`<= 60` Japanese characters) or structured `<dl>` / `B10` fields instead of meandering prose walls.
- **Role 3 (Admin Subtraction Designer)** builds and subtracts the single-file HTML spec (`mocks/<screen>.html` in `full` mode, or `.dh-work/<slug>-spec.html` importing the app's locked `:root` `--ui-*` tokens in `subpage` and structural `polish` modes) at `1440×900` and `1024×768`, passing `dashboard-humanizer-check.mjs --render` (`FAIL 0`) and exporting native `1:1` slices (`--slices-dir .dh-work/spec-slices`) *before* React/Next.js state, tables and API hooks are wired.
- **Role 4 (Independent Adversarial Evaluator)** is a read-only, zero-code verifier separated from Roles 1–3 and the Framework Porter (`references/framework-porting.md`). It gates **Gate 1** (`.dh-work/spec-slices/` + `.dh-work/VOCAB-<slug>.md` before `.tsx` porting) and **Gate 2** (`.dh-work/after-slices/` across multi-states `default,empty,filtered,loading,error,dialog` at `1440×900` and `1024×768` before PR creation or user presentation), issuing `VERDICT: REJECT` on a single confirmed shell discrepancy or AI-slop tell.

## 2. Context Firewall, Backend-Reviewer Non-Overlap and Exact Inputs

Spawn Role 4 as a fresh read-only subagent with **zero builder context**: pass no git diffs, no commit history, no pull-request narrative and no excuses for why an extra summary strip, badge cluster, raw config key or borderless text button was kept.

Enforce two hard prerequisites before scoring a single slice:

- **Strict Non-Overlap with Backend, BFF, Auth and Security Code Reviewers:** Never reuse an agent session that implemented or reviewed backend APIs, BFF contracts, authentication/RBAC guards, database schemas or scanner internals as the Gate 1 or Gate 2 UI Adversarial Evaluator (prefer a separate CLI or model vendor, such as Codex vs Claude Code or Antigravity). Backend-immersed reviewers treat leaked enum and config strings (`consumer: sandbox`, `typesafe.decision / jev-1.14.0`, raw 36-character UUIDs) as normal domain labels and overlook visual density clutter.
- **Mandatory Role 2 (`.dh-work/VOCAB-<slug>.md`) and Gate 1 HTML Spec Prerequisite:** For `full`, `subpage`, and `Heavy archetype rebuild` (or multi-region structural `polish`), skipping `.dh-work/VOCAB-<slug>.md` or skipping Gate 1 on `.dh-work/<slug>-spec.html` (`mocks/<screen>.html` in `full`) triggers an immediate `VERDICT: REJECT` (`D16-role-skip-and-shell-drift`).

Hand the Adversarial Evaluator **only** these four inputs:

1. **Target screen's native `1:1` viewport slice PNGs** from `render-check.mjs --slices-dir` across states (`default`, `empty`, `filtered`, `loading`, `error`, `dialog` at `1440×900` plus `narrow-1024-01-fold.png` at `1024×768`), or a live local/preview URL inspected directly at `1440×900` and `1024×768`. Judging from `--contact-sheet` thumbnails alone is strictly forbidden.
2. **Approved flagship primary screen's native `1:1` reference slice** (for `subpage` and `polish` inside an existing app) **or** the chosen `references/tokens/<set>.css` + archetype declaration (for greenfield `full` builds).
3. **Role 2 Vocabulary & Subtraction Ledger (`.dh-work/VOCAB-<slug>.md`)** mapping backend identifiers to Japanese business labels, listing inline `disabled` button reasons and confirming deleted heading captions.
4. **Section 3 Shell Dominance Contract and Section 4's 16-Point Admin Deduction Rubric (`D01`–`D16`)** below.

When running in a single-agent host that cannot spawn subagents, enforce a hard sequential boundary: write `.dh-work/VOCAB-<slug>.md`, build `.dh-work/<slug>-spec.html` and export `1:1` `--slices-dir` PNGs, stop all editing, run a dedicated read-only operator-perspective audit pass scoring every slice against `D01`–`D16` (setting aside backend implementation details), and fix every rejected item in HTML before opening `.tsx`, `.astro` or `.vue` files.

## 3. Shell, Token and Archetype Dominance Contract (70% Main Region)

Every child route and polished screen must satisfy two structural invariants:

- **100% Shell and Token Inheritance:** Child screens in `subpage` and `polish` modes must inherit 100% of `:root` `--ui-*` and `--brand-*` custom properties, shared sidebar and header chrome, `--density-row-h` single-line row cadence, `1px` hairline borders (`--ui-border`, `--ui-border-strong` on controls) and button/badge hierarchy from the app's flagship primary screen. Any page-local hex utility, second palette, mismatched row height or unstyled ghost text button triggers `VERDICT: REJECT`.
- **70% Primary Work Region Dominance:** The primary operational region — dense data table (`01`), master-detail split (`02`), job log stream (`03`), settings form (`04`), `<dl>` + child table (`06`), trend chart + breakdown (`07`), import validation table (`08`), kanban lanes (`09`), permission matrix (`10`), schedule grid (`11`) or grounded assistant (`12`) — must occupy roughly `70%` of the `1440×900` and `1024×768` viewport without stacked summary boxes, prose walls or KPI card grids pushing the workspace below the first fold.

## 4. 16-Point Admin Anti-Slop and Subtraction Deduction Rubric

Score every `1440×900` state slice, `narrow-1024-01-fold.png` (`1024×768`) slice and `.dh-work/VOCAB-<slug>.md` entry against all 16 items. Even **one** hit requires `VERDICT: REJECT`.

| # | Item | Visual, Structural or Vocabulary Defect to Reject | Required Subtraction or Fix |
| --- | --- | --- | --- |
| 1 | `D01-heading-caption-and-prose-wall` | Restating `<p class="page-subtitle">` under `h1`–`h3` (`redundant-heading-caption`, `heading-caption-habit`), heading-side count captions (`3 件登録済み`, `全 7 件中 7 件を表示`), or unstructured multi-paragraph AI summary prose walls ("〜という推測にとどまります", "〜お勧めします") above workspace tables or splits. | Delete restating subtitles and heading-side count captions; replace free-form AI prose walls with a 1-line factual conclusion (`<= 60` Japanese chars) or structured `<dl>` / `B10` fields (fold supporting detail into `<details>`). |
| 2 | `D02-kpi-strip-and-card-proliferation` | 3+ boxed top KPI cards (`kpi-card-grid`), stacked multi-row `B10` summary strips (`2 rows × 6 cells = 12 metrics`), or non-numeric engine/model/version strings stuffed into metric cells. | Fold status counts into tab labels (`すべて 55`); when `B10` is warranted, cap at **1 strip of `<= 5` numeric cells** per screen and keep string attributes in `<dl>`. |
| 3 | `D03-overloaded-overview-and-meta-dump` | Heterogeneous overview box mixing prose + duplicated breadcrumb entity name + executor + timestamp + raw UUID + scanner pills, horizontal metadata bars exceeding 3 items (`overloaded-meta-bar`), or developer telemetry bars (`処理時間 456 ms`). | Cap horizontal metadata strips at `<= 3` items, delete entity names already visible in the breadcrumb/`h1`, remove telemetry bars and move secondary attributes to a side `<dl>` or drawer. |
| 4 | `D04-badge-flood-and-routine-green-pills` | `>= 4` badges/tags/pills in one master-list row, table cell or card header (`badge-flood`), filled green badges or status dots on routine normal/completed states (`● 完了` in a detail header, `網羅率: 完全 (3/3)` green pill, green pills on non-zero issue counts, `実効: 有効` on every normal row), or heading-restatement pills. | Keep at most `2–3` badges per row or header; reserve filled color for actionable states (`失敗`, `要確認`, `期限超過`, `重大`), render routine attributes as plain text or quiet outline tags, and show coverage badges only when partial or degraded. |
| 5 | `D05-cryptic-abbrev-and-mixed-table-cells` | Cryptic 1-letter badge abbreviations (`C 1`, `H 10`, `M 1`, `L 1`), two-metric table cells mixing an unstyled total with a colored sub-pill (`56 件 [未確認 46]`, `%` bar + `要修正 2`), 3-digit counts wrapping across 2 lines (`100` / `件`), or 2-line `.cell-sub` cells (`two-line-table-cell`). | Spell out concise Japanese labels (`重大 1`, `高 10`) or use dedicated columns, split total vs unreviewed counts into separate `tabular-nums` columns, keep 1 row = 1 line and enforce `white-space: nowrap` on count cells. |
| 6 | `D06-table-alignment-and-column-rhythm` | Action or link column headers right-aligned with `.num` (`<th class="num">操作</th>` or `詳細`) while neighboring text columns are left-aligned (`misaligned-table-action`), or numeric/amount/date columns missing right alignment and `tabular-nums`. | Align `操作` / `詳細` headers consistently with their button cells (never `.num`), and reserve `.num` (`text-align: right; font-variant-numeric: tabular-nums`) strictly for numeric quantities, amounts and dates. |
| 7 | `D07-leaked-backend-jargon-and-raw-ids` | Raw config/enum/module strings (`consumer: sandbox`, `アプリ全体（app）`, `実装モード（implementation）`, `typesafe.decision / jev-1.14.0`, `GET /api/...`, `UPPER_SNAKE_CASE`) or full 36-character UUIDs printed inline (`leaked-backend-jargon`). | Translate every config/enum label into plain Japanese business terms and render IDs as 8-character short IDs paired with an icon-only copy button (`aria-label`) when full-ID copy is needed. |
| 8 | `D08-hidden-disabled-reason-and-dead-nav` | Disabled action buttons whose reason is hidden only inside `title="..."` (`hidden-disabled-reason`), dead sidebar links that silently point back to `/` when count is `0`, misleading nav labels (`実装履歴` on a job-creation screen), cramped sidebar nav spacing (`gap < 4px` or item height `< 34px`), or internal edition banners (`社内版 v1 / ...`) in the sidebar. | Render a concise inline reason beside disabled primary controls (or omit unavailable row actions), disable or remove unbuilt nav items honestly, match nav labels to actual screen jobs, give sidebar items `gap: 4–6px; min-height: 36px` and delete edition banners. |
| 9 | `D09-side-stripe-and-nested-boxes` | `>= 2px` `border-left` / `inset 3px 0 0` side stripe on cards, callouts or selected master-detail rows (`side-stripe-border`), nested bordered cards (`nested-boxed-cards`), or mismatched nested corner radii (`inner > max(4px, outer - padding)`). | Indicate selected master-detail rows with subtle `--brand-accent-subtle` fill + font weight or `1px` border (no thick left bar), flatten inner boxes to `1px` `border-top` hairlines and align nested radii. |
| 10 | `D10-ghost-arrow-and-verbose-buttons` | Borderless text ghost buttons (`パスをコピー`, `コピー` — `invisible-ghost-button`), trailing arrows or `<ArrowUpRight />` / `<ArrowRight />` icons on text buttons/links (`レポートを見る ↗` — `arrow-suffix`), or `> 18`-unit / `(残り N 件)` button labels (`verbose-action-button`). | Add `1px` `--ui-border-strong` borders to all text buttons (`.btn.btn--sm`), strip decorative arrows from text buttons/links and keep button labels `<= 18` units without remaining-count parentheses. |
| 11 | `D11-unordered-numbering-and-card-grid-escape` | Gratuitous `01 / 02 / 03` zero-padded numbering on unordered panels or settings groups, or LP-style 3-column feature/explanation cards inside an admin workspace. | Remove decorative numbering and structure multi-attribute records as dense tables (`01`), `<dl>` grids (`06`) or single-column settings rows (`04`). |
| 12 | `D12-ja-typesetting-and-tiny-text` | Japanese labels or sidebar count pills `< 12px` (`11px` `.nav__count` — `tiny-jp-text`), `700+` bold Japanese headings (`heavy-jp-heading`), or missing `line-break: strict` / `max-width: 42em` on prose descriptions. | Use `--ui-text-xs` (`12px`) minimum across badges/counts, cap Japanese headings at `--ui-weight-semibold` (`600`) and enforce `line-break: strict` + `max-width: 42em`. |
| 13 | `D13-neon-gradient-glow-and-off-token-hex` | Gradient text (`gradient-text`), decorative surface gradients (`decorative-gradient`), colored glow shadows (`glow-shadow`), warm cream backgrounds (`cream-background`), or hardcoded hex / odd-px classes (`bg-[#...]`, `mt-[13px]`) bypassing `--ui-*` tokens. | Replace with flat `--ui-*` cool/dark surfaces, neutral `--ui-shadow-*` elevation and `:root` token spacing. |
| 14 | `D14-hand-drawn-svg-and-cliche-dummies` | Hand-drawn `<svg>` icons without Lucide `1.75` stroke / `data-brand-logo` / `data-chart` (`hand-drawn-svg-icon`), emoji in UI (`emoji-in-ui`), click-tutorial copy ("行を押すと詳細が開きます" — `ui-tutorial-copy`), cliché dummy names (`山田太郎`, `サンプル株式会社`), or real client/repository names leaked from host instructions. | Use Lucide icons (`stroke-width: 1.75`), mark SSO logos `data-brand-logo` and charts `data-chart`, delete tutorial narration and populate 6–10 realistic fictional Japanese business rows (`株式会社みなと製作所`, `株式会社青葉ロジスティクス`). |
| 15 | `D15-viewport-clip-focus-and-contrast` | Horizontal overflow outside `.table-wrap`, clipped grid/flex controls (`min-width: 0` missing) at `1440×900` or `1024×768`, text or dark-sidebar pill contrast `< 3.5:1`, or missing `:focus-visible` ring across Tab navigation. | Contain wide tables inside `.table-wrap`, add `min-width: 0` to grid/flex children, pair dark-sidebar semantic text with matching light pill fills (`>= 3.5:1`) and restore `:focus-visible` outlines. |
| 16 | `D16-role-skip-and-shell-drift` | Role 2 `.dh-work/VOCAB-<slug>.md` or Gate 1 `.dh-work/<slug>-spec.html` skipped on `full` / `subpage` / structural rebuilds, token/shell/row-height drift across child routes, or reusing a backend/API/security code reviewer as the UI Gate 1/2 Evaluator. | Complete `.dh-work/VOCAB-<slug>.md` and Gate 1 single-file HTML subtraction first, align shell/tokens 100% with the flagship screen and run Gate 1/2 in a clean non-backend Evaluator session. |

## 5. Drop-In Subagent Prompt Template and Verdict Format

Copy the prompt below verbatim when invoking Role 4 at Gate 1 (`.dh-work/spec-slices/`) and Gate 2 (`.dh-work/after-slices/`):

```text
You are Role 4: Independent Adversarial Evaluator for dashboard-humanizer.
You are strictly read-only, operate in a clean operator-perspective session (NEVER a session that implemented or reviewed backend APIs, BFF contracts, auth, or scanner internals), write zero application code, and accept zero builder excuses.
Your mandate is to REJECT the target screen if Role 2 (.dh-work/VOCAB-<slug>.md) or Gate 1 (.dh-work/<slug>-spec.html) was skipped when required, or if even ONE item in the Shell Dominance Contract or 16-Point Admin Deduction Rubric (D01..D16) fails.

Inputs provided (and nothing else):
1. Target native 1:1 viewport slices across states (1440x900 desktop states + narrow-1024-01-fold.png at 1024x768): <path-to-target-slices-dir>
2. Flagship primary screen 1:1 reference slice (or chosen token-set + archetype spec in greenfield full mode): <path-to-flagship-slice-or-token-spec>
3. Role 2 Vocabulary & Disabled-Reason Ledger: <.dh-work/VOCAB-slug.md>
4. Rubric: skills/dashboard-humanizer/references/adversarial-evaluator.md (Section 2, Section 3 & Section 4)

Instructions:
- Confirm this session did NOT implement or review backend, BFF, auth, database, or scanner internals.
- Verify .dh-work/VOCAB-<slug>.md exists and maps all backend enums/configs/UUIDs to Japanese business terms and inline disabled reasons; if skipped on full, subpage, or structural polish, immediately return VERDICT: REJECT [D16-role-skip-and-shell-drift].
- Open and inspect EVERY PNG slice in <path-to-target-slices-dir> at native 1:1 resolution (both 1440x900 and 1024x768) alongside the flagship reference. Never judge from a contact sheet alone.
- Verify 100% shell/token/row-height inheritance and ~70% primary work region dominance on the first fold.
- Score every slice against all 16 rubric items (D01 through D16), checking especially for restating subtitles/AI prose walls (D01), >5-cell or multi-row metric strips (D02), >=4 badges per row or routine green completion pills (D04), cryptic C 1/H 10 pills or mixed total+badge cells (D05), right-aligned .num action headers (D06), leaked config/enum/UUID strings (D07), and title-only disabled reasons or dead sidebar links (D08).
- Return ONLY the structured verdict below:

VERDICT: PASS
(only when 0 defects are found across all 1440x900 and 1024x768 state slices and VOCAB-<slug>.md is complete; list slices inspected and 2-3 factual observations confirming flagship shell parity, 70% workspace dominance, and subtraction cleanliness)

OR

VERDICT: REJECT
- [<slice.png or VOCAB-slug.md>] [<D01..D16>] <exact visual/structural/vocabulary defect observed> -> <exact subtraction or fix instruction>
```

When `VERDICT: REJECT` is returned at Gate 1, Role 3 (Admin Subtraction Designer) and Role 2 (if vocabulary or disabled-reason copy failed) fix `.dh-work/<slug>-spec.html` and `.dh-work/VOCAB-<slug>.md`, re-export `.dh-work/spec-slices/` and re-run Role 4 until `VERDICT: PASS` before `.tsx` porting begins. When `VERDICT: REJECT` is returned at Gate 2, the Framework Porter fixes the route components or `*.module.css`, re-exports `.dh-work/after-slices/` and re-runs Role 4 until `VERDICT: PASS`.
