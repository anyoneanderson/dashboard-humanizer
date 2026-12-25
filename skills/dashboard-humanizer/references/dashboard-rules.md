# Design Rules for Japanese Admin Screens

These are the rules an agent follows when writing a single-file HTML mock of a Japanese admin screen or dashboard.
The rules fall into six groups: choosing the words shown on screen (section 1), preventing a cheap look (section 2), not adding too much (section 3), Japanese typesetting (section 4), focus and hit areas (section 5), and layout conventions for figures, metadata, buttons and specific archetypes (section 6).
Each rule ends with the rule ID that `references/scripts/dashboard-humanizer-check.mjs` detects. Rules without an ID are not machine-checked; reread the mock yourself before presenting it.

## 1. Keep Backend Terms off the Screen

A mock is usually preceded by technical discussion or a spec. Environment variable names, API paths, function argument names and development schedule notes from that discussion must not be copied into the screen's headings, descriptions, column names, sidebar or buttons. The screen is used by business staff; replace those terms with words that mean something to them.

### 1.1 Replacement Table

| Term from the conversation or spec | Example that must not appear | Words to show instead |
| --- | --- | --- |
| Environment variable name | Heading "`AGENT_RUN_POLICIES` の設定" | 「実行ルール」 (run rules) |
| Environment variable name | Column "`MAX_RETRY_COUNT`" | 「再試行の上限」 (retry limit) |
| HTTP path | Heading "`GET /runs/:id/events`" | 「実行の記録」 (run history) |
| HTTP path | Button "`POST /approvals` を送信" | 「承認する」 (approve) |
| Argument name in parentheses | Label "代理実行者（`onBehalfOf`）" | 「代理で実行する人」 (person acting on behalf) |
| Database column name | Columns "`created_at`", "`tenant_id`" | 「登録日時」「契約先」 (registered at, customer) |
| Internal status value | Badge "`PENDING_REVIEW`" | 「確認待ち」 (awaiting review) |
| Config key-value pair | Pill or meta "`consumer: sandbox`" | 「実行環境: 検証用」 (or plain Japanese label) |
| Lowercase enum in parentheses | Labels "アプリ全体（`app`）", "実装モード（`implementation`）" | 「アプリ全体」「実装モード」 (drop the raw enum) |
| Internal engine / version string | Metric or header "`typesafe.decision / jev-1.14.0`" | 「判定ルール v1.14」 (fold internal engine IDs into `<details>` diagnostics if needed) |
| Full 36-character UUID inline | "`550e8400-e29b-41d4-a716-446655440000`" | 8-char short ID "`550e8400`" + icon-only copy button (`aria-label="ID をコピー"`) |
| Development schedule | Note "※ Phase 2 で実装予定", "※ 現在はモックデータ" | Do not write it |
| Development schedule | Heading "MVP スコープ" | Do not write it |
| Mock review convenience | Buttons "エラー表示プレビュー", "進行をシミュレート" | Move them into the `#demo-controls` panel (3.5) |

Detected by: `leaked-backend-jargon` (`GET /…`, `POST /…`, upper snake case, config `key: value` strings, argument/enum names in parentheses, engine semver strings, full 36-char UUIDs, demo-only wording)

### 1.2 Where Raw Values May Stay

The contents of a log viewer (`<pre>` or an element with `role="log"`), values the user actually copies such as API keys or repository paths, and variable names the user types into a settings screen of a developer tool (`dev-dense-tool` set) may be shown as they are. Even then, headings and labels use Japanese business words.

### 1.3 When the Request or Spec Names Backend Terms or Demo Switches Directly

Work requests from a coordinator and specs often contain implementation terms or mock review requirements verbatim, such as `状態: queued / running / succeeded / failed`, `実行者 onBehalfOf`, `修正 PR を作成（第8回で提供予定）`, `上部の画面切替`, `エラー表示プレビュー切替` or `進行をシミュレートボタン`.
Treat all of them as functional requirements the mock must reproduce, and translate what the screen shows as follows.

