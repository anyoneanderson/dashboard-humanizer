---
name: dashboard-humanizer
description: |
  Build a single-file HTML mock of a Japanese admin screen or dashboard that reads as a
  real product on the first try. Pick one of 12 screen archetypes (including an AI data
  assistant chat), add only the needed section blocks from a catalog of 21, apply one of 11 design-token sets measured from
  public design systems and products, fill it with realistic Japanese data and Lucide icons, and pass a
  static checker with FAIL 0 before the mock is shown.

  English triggers: "mock up this admin screen", "make a dashboard mock", "HTML mock of the management UI", "build an admin UI mock from this spec"
  日本語トリガー: 「管理画面のモックを作って」「ダッシュボードのモック」「この仕様で画面イメージを HTML で」「管理画面を一枚の HTML で」
license: MIT
---

# dashboard-humanizer — Japanese admin screen mocks without AI slop

Produce one self-contained HTML file per requested screen, or one multi-view HTML file when a flow across several screens is requested. Start from a screen archetype, compose section blocks into it, apply one token set, and pass `references/scripts/dashboard-humanizer-check.mjs` with FAIL 0.

## Language Rules

1. **Auto-detect input language** → output in the same language
2. Japanese input → Japanese output, use `references/*.ja.md`
3. English input → English output, use `references/*.md`
4. Explicit override takes priority (e.g., "in English", "日本語で")

The language rules above govern conversation and reports. Text inside the mock is Japanese unless the user asks for another language, because the rules and the checker target Japanese admin screens.

`<skill-dir>` below means the directory that contains this `SKILL.md`.

## Files

| Path | Use |
| --- | --- |
| `references/tokens/catalog.md` | Choose a token set; map brand colors onto the three knobs; web font link |
| `references/tokens/*.css` | The 11 token sets below; each defines the same 55 custom properties |
| `references/dashboard-rules.md` | Wording, sample data, subtraction, typesetting and focus rules |
| `references/parts-index.md` | When to use each of the 33 patterns (12 archetypes and 21 blocks), and common combinations |
| `references/archetypes/*.html` | Tier 1: 12 screen archetypes (table below) |
| `references/blocks/*.html` | Tier 2: 21 section blocks in three catalog files (table below) |
| `references/scripts/extract-url-tokens.mjs` | Sample knob values from a reference URL (needs Playwright) |
| `references/scripts/dashboard-humanizer-check.mjs` | Static checker; must exit 0 before you present |
| `references/scripts/tests/run_tests.sh` | Contract tests for tokens, archetypes, blocks and checker rules |

Read `references/dashboard-rules.md` (or `.ja.md`) in full before Step 2 of every run.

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

### Step 1: Choose the Token Set

1. Look for a reference in the conversation: a site URL, a screenshot, a product the user named, or brand colors in a spec.
2. External design system or brand lookup: if the user names a product or brand that none of the 11 token sets covers, or asks for outside visual inspiration, and design-system or UI-reference catalog tools are connected in this session, query them for that reference. Otherwise, with a URL, run `extract-url-tokens.mjs` (item 4). From either source, read only four things: the accent color, the surface polarity (light or dark ground), the corner radius and the font character (geometric sans, humanist sans, monospace-heavy). Discard marketing-only styling such as hero gradients, glow and warm cream paper backgrounds. Choose the closest built-in set with item 5, then apply the extracted values to the `--brand-*` knobs and `--radius-base` only. If no such tool is connected, skip this item without asking.
3. If no reference exists and the user has not said to choose freely, ask one question with AskUserQuestion and nothing else at this step:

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

   The user can also type a URL, a product name or brand colors as a free answer. Narrow the group to one set with `catalog.md` section 1.
4. If the user gave a URL, run:

   ```bash
   node <skill-dir>/references/scripts/extract-url-tokens.mjs <url>
   ```

   Exit 0 prints a `:root` block. Copy only the knob variables from it: accent (`--brand-accent`, `--brand-accent-hover`, `--brand-accent-subtle`, `--brand-heading`), corner radius (`--radius-base`) and density (`--density-row-h`). Exit 3 means Playwright is missing; tell the user in one line and continue without it. Exit 4 means the page did not load; continue without it.