- Do not show argument names or internal status values (`onBehalfOf`, `queued` and so on) in column names or badges; replace them with the business words from section 1.1 (「実行者」, 「待機中」 and so on).
- Do not print schedule notes such as 「第8回で提供予定」 on a button. Make the button `disabled` and place a short inline business reason right beside it (such as 「準備中」 or 「承認権限が必要です」) — never hide a disabled button's reason inside `title="..."` alone (section 6.5).
- Do not place "top screen switcher", "error preview switch" or "simulate progress" in the product's top bar or inside cards. Implement them as buttons inside the `#demo-controls` panel from section 3.5.

## 2. Three Requirements Against a Cheap Look

### 2.1 Use Lucide for Icons

Hand-drawn `<svg>` icons have inconsistent stroke widths and proportions and make the whole screen look cheap. Load Lucide at a pinned version and set the stroke width to 1.75.

```html
<script src="https://unpkg.com/lucide@1.77.0/dist/umd/lucide.min.js" integrity="sha384-fwFZu/W4jQGjDm7nioPLVWVdT/j9eDRcHN7Otg9U/hRD60LEhWduz/qvBAT1A/Q2" crossorigin="anonymous"></script>
<i data-lucide="search"></i>
<script>lucide.createIcons({ attrs: { "stroke-width": 1.75 } });</script>
```

If an external CDN is not allowed, copy Lucide's official 24×24 path definitions into `<svg class="lucide lucide-<name>" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">`. Do not draw paths yourself or substitute emoji. Two kinds of inline `<svg>` are allowed: official provider logos marked `data-brand-logo` (section 6.7) and data charts marked `data-chart`.

Detected by: `hand-drawn-svg-icon`

### 2.2 Give Sample Data the Volume and Shape of Real Work

A table with three rows, or data like 「テスト太郎」 and 「サンプル株式会社」, cannot show whether the density works and looks empty.

- Put 6 to 10 rows in a list.
- Mix realistic names, company names and project names of different lengths (for example 「株式会社ミナトロジスティクス 東日本物流センター」 and 「丸栄」). Do not use cliché dummy names such as 「山田太郎」, 「田中花子」, 「サンプル株式会社」, 「株式会社〇〇」, `Acme Corp` or `John Doe`.
- Give amount, count and date columns `font-variant-numeric: tabular-nums` and right-align them.
- Include one or two rows that are abnormal or need action (for example 「支払期限超過」 or 「同期に失敗（3 回）」).
- Write dates with the year, such as 「2026/12/07 14:32」, and use relative time (「3 分前」) only as a supplement.
- Do not reuse real project, client or repository names found in the user's global settings files (`CLAUDE.md`, `AGENTS.md`, `MACHINE.md` and similar) or in unrelated local directories. Invent fictional names that fit the target product's business domain.

Detected by: `placeholder-name` (WARN)

### 2.3 Vary Spacing and Type Size

When every gap is the same, the reader cannot see which elements form a group.

- Inside a group (label and value, icon and text): `4–8px` (`--ui-space-1`, `--ui-space-2`).
- Between groups (filter bar and table, section and section): `24–32px` (`--ui-space-6`, `--ui-space-8`).
- Use only five type sizes: screen title `--ui-text-xl`, section heading `--ui-text-lg`, body and forms `--ui-text-md`, tables, navigation and buttons `--ui-text-sm`, dates and notes `--ui-text-xs`.

### 2.4 Choose the Dark CLI Log of a Progress Screen by Audience

The dark monospace log viewer in skeleton `03-stream-progress.html` suits screens where engineers and operators follow builds, diagnostics or job output (`dev-dense-tool` set). On business screens for office or field staff (bulk CSV import, bulk invoice issuing and so on), it looks like an exposed debug screen.

- Developers, infrastructure and AI platforms (`dev-dense-tool`): the dark monospace log viewer may be the main region.
- General business, back office and field (`jp-b2b-standard`, `analytics-financial`, `field-high-contrast`): do not place a black terminal frame. Keep a light surface and make "progress bar + processed count (for example 120 件中 84 件完了) + table of error rows that need action" the main region. If the raw log is needed, fold it into `<details>`.

## 3. Do Not Add Too Much

Generative AI tends to fill every available slot with explanations, summary cards, nested boxes and colored badges. The following five rules cut them.

### 3.1 Do Not Put a Caption That Merely Restates the Heading

Writing 「請求書の一覧です」 or 「請求書を確認・管理できます」 under the heading 「請求書一覧」 gives the user nothing new. Delete phrases such as 「〜を確認できます」, 「〜の一覧です」, 「〜を表示します」 and 「〜を管理します」 directly under `h1`–`h3`.

The only caption that may stay is one line about a constraint that leads to an irreversible result or a permission error if the user does not know it.

- Delete: 「メンバーの一覧です。メンバーの追加や編集ができます。」
- Keep: 「削除したメンバーの勤怠記録は 30 日後に消去され、復元できません。」

Even when each caption says something new, a subtitle paragraph under every heading is a habit, not information. At most one `h1`–`h3` in the document may be followed directly by a `<p>` or a `caption`, `subtitle`, `subhead`, `description`, `lead` or `desc` element. Inline banners (`.inline-banner`, `.alert`, `.partial-error`) and the impact sentence of a confirmation `<dialog>` do not count.

Detected by: `redundant-heading-caption` and `heading-caption-habit` (second and later heading captions)

### 3.2 Do Not Line Up Three or Four KPI Cards at the Top

A row of identical cards such as 「総件数 128」「処理中 12」「完了 98」「エラー 3」 is typical of AI-generated screens and pushes the main region (table, detail, log), which should take 70% of the screen, further down. Put counts inside tabs.

- Do not place an introductory summary callout `<p>` or `<div>` right above a metric strip, `<dl>` or `<table>` that repeats 2 or more numeric or ratio figures (`970 件`, `1/3`, `+12.4%`) already shown immediately below. Delete the summary block and let the structured strip, `<dl>` or table carry the figures once.

```html
<div role="tablist">
  <button role="tab" aria-selected="true">すべて <span class="count">128</span></button>
  <button role="tab">要確認 <span class="count">3</span></button>
</div>
```

When the numbers themselves are the main content (a revenue report and similar), use a single two-row metric strip (`B10`, section 6.1) on the same surface as the chart, not cards and not a prose line. Cap `B10` at **one strip of 5 or fewer numeric cells** per screen — never stack multi-row metric strips (`2 rows × 6 cells = 12 metrics`) and never stuff non-numeric model, engine or version strings into metric cells (place string attributes in `<dl>` instead).

Detected by: `kpi-card-grid`

### 3.3 Do Not Put a Bordered Box Inside a Bordered Box

Small cards inside a card double or triple the rules and make the screen noisy. Inside a card, separate parts only with horizontal `border-top: 1px solid var(--ui-border)` lines and spacing. In a detail pane, separating a definition list (`<dl>`) and a code block with a horizontal rule is enough.

Detected by: `nested-boxed-cards`

### 3.4 Use Filled Badges Only for States That Need Action

When every attribute becomes a colored pill badge, the rows that really need attention get buried.