5. Pick the token set with the decision order in `catalog.md` section 1 (field use first, then dark mode, developer content, payments and numbers, enterprise, modern product tools, warm operations, otherwise Japanese B2B). Keep the Google Fonts `<link>` from the archetype (`catalog.md` section 4); offline, the stacks fall back to OS fonts.
6. If brand colors were given (including hex palettes copied from slide decks, `brand.json` or print guidelines), map only the brand accent and the dark heading or sidebar color onto the knobs with `catalog.md` section 3. Never copy a slide or paper warm cream (`#F5F3EE`, `#FAF8F5`, `#EBE7DF` and similar) into `--ui-bg`; keep the chosen set's cool off-white or white and note the translation in one line.

Record the choice in one line for the final message, for example `Tokens: jp-b2b-standard (accent overridden to #0047AB)`.

### Step 2: Clean the Vocabulary and Pick the Parts

1. List every term from the conversation that may reach the screen: environment variables, HTTP paths, argument names, column names, internal status values and development-phase notes.
2. Replace each with a business term using `dashboard-rules.md` sections 1.1 to 1.3. Even when the request names internal identifiers, phase notes, a top screen switcher or preview toggles, satisfy the functional requirement, translate visible labels into Japanese business terms, and place every preview or switcher control inside `#demo-controls`. Keep raw technical values only inside log viewers and values the user copies (section 1.2).
3. Write what the screen is for in one sentence from the user's point of view (for example 「未承認の経費申請を見つけて承認する」).
4. Choose the one region that serves that sentence and give it about 70% of the content area. Everything else is secondary.
5. Tier 1: always lock the layout to one of the 12 archetypes first, using `parts-index.md` section 2. Two choices need care:
   - A job or import followed while it progresses: `03-stream-progress.html` only for developer or ops tools; `08-batch-import-wizard.html` for non-engineer business batches (rules section 2.4).
   - One record: `02-master-detail.html` when it is read next to its list; `06-entity-detail.html` when it needs its own page with tabs and child tables.
   - AI questions about business data: `12-ai-assistant-chat.html` when the conversation is the screen; block `B20` when an existing screen gets a right-docked assistant panel.
6. Tier 2: list the states and actions the sentence still needs (empty, loading, partial failure, destructive confirmation, bulk actions, filters and so on) and pick only the matching blocks from `parts-index.md` section 3. Do not add a block that does not serve the sentence from item 3.
   - External component or pattern lookup: if the screen needs a domain-specific widget or interaction that none of `B01`–`B21` provides (a seat map, a Gantt bar, a signature pad and similar), and UI component registry or screen-reference catalog tools are connected in this session, query them for structural inspiration only. Rebuild the widget inside the chosen archetype and rewrite every color, font size, shadow and radius to `--ui-*` and `--brand-*` custom properties, so the final HTML still passes the checker with FAIL 0. Do not paste third-party styles, class frameworks or hand-drawn icons. If no such tool is connected, compose the widget from existing blocks and state the gap in the final message.
7. For a screen that combines two archetypes (for example a list with an edit drawer), start from the archetype of the main region and copy only the needed region from the other one.
8. For a multi-screen flow in one HTML file, keep one shared `:root` token block and one app shell (`<aside class="sidebar">`, hidden on the sign-in view), compose each view (`[data-view]` toggled with `hidden`) from its matching archetype, and put screen or state jumpers inside `#demo-controls`. Never add a mock-switcher banner above the product header.

### Step 3: Build the Single HTML File