- Cap badges, tags and pills at **3 or fewer (`<= 3`)** inside any single master-list row, table cell, or detail/card header. Never flood a list row or overview header with 4–8 pills.
- Never use cryptic 1-letter badge abbreviations such as `C 1`, `H 10`, `M 1` or `L 1`. Spell out concise Japanese labels (`重大 1`, `高 10`) or split severity counts into dedicated `tabular-nums` table columns.
- Badges with a background color: only states where the user must do something, such as 「失敗」「要確認」「期限超過」「実行中」「重大」「高」. Never attach filled green badges or green status dots to routine completed/normal headers or rows (`● 完了` in a detail header, `網羅率: 完全 (3/3)` green pill, green pills on non-zero issue counts, `実効: 有効` on every normal row); show coverage pills only when coverage is partial or degraded.
- Outline-only labels, or plain text: plain attributes such as plan, department, type, mode or normal completion.
- Solid accent fills (primary button, selected tab, badges) cover 5% of the screen area or less in total.

Do not draw a line of 2px or more (`border-left`, `border-inline-start` in `.css` / `.module.css`, `inset 3px 0 0`, or Tailwind `border-l-2`, `border-l-4`, `border-l-[2..8px]`) on the left or right edge of cards, callouts or selected master-detail rows to show state or selection either (only `blockquote`, `:focus-visible`, and flat 2px active nav/tab indicators without a card box are exempt). Highlight selected master-detail rows with subtle `--brand-accent-subtle` fill + font weight or a `1px` border, and show state with a badge or text color.
When placing count badges or status text on a dark sidebar (`dev-dense-tool` and similar), `--ui-warn-ink` and `--ui-danger-ink` are tuned for light backgrounds; using them as bare text color gives insufficient contrast (around 2.3:1). Always place them with the matching light pill background (`--ui-warn-bg` and similar), or use `--ui-sidebar-muted` / `--ui-sidebar-active-ink`.

Detected by: `badge-flood` (4+ badges in one row/cell/header, 1-letter `C 1`/`H 10` pills, routine green completion pills) and `side-stripe-border` (colored left or right lines)

### 3.5 Keep Mock Review Controls out of the Product Screen

Buttons that exist only to review the mock, such as screen switching, error state reproduction or progress simulation, must not be placed inside the product screen. Gather them in one collapsible panel fixed at the bottom right of the screen.

```html
<details id="demo-controls" data-demo-controls>
  <summary>モック操作</summary>
  <button type="button" data-demo="default" data-demo-state="default" aria-pressed="true">通常表示</button>
  <button type="button" data-demo="empty" data-demo-state="empty" aria-pressed="false">該当 0 件</button>
  <button type="button" data-demo="error" data-demo-state="error" aria-pressed="false">取得失敗</button>
</details>
```

The inside of this panel is excluded from the checks. Writing 「プレビュー」, 「シミュレート」 or 「モック確認用」 outside the panel fails `leaked-backend-jargon`.

Every mock that includes block `B19` also honors URL query parameters on load: `?view=<id>` activates the matching `[data-view="<id>"]` control or view container, and `?state=<state>` (such as `default`, `empty`, `filtered`, `loading`, `error`, `dialog`, `bulk`) clicks or selects the matching `[data-demo-state="<state>"]` or `#demo-controls [data-demo="<state>"]` control after page scripts finish binding. Keep `data-demo-state` and `data-view` values in lowercase kebab-case so `render-check.mjs --contact-sheet` can open every state in parallel tabs without bespoke click scripts.

## 4. Japanese Typesetting

- Do not use text smaller than 12px. At 11px or below, Japanese kanji with many strokes become illegible. Detected by: `tiny-jp-text`
- Cap the weight of headings and Japanese labels at `600` (`--ui-weight-semibold`). At `700` or more, the strokes of complex kanji run together. Detected by: `heavy-jp-heading` (FAIL above 5 occurrences)
- Wrap description paragraphs at `max-width: 42em`. Very long lines make it hard to find the start of the next line.
- Give body text `line-break: strict` so that 「ー」, 「っ」 and 「、」 never start a line.
- Use a line height of 1.6–1.7 for body text and about 1.4 for table cells and buttons.
- Keep the background out of warm cream according to the `cream-background` rule (`tokens/catalog.md` section 3).

## 5. Focus and Hit Areas

Keyboard users must always be able to see where focus is.

- Standard (`jp-b2b-standard`, `dev-dense-tool`, `analytics-financial`): as in SmartHR UI, add `outline: 2px solid var(--brand-accent); outline-offset: 2px;` to `:focus-visible`.
- Field (`field-high-contrast`): as in DADS, add a black 4px `outline` with a yellow (`#FFD43D`) 2px ring inside it so focus is visible on any background.

```css
:focus-visible { outline: 4px solid #000; outline-offset: 2px; box-shadow: 0 0 0 2px #FFD43D; }
```

- Make the hit area of buttons and rows at least `--density-row-h` tall. In `field-high-contrast` this is 48px, which a fingertip or a gloved hand can hit.
- Give icon-only buttons an `aria-label` and show the same wording on hover.
- When JavaScript moves focus to a heading or landmark on view change (`<h1 tabindex="-1">`, `<main tabindex="-1">` and similar), add `[tabindex="-1"]:focus, [tabindex="-1"]:focus-visible { outline: none; }` so a blue focus ring does not stay around the heading.

## 6. Layout Conventions for Figures, Metadata, Buttons and Archetypes

These rules come from reviewing mocks that passed sections 1 to 5 and still read as generated. Each one names the archetype or block it applies to.

### 6.1 Do Not Dump Several Figures into One Line of Prose

A sentence or heading-side span that strings figures together, such as `<p>128 件中 3 件が要確認・合計 ¥4,820,000・最終同期 14:32</p>` or `<span>8件・合計 ¥1,240,000</span>` next to `h2`, makes the reader parse prose to find a number.

- List screens (`01`): do not add a summary line above the table. Put counts in the tabs.
- Screen-level primary summary (`07`, `B10`): when the numbers are the main takeaway of the view or tab (analytics, diagnosis report breakdown, account-wide credit and contract scale), place `B10` at the top. Each metric is two rows, a 12px label on top and a 20–24px `tabular-nums` value below, divided by 1px vertical hairlines.
- Table-scoped secondary sum (`06`, `B21`): when a sum belongs to one child or line-item table rather than the whole screen, place the summed currency/amount column at the **right edge** of the table and put a `<tfoot>` row with a right-aligned label in the immediately preceding `colspan` cell (`tabular-nums`). Never strand a `<tfoot>` total in a middle column with empty cells to its right, and never repeat the exact same total in both `B10` and `B21`.

- Do not place an introductory summary callout `<p>` or `<div>` right above a metric strip, `<dl>` or `<table>` that repeats 2 or more numeric or ratio figures (`970 件`, `1/3`, `+12.4%`) already shown immediately below. Delete the summary block and let the structured strip, `<dl>` or table carry the figures once.

```html
<div class="metric-header">
  <div class="metric"><span class="metric-label">売上合計</span><span class="metric-value">¥4,820,000</span></div>
  <div class="metric"><span class="metric-label">要確認</span><span class="metric-value">3 件</span></div>
</div>
```

Detected by: `inline-metric-dump`

### 6.2 Keep Metadata Bars Short

A horizontal metadata strip with five or six items (owner, created, updated, department, plan, ID) wraps and has no visible order.

- Cap a horizontal metadata strip at `<= 3` items.
- Do not cram free-form AI summary prose, an entity name that already appears in the breadcrumb or `h1`, executor, timestamp, raw 36-char UUID and scanner/module pills into one heterogeneous overview box, and omit developer telemetry bars (`処理時間 456 ms`).
- Put the record name and its actionable status badge together in the `h1` row, and move secondary attributes into a `<dl>` in a side column or drawer (`06`, `02`).

Detected by: `overloaded-meta-bar` (FAIL at 5 or more items in a `meta-bar`, `run-meta` or `status-strip` class; keep to 3 yourself)

### 6.3 Use a Multi-Column Table for Records with Several Attributes