1. Copy the chosen archetype to the output path (default: the current project's mock directory; ask once if none exists).
2. Replace everything from `/* TOKENS:BEGIN` through `/* TOKENS:END */` with the `:root { … }` block of the chosen token file, then override only the knobs decided in Step 1. Do not rename or drop any variable; archetypes and blocks read all of them.
3. Paste each chosen block: copy from its `BLOCK:Bxx:slug:BEGIN` comment through its `END` comment, plus the CSS rules in the same block file whose selectors that markup uses. Rename classes only when they clash with the archetype's classes.
4. Style new elements only with the shared variables (`--ui-*`, `--brand-*`). Do not add hex colors, pixel font sizes or shadows outside the token block.
5. Icons: keep the pinned Lucide script with SRI (`<script src="https://unpkg.com/lucide@1.77.0/dist/umd/lucide.min.js" integrity="sha384-fwFZu/W4jQGjDm7nioPLVWVdT/j9eDRcHN7Otg9U/hRD60LEhWduz/qvBAT1A/Q2" crossorigin="anonymous"></script>`), write `<i data-lucide="name"></i>`, and keep `lucide.createIcons({ attrs: { "stroke-width": 1.75 } })`. Never hand-draw `<svg>` paths; the only exceptions are official provider logos marked `<svg data-brand-logo="google">` on sign-in buttons and data charts marked `<svg data-chart>`.
6. Data: follow `dashboard-rules.md` section 2.2. Lists get 6 to 10 rows with names of varied length, right-aligned `tabular-nums` numbers, full dates, and one or two rows that need action. Never borrow real project, client or repository names from global user config files (`CLAUDE.md`, `AGENTS.md`, `MACHINE.md`) or unrelated local directories; invent clean synthetic names for the target domain.
7. Subtract before you add (rules section 3):
   - no explanatory `<p>` that restates an `h1` to `h3`;
   - no row of three or four KPI cards; put counts in tabs or block `B10`;
   - no bordered box inside a bordered box; separate with `border-top` and spacing;
   - filled badges only for states that need action;
   - no colored left or right stripe of 2px or more;
   - no figures strung together in a `<p>` or heading-side span; use tab counts, `B10` at the top for primary screen summaries, or `B21` (rightmost numeric column + adjacent right-aligned `<tfoot>`) for secondary table-scoped sums, without duplicating the same figure in both (rules section 6.1);
   - no horizontal metadata strip of more than 3 items; status goes in the `h1` row, the rest in a side `<dl>` (rules 6.2);
   - records with several dates, owners or statuses go in a multi-column `<table>`, not two-line `<br>` list rows (rules 6.3);
   - matrix labels stay on one line, caveats go behind a `?` tooltip, and no boilerplate notice sits at the page bottom (rules 6.4);
   - button labels of 18 characters or fewer; paired row decisions are both bordered, with the negative one smaller and quieter (rules 6.5);
   - no copy that explains clicking, and no restated filter chips in `B02` (rules 6.6);
   - kanban lanes divided by 1px `border-right`; sign-in without legal footers and with bordered provider buttons carrying `<svg data-brand-logo="...">` logos (rules 6.7);
   - text buttons always keep a 1px border (`.btn`, `.btn--sm`); borderless `.btn--ghost` is only for icon-only `.btn--icon` buttons with `aria-label` (rules 6.8);
   - data tables keep 1 row = 1 line (no `.cell-sub` second line) and show omitted rows with a pager (`1–20 / 128 件` plus prev and next), not prose; form field notes go behind a `?` tooltip, not gray text between inputs (rules 6.9);
   - no status, timestamp or count caption beside an `h1` or `h2` or at a toolbar end; a requested report overview is one factual line of 60 Japanese characters or fewer, without AI narration (rules 6.10);
   - no gradient text, colored gradients, colored glow shadows, emoji, or trailing `→` on links and buttons (rules 6.12);
   - percentage deltas always name their basis (「前年比 +12.4%」), completion toasts reuse the button verb (「承認する」 then 「承認しました」), and no `!` or `！` in UI copy (rules 6.13);
   - chat screens (`12`, `B20`): no bubble tails, bright accent user bubbles, robot icons or emojis, greetings such as 「何でも聞いてください」 or four-card suggestion grids; ground answers with source chips and 1px tables, and support file attachment (button, drop, removable chips) in the `<textarea>` composer (rules 6.11).
8. Put every mock-only control (state switching, error reproduction, progress simulation, opening a dialog for review) inside the `B19` panel, `<details id="demo-controls" data-demo-controls>`, fixed at the bottom right. Nothing mock-only may appear outside it.
9. Keep the file self-contained: inline CSS and JavaScript, no build step, opens with a double-click.

### Step 4: Check, Fix and Present

1. Run the checker on the output:

   ```bash
   node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs <output.html>
   ```

   - Exit 0: no FAIL. Continue to item 3.
   - Exit 1: at least one FAIL. Go to item 2.
   - Exit 2: wrong arguments or unreadable file. Fix the command and rerun.
2. For each FAIL, open the reported line, fix the cause using the rule named by the ID, and rerun until exit 0. Fix the markup; do not move product UI into `#demo-controls` to hide it from the checker.

   | Rule ID | Fix |
   | --- | --- |
   | `tiny-jp-text` | Use `--ui-text-xs` (12px) or larger |
   | `cream-background` | Restore the token set's `--ui-bg` |
   | `side-stripe-border` | Remove the stripe; show state with a badge or text color |
   | `nested-boxed-cards` | Drop inner borders; use `border-top` and spacing |
   | `kpi-card-grid` | Move counts into tabs or block `B10` |
   | `redundant-heading-caption` | Delete the caption, or keep one line about an irreversible constraint |
   | `leaked-backend-jargon` | Replace with the business term, or move demo controls into `#demo-controls` |
   | `heavy-jp-heading` | Lower to `--ui-weight-semibold` (600) |
   | `inline-metric-dump` | Move figures into tab counts, a `<tfoot>` row, the pager or the two-row metric header; delete heading-side and toolbar-end captions |
   | `overloaded-meta-bar` | Keep 3 items; move the rest into a side `<dl>` |
   | `verbose-action-button` | Cut the label to action and object, 18 characters or fewer |
   | `ui-tutorial-copy` | Delete click instructions, restated filters, omitted-row excuses, AI narration and chat greetings |
   | `hand-drawn-svg-icon` | Use `<i data-lucide>`; mark official logos `data-brand-logo` and charts `data-chart` |
   | `invisible-ghost-button` | Give the text button a 1px border (`.btn` or `.btn--sm`); keep ghost only on icon-only buttons |
   | `two-line-table-cell` | Move the second line into its own column, parentheses on the same line, a drawer or a `?` tooltip |
   | `heading-caption-habit` | Delete the subtitle under every heading but at most one; let tabs, column headers and controls speak |
   | `gradient-text` | Remove `background-clip: text`; use a solid `--ui-text` or `--brand-heading` color |
   | `decorative-gradient` | Replace the colored gradient with a flat `--ui-*` surface; keep gradients only in charts |
   | `glow-shadow` | Use the token set's neutral `--ui-shadow-*` or a 1px border; keep focus rings at `0 0 0 3px` |
   | `emoji-in-ui` | Replace the emoji with a Lucide icon or plain words |
   | `arrow-suffix` | Drop the trailing `→` or `->`; name the destination or action |
   | `placeholder-name` (WARN) | Replace 「山田太郎」, 「サンプル株式会社」, `Acme Corp` and similar with varied synthetic names |

3. Read the mock once more against the items the checker cannot see:
   - Every heading, column and button uses business words (rules section 1).
   - The main region takes about 70% of the content area.
   - Lists have 6 to 10 realistic rows including one or two that need action.
   - Accent fills (primary button, selected tab, badges) cover 5% of the screen or less.
   - Every block that was added serves the one-sentence purpose from Step 2.
   - `:focus-visible` is visible on every interactive control, while programmatic focus targets (`[tabindex="-1"]`) suppress persistent outlines (rules section 5). On dark sidebars, never place `--ui-warn-ink` or `--ui-danger-ink` text without its light pill background.
4. Present the file path and, in two or three lines: the token set and knob overrides, the archetype and blocks used, and the checker result (`FAIL 0 / WARN n`). If WARN remains, name each one and why it stays.

### Do Not

- Do not start without an archetype, or write a dashboard layout from scratch.
- Do not mix token sets, or edit token values other than the knobs.
- Do not copy styles from external design or component tools as they are; translate them onto the shared custom properties.
- Do not present a mock before the checker exits 0 without `--allow` on the first turn. Never pass `--allow` during an initial generation, even if the prompt marks a `brand.json` or hex palette as confirmed.
- Do not add explanatory text, summary cards, decorative badges or unneeded blocks to fill space.
- Do not show environment variables, HTTP paths, argument names or development notes in product UI.

## Error Handling

| Situation | Response |
| --- | --- |
| `node` is not available | Tell the user the checker needs Node.js 18 or later. Do not present the mock as checked; report that the check was skipped. |
| `extract-url-tokens.mjs` exits 3 (Playwright missing) | Say so in one line and continue with the token set chosen from `catalog.md` section 1. |
| `extract-url-tokens.mjs` exits 4 (page did not load) | Continue without sampled values; mention the URL could not be read. |
| An external design or component tool fails or returns nothing useful | Continue with the closest built-in token set and blocks; mention in one line that the reference could not be used. |
| Checker exits 1 after three fix rounds | Show the remaining FAIL lines and the rule IDs, explain what blocks the fix, and ask how to proceed with AskUserQuestion: `"Keep fixing or show the mock with known FAILs?" / "修正を続けますか、既知の FAIL を残したまま見ますか？"` with options `"Keep fixing" / "修正を続ける"` and `"Show as is" / "このまま見る"`. |
| Checker exits 2 | Fix the path or arguments and rerun; do not treat it as a pass. |
| The request needs a screen no archetype covers | Start from the archetype with the closest main region, compose blocks, and state the gap in the final message. Do not write a layout from scratch. |
| On a follow-up turn, after seeing a clean mock and the explanation once, the user still insists on KPI cards, a warm cream background or another flagged pattern | Never use `--allow` on the first turn (an initial spec pasting `brand.json` cream hex values is always translated via Step 1 item 6). Only on a follow-up turn after the user explicitly overrides your explanation (`catalog.md` section 3, rules section 3.2), rerun with `--allow <rule-id>` (for example `--allow kpi-card-grid`), and name each `WAIV` rule in the final message. |
| No output directory exists in the project | Ask once with AskUserQuestion: `"Where should the mock be saved?" / "モックをどこに保存しますか？"` with options `"Create ./mocks/" / "./mocks/ を作る"` and `"Current directory" / "現在のディレクトリ"`. |

## Usage Examples

```text
User: 経費申請の承認一覧のモックを作って。ブランド色は #0047AB。
Agent: Tokens: jp-b2b-standard (accent #0047AB)
       Archetype 01-table-list.html + blocks B08, B09, B02, B04, B07, B19
       Checker: FAIL 0 / WARN 0 -> mocks/expense-approvals.html
```

```text
User: Make a mock of the job run screen for our AI platform, with live logs.
Agent: Tokens: supabase-emerald
       Archetype 03-stream-progress.html + blocks B06, B12, B19
       Checker: FAIL 0 / WARN 0 -> mocks/job-run.html
```

```text
User: 店舗スタッフが CSV で商品を一括登録する画面を、タブレット前提で。
Agent: Tokens: field-high-contrast
       Archetype 08-batch-import-wizard.html + blocks B14, B16, B03, B19
       Checker: FAIL 0 / WARN 0 -> mocks/product-import.html
```

To verify the skill itself after editing tokens, archetypes, blocks or the checker:

```bash
bash <skill-dir>/references/scripts/tests/run_tests.sh
```