When each record has several dates, owners or statuses (API keys in `B15`: name, masked key, created, last used, creator, status), use a `<table>` with one column per attribute. Do not stack them as two lines of `<br>`-separated text inside `<ul>` rows; the reader cannot compare values down a column.

### 6.4 Keep Matrix Labels to One Line

In a permission or settings matrix (`10`), each row label and column header fits on one line. Move risk notes and caveats into a `?` icon button next to the label that opens a tooltip or popover. Do not place a boilerplate notice at the bottom of the page, such as 「保存した時点で全メンバーに反映されます」; the unsaved-changes bar already tells the user that saving applies the change.

### 6.5 Write Short Action Buttons and Weight Paired Choices

A button label states the action and its object only, in 18 characters or fewer. Conditions and exceptions go in the surrounding text or the confirmation dialog.

- Write: 「125 件を取り込む」, 「さらに表示」
- Do not write: 「要修正の 3 件を除いて 125 件を取り込む」, 「さらに表示（残り 64 件）」, `Load more (64 remaining)`

Do not stuff parenthetical remaining counts (`（残り 64 件）`, `（残り {remaining} 件）`, `(残り12件)`, `(64 remaining)`) into load-more or action buttons; keep the button to `"さらに表示"` and leave total counts in the pager or tab count.

For a yes/no decision placed in each row (validation rows in `08`), give both buttons a visible border, and make the negative choice (「除外」「スキップ」) one size smaller and quieter (secondary text color, no fill) than the positive one.

Never hide the reason a `disabled` button cannot be clicked inside `title="..."` alone (`<button disabled title="...">`), where keyboard, touch and scanning operators cannot read why the action is blocked. Render a concise inline business note beside the disabled primary control (for example 「未承認の明細があるため確定できません」), or omit row actions that do not apply to that record. Keep sidebar navigation honest and legible as well: never leave dead sidebar links that silently fall back to `/` when count is `0`, match nav labels to actual screen capabilities (do not call a job-creation screen `実装履歴`), give nav items `gap: 4–6px; min-height: 36px` with `>= 12px` count pills, and delete internal edition banners (`社内版 v1 / ...`) from the sidebar.

Detected by: `verbose-action-button` and `hidden-disabled-reason`

### 6.6 Do Not Explain How to Click

Users know that clicking a row opens it. Delete tutorial copy such as 「行を押すと詳細が開きます」, 「行を選ぶと切り替わります」 or 「ここをクリックして設定を開きます」. In a filtered empty state (`B02`), do not repeat the filter chips that are already visible above the table; state that nothing matched and offer the clear button.

Detected by: `ui-tutorial-copy`

### 6.7 Kanban Lanes and Sign-In Screens

- Kanban (`09`): separate status lanes with a `1px` vertical `border-right` on each lane except the last. Do not draw a box around each lane.
- Sign-in (`05`): omit legal, copyright and terms footers on a B2B or internal sign-in screen. Use real provider buttons such as 「Google でログイン」 and 「Microsoft でログイン」 on `1px`-bordered surfaces, each with the provider's official logo as an inline `<svg data-brand-logo="google">` (or `microsoft` and so on). Brand logos are the only inline `<svg>` allowed outside Lucide (section 2.1); the `data-brand-logo` attribute marks them for the checker.
- Sign-in brand lockup (`05`): above the form, show the service mark at 36px (icon 20px) next to the service name at 22px and weight 600. Keep the page heading as a visually hidden `<h1 class="sr-only">経理ハブにログイン</h1>` so the lockup is the visual anchor and 「ログイン」 is not repeated in a visible heading.

### 6.8 Give Every Text Button a Border

A borderless text button reads as plain text, and users miss it. Give every button that carries visible text a 1px border (`.btn`, or `.btn.btn--sm` at 28px high with `--ui-text-xs`). Keep the borderless `.btn--ghost` for icon-only buttons (`.btn--icon` with an `aria-label` and no visible text), such as close, more-actions and copy icons. This applies to secondary actions too: 「変更を取り消す」 in a save bar, 「取り込みを中止」 in a wizard footer and 「元に戻す」 in a toast (`B07`) all keep their border.

Detected by: `invisible-ghost-button` (a ghost-class `<button>` with visible text, outside `#demo-controls`)

### 6.9 Keep Table Rows to One Line and Field Notes Behind a Tooltip

- Data tables: 1 row = 1 line at `--density-row-h`. Do not stack a gray `.cell-sub` caption under the main value in a `<td>`, do not mix an unstyled total count with a colored sub-pill inside one cell (`56 件 [未確認 46]` or `%` bar + `要修正 2` — split total and unreviewed counts into separate `tabular-nums` columns), and enforce `white-space: nowrap` on count cells so 3-digit counts (`100 件`) never wrap across 2 lines. Put secondary text attributes in their own column, in parentheses on the same line, or in the detail drawer.
- Column header alignment: never apply `.num` or right-alignment to `操作` or `詳細` action/link column headers (`<th class="num">操作</th>`) while neighboring text columns are left-aligned. Align `操作` / `詳細` headers consistently with their button cells, and reserve `.num` (`text-align: right; font-variant-numeric: tabular-nums`) strictly for numeric quantities, amounts and dates.
- Omitted rows: when a table shows only part of the records, add a pager under the table (`1–20 件 / 全 128 件` on the left, 「前へ」 and 「次へ」 bordered buttons on the right) that actually changes the rows. Do not write prose that explains which rows are hidden, such as 「正常な行は先頭の 5 件だけを並べています」.
- Form fields (`04`, `B14`–`B20`): put the format example in the `placeholder` and the explanation behind a `?` button next to the `<label>` that opens a tooltip on hover and focus (`aria-describedby` pointing at a `role="tooltip"` element). Do not place a gray caption paragraph between inputs.

Detected by: `two-line-table-cell` (`.cell-sub` / `.sub-line` / `.row-sub` or mixed total + sub-badge cells), `misaligned-table-action` (`.num` or right-align on `操作` / `詳細` headers) and `ui-tutorial-copy` (omitted-row excuses)

### 6.10 Do Not Hang Captions beside Headings or at a Toolbar End

- Do not put a status, timestamp or count caption next to an `h1` or `h2`, such as 「直近 8 件」, 「8 カテゴリ・前年を下回ったのは 1 カテゴリ」 or 「この取引先に対する変更 6 件」. Tab counts, the table, its pager and `<tfoot>` already show these numbers.
- Do not end a toolbar with a counts caption such as 「全 12件・期限超過 2件」.
- Report screens (`07`): when the request explicitly asks for an overview or summary text, write one factual line of 60 Japanese characters or fewer that states the scope and the conclusion. Do not narrate as an AI, such as 「〜を診断しました」 or 「人の目での確認が必要です」. Without such a request, omit the prose and rely on the 1px summary strip (`B10`).

Detected by: `inline-metric-dump` (heading rows and toolbar spans) and `ui-tutorial-copy` (AI report narration)

### 6.11 Chat Screens for Business Data

Rules for the AI assistant archetype (`12`) and the docked assistant panel (`B20`):

- No speech-bubble tails, no bright accent-colored user bubbles, no robot icons, avatars or emojis (🤖, ✨).
- No greeting such as 「こんにちは！何でも聞いてください」 and no grid of four suggestion cards. A new conversation shows one short heading and up to three text-only chip buttons with a 1px border.
- User turns sit on the right in a quiet surface (`--ui-bg-subtle` with a 1px border). Assistant turns flow as unboxed text.
- Ground every answer: a one-line source row with 1px source chips (ledger name, record IDs), short factual sentences, and compact 1px-bordered tables or code blocks with one line per row. End with bordered `.btn--sm` follow-up actions.
- The composer is a multi-line `<textarea>` pinned to the bottom. Include file attachment from the start: a `1px`-bordered attach button (`<input type="file" multiple hidden>`), drag-and-drop onto the composer, and a row of removable `1px`-bordered file chips above the `<textarea>` (plus sent file chips on the user turn), alongside the scope picker and send button in the footer. Enter sends and Shift+Enter inserts a line break; do not send while the Japanese input method is still converting.

Detected by: `ui-tutorial-copy` (greetings and robot or sparkle emojis)

### 6.12 Leave Out Decoration That Signals a Generated Screen

- No gradient text (`background-clip: text`). Headings and figures use a solid `--ui-text` or `--brand-heading` color.
- No colored gradients on surfaces, buttons or banners (purple-to-pink, rainbow). A neutral gray skeleton shimmer is fine, and charts may use gradients inside chart selectors or `<svg data-chart>`.
- No colored glow (`box-shadow: 0 0 16px` with an accent color). Elevation uses the token set's neutral `--ui-shadow-*`; focus uses a solid ring such as `0 0 0 3px var(--brand-accent-subtle)`.
- No emoji in product UI text (📄, 🚀, ✅, 👋). Use a Lucide icon or plain words. Text symbols such as `↑`, `↓`, `©`, `™` and `⌘` are allowed.
- No arrow character or arrow icon inside text-bearing links or buttons (「詳細を見る →」, `View all ->`, `<ArrowRight />`, `<ArrowUpRight />`, `<MoveRight />`, `<MoveUpRight />`, `data-lucide="arrow-right|arrow-up-right|move-right"`, `.lucide-arrow-right`). Name the destination or action without the arrow; icon-only `.btn--icon` buttons with `aria-label` and no visible text are exempt, and a Lucide `chevron-right` is used only where the layout needs a disclosure or breadcrumb cue.
- No hover-scale card bounce (`transition-all hover:scale-*`, `animate-bounce`) or continuous `animate-pulse` outside loading skeletons and live status dots. In framework components, avoid arbitrary hex utilities (`bg-[#...]`) and odd off-grid pixel utilities (`mt-[13px]`, `h-[31px]`) that bypass `--ui-*` tokens.

Detected by: `gradient-text`, `decorative-gradient`, `glow-shadow`, `emoji-in-ui`, `arrow-suffix`, `excessive-motion`, `hardcoded-hex-outside-tokens` (WARN)

### 6.13 Wording for Deltas, Completion Messages and Status

- Pair every percentage delta with its comparison basis: write 「前年比 +12.4%」 or put the value in a column headed 「前年比」. Never show a bare 「+12.4%」.
- Match the action button verb and its completion toast: a 「承認する」 button is followed by 「承認しました」, a 「削除する」 button by 「削除しました」. Do not switch to a different verb such as 「処理が完了しました」.
- Never use exclamation marks (`!` or `！`) in product UI headings, labels or status copy.

Not machine-checked; reread the mock for these three before presenting it.

## 7. Adding or Rebuilding a Subpage Inside a Tokenized App (`subpage` Mode)

When an application already defines its `:root` `--ui-*` / `--brand-*` tokens and shared admin shell (`.adminRoot`), run `subpage` mode through the 4-Role Pipeline (`references/unslop-audit.md` section 5 and `references/adversarial-evaluator.md`): inherit existing tokens and shell verbatim, lock Role 2 `.dh-work/VOCAB-<slug>.md` first, draft and subtract the screen in `.dh-work/<slug>-spec.html` at `1440×900` & `1024×768` to pass Role 4 Gate 1 *before* wiring `.tsx` state and API hooks, map the 70% main region to one archetype (`01`–`12`) and needed blocks (`B01`–`B21`) in components + `*.module.css`, and pass `dashboard-humanizer-check.mjs --follow-imports` (`FAIL 0`) plus Role 4 Gate 2 before presenting.
