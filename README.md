# dashboard-humanizer

English | [日本語](README.ja.md) | [Live Interactive Catalog (GitHub Pages)](https://anyoneanderson.github.io/dashboard-humanizer/)

An agent skill that builds single-file HTML mocks of Japanese admin screens and business dashboards that read like human-designed software on the first prompt—and blocks delivery until a static checker reports `FAIL 0`. Works with Claude Code, Codex CLI, Google Antigravity (`agy`), Cursor, and any agent that reads `SKILL.md`.

Left on its own, a coding agent turns an admin spec into warm cream backgrounds, greeting headers with explanatory subtitle paragraphs under every heading, four boxed KPI cards with thick colored side stripes, card-inside-card borders, two-line stacked table cells, borderless ghost text buttons that look unclickable, and backend identifiers leaked as UI labels. Most public UI design skills target marketing landing pages and instruct the model to "add a 1–2 sentence subhead under headings" and "create one signature visual moment per page"—rules that actively make dense operational dashboards noisier.

`dashboard-humanizer` works by subtraction and measured structure instead. It locks the screen layout to 12 full-screen HTML archetypes and 21 composable section blocks, applies 1 of 11 CSS custom-property token sets measured from public design systems and production SaaS tools, isolates mock-only state switchers inside `#demo-controls`, and verifies the output with a zero-dependency Node.js checker (`dashboard-humanizer-check.mjs`).

![Before and After: Typical AI-generated admin slop vs dashboard-humanizer](docs/images/hero-before-after.png)

## Install

Install globally with the `skills` CLI:

```bash
npx skills add anyoneanderson/dashboard-humanizer -g -y
```

Or install directly as a Claude Code plugin:

```bash
claude plugin install dashboard-humanizer --marketplace anyoneanderson/dashboard-humanizer
```

For Codex CLI:

```text
$skill-installer install https://github.com/anyoneanderson/dashboard-humanizer/tree/main/skills/dashboard-humanizer
```

## 11 Measured Design Token Sets

Every archetype and section block references the same 55 CSS custom properties (`--ui-*` and `--brand-*`) with zero hardcoded hex colors outside `/* TOKENS:BEGIN */ … /* TOKENS:END */`. Project brand colors override only the accent, heading/sidebar, corner-radius, and row-height knobs—translating slide-deck or print cream backgrounds (`#F5F3EE`) into crisp cool off-white or dark work surfaces automatically.

![Same analytics archetype rendered across 4 contrasting token systems](docs/images/tokens-showcase.png)

| Token File | Target Screens | Measured Basis & Character |
| --- | --- | --- |
| `jp-b2b-standard.css` | Japanese B2B back office | SmartHR UI-measured: white nav, `#0077C7`, 6px radius, 42px rows |
| `dev-dense-tool.css` | Developer & ops consoles | GitHub Primer-measured: `#151B23` dark nav, `#0969DA`, 4px radius, 34px rows |
| `linear-light.css` | Issue trackers & product SaaS | Linear light-measured: `#F4F5F8` subtle nav, 1px hairlines, `#525EC4`, 36px rows |
| `linear-dark.css` | Full dark-mode monitoring & dev tools | Linear dark-measured: `#0F1012` canvas, 1px hairlines, `#828FFF`, zero neon glow |
| `stripe-fintech.css` | Payments, billing & SaaS revenue | Stripe-measured: `#F7F9FC` cool slate, crisp layered shadows, `#533AFD`, 38px rows |
| `cal-monochrome.css` | Scheduling & monochrome SaaS | Cal.com-measured: `#111827` charcoal primary CTA, color restricted to status badges |
| `ibm-carbon.css` | Enterprise core operations | IBM Carbon Gray 10-measured: `0px` sharp corners, `#161616` shell, `#0F62FE` |
| `supabase-emerald.css` | Data, AI & cloud infrastructure | Supabase-measured: `#11171D` dark slate nav, emerald `#047857`, 36px rows |
| `terracotta-warm.css` | Retail, HR & hospitality operations | White/cool-gray surfaces (never cream) paired with warm terracotta `#C2410C` |
| `analytics-financial.css` | Commerce, inventory & financial audit | Shopify Polaris-measured: `#EBEBEB` nav, `#005BD3`, 8px radius, 40px rows |
| `field-high-contrast.css` | Warehouse tablets, healthcare & counters | Japan Digital Agency DADS-measured: 16px body, 48px rows, high-contrast `#0017C1` |

## 33 Composable Patterns (12 Archetypes + 21 Blocks)

Rather than dumping 30+ full screens into a flat folder, patterns are split into two tiers: **Tier 1** chooses one screen archetype for the primary 70% work region, and **Tier 2** adds only the states and secondary controls that screen actually needs. Browse every archetype and block with live 11-token switching in the [Interactive GitHub Pages Catalog](https://anyoneanderson.github.io/dashboard-humanizer/).

![4 screen archetypes: dense table list, batch import wizard, kanban board, and AI data assistant chat](docs/images/archetypes-showcase.png)

### Tier 1: Screen Archetypes (`references/archetypes/`)

| Code | File | Primary Work Region |
| --- | --- | --- |
| `01` | `01-table-list.html` | Count tabs, search/filter toolbar, strict single-line-per-row dense data table |
| `02` | `02-master-detail.html` | Master list paired with a `1px` hairline-divided detail inspector (no nested cards) |
| `03` | `03-stream-progress.html` | Live job progress steps and dark monospace log stream (developer/ops tools only) |
| `04` | `04-single-form-drawer.html` | Single-column settings form with `?` field tooltips, sticky save bar, and right drawer |
| `05` | `05-minimal-auth.html` | Centered 380px B2B sign-in (36px mark + 22px brand lockup, official SSO logos, no legal footer) |
| `06` | `06-entity-detail.html` | Breadcrumb, action header, tabs, `<dl>` definition grid, and child table with right-edge totals |
| `07` | `07-analytics-report.html` | Period toolbar, `1px`-divided two-row metric header, main trend chart, breakdown table |
| `08` | `08-batch-import-wizard.html` | Light-surface 3-step business CSV import with row-level decisions and table pagination |
| `09` | `09-kanban-board.html` | Four status lanes separated by `1px` vertical rules with compact cards and detail drawer |
| `10` | `10-permission-matrix.html` | Single-line feature-by-role checkbox matrix with `?` risk tooltips and unsaved-changes bar |
| `11` | `11-calendar-schedule.html` | Date navigation and resource-by-time-slot schedule grid |
| `12` | `12-ai-assistant-chat.html` | Grounded AI data assistant: thread list, source chips + `1px` answer tables, file-attach `<textarea>` composer |

### Tier 2: Section Blocks (`references/blocks/`)

| Catalog File | Included Blocks |
| --- | --- |
| `states-and-feedback.html` | `B01` empty-initial, `B02` empty-filtered (no restated filter prose), `B03` `1px` inline-banner, `B04` destructive confirm-dialog, `B05` 5-row table skeleton, `B06` partial-error-retry, `B07` bordered-undo action-toast |
| `data-and-actions.html` | `B08` bulk-action-bar, `B09` filter-popover, `B10` top `1px` inline-summary-strip (screen-level primary metrics), `B11` vertical audit-timeline, `B12` code-markdown-preview, `B13` command-palette-dialog, `B21` right-edge `<tfoot>` table-total-footer (table-scoped secondary sums) |
| `forms-and-settings.html` | `B14` file-dropzone, `B15` 7-column api-key-row-list table, `B16` slim-step-header, `B17` member-role-list, `B18` top-ruled danger-zone-section, `B19` bottom-right `#demo-controls` panel, `B20` file-attach right-docked `ai-chat-panel` |

## 4-Role Pipeline, Adversarial Evaluator (`D01`–`D16`), and Multi-State Verification (`FAIL 0`)

`SKILL.md` supports four entry modes (`full` HTML spec + Stage-2 framework porting to React / Next.js / Astro / Vue, `subpage` child-screen builds under locked `--ui-*` tokens, `polish` in-place de-slopping of live URLs or `.tsx`/`.module.css` routes, and read-only `audit`). To prevent TypeScript/API plumbing or backend code reviewers from normalizing leaked enums and dense badge clutter, builds separate four roles (`references/adversarial-evaluator.md`): **Role 1 (Admin UI & Domain Director)** locks tokens, 70% archetype and `wiring-check.mjs` baseline; **Role 2 (Business Vocabulary & Copy Subtraction Auditor)** writes `.dh-work/VOCAB-<slug>.md` translating configs/enums/UUIDs and surfacing inline `disabled` button reasons; **Role 3 (Admin Subtraction Designer)** subtracts a single-file HTML spec (`mocks/<screen>.html` or `.dh-work/<slug>-spec.html`) at `1440×900` & `1024×768` before `.tsx` wiring; and **Role 4 (Independent Adversarial Evaluator)** — running in a clean non-backend session on native `1:1` `--slices-dir` PNGs (never `--contact-sheet` alone) — gates both **Gate 1** (pre-port HTML) and **Gate 2** (ported multi-state route) against the 16-Point Admin Deduction Rubric (`D01`–`D16`):

```bash
# Static check on HTML specs or React / Next.js / Astro / CSS-Module routes
node skills/dashboard-humanizer/references/scripts/dashboard-humanizer-check.mjs path/to/mock.html
node skills/dashboard-humanizer/references/scripts/dashboard-humanizer-check.mjs --follow-imports app/(admin)/invoices/page.tsx

# Multi-state headless Chromium check (native 1:1 slices for Gate 1/Gate 2 + contact sheet) and wiring preservation
node skills/dashboard-humanizer/references/scripts/render-check.mjs http://127.0.0.1:3000/admin/invoices \
  --states default,empty,filtered,loading,error,dialog \
  --slices-dir .dh-work/after-slices --contact-sheet ./sheet.png
node skills/dashboard-humanizer/references/scripts/wiring-check.mjs compare --before ./before.json --after app/(admin)/invoices

# Explicitly waive a rule only when the user specifically requested that pattern
node skills/dashboard-humanizer/references/scripts/dashboard-humanizer-check.mjs --allow kpi-card-grid path/to/mock.html
```

| Category | Enforced Rules |
| --- | --- |
| Color & Decorative Restraint | `cream-background` (warm paper hex on web canvases), `side-stripe-border` (`>=2px` left/right accent stripes on cards or selected rows), `gradient-text`, `decorative-gradient` (multi-hue gradients outside charts), `glow-shadow` (colored neon shadows), `hand-drawn-svg-icon` (inline `<svg>` without `data-brand-logo` or `data-chart`) |
| Layout & Operational Density | `kpi-card-grid` (3–5 boxed top KPI cards or stacked >5-cell metric strips), `badge-flood` (`>=4` pills per row/cell/header, cryptic `C 1`/`H 10` abbreviations, or routine green completion pills), `nested-boxed-cards` (3+ levels of bordered containers), `two-line-table-cell` (stacked `.cell-sub` or mixed total + sub-badge cells), `misaligned-table-action` (`.num` right-aligned `操作`/`詳細` headers), `overloaded-meta-bar` (5+ horizontal metadata items), `inline-metric-dump` (3+ figures dumped in one sentence or heading/toolbar count captions) |
| Typography, Controls & Symbols | `tiny-jp-text` (`<12px` text or sidebar count pills), `heavy-jp-heading` (overuse of `font-weight >= 700`), `invisible-ghost-button` (borderless ghost buttons carrying text labels), `hidden-disabled-reason` (`disabled` buttons hiding their reason in `title="..."` only), `verbose-action-button` (`>18` full-width units or `(残りN件)` button labels), `arrow-suffix` (trailing `→` or decorative arrow icons on buttons/links), `emoji-in-ui` |
| Anti-Narration & Vocabulary | `redundant-heading-caption` (restated heading descriptions), `heading-caption-habit` (repeated `<p>` subtitles under headings), `ui-tutorial-copy` (click tutorials and AI report prose walls), `leaked-backend-jargon` (env vars, config `key: value`, parenthesized enums, engine semver, full 36-char UUIDs, and demo toggles outside `#demo-controls`) |

## Testing the Skill

Verify all 11 token sets × 12 archetypes + 21 blocks, `.tsx`/`.module.css` checks, browser render harness, wiring checks, and bilingual documentation parity:

```bash
bash skills/dashboard-humanizer/references/scripts/tests/run_tests.sh
```

## Related Skills (`humanizer` Series) & License

- [landing-humanizer](https://github.com/anyoneanderson/landing-humanizer) ([Live Catalog](https://anyoneanderson.github.io/landing-humanizer/)) — 101 spatial/visual parts and 10 token sets for Japanese landing pages, brand sites, and corporate sites
- [video-humanizer](https://github.com/anyoneanderson/video-humanizer) ([Live Catalog](https://anyoneanderson.github.io/video-humanizer/)) — 14 Hero Cinema & Living-Still (`静中動`) web video styles, zero-credit `<canvas>` moving storyboard gate, and Kling / Veo integration
- `copywriting-humanizer` & `ja-humanizer` in [anyoneanderson/agent-skills](https://github.com/anyoneanderson/agent-skills) — Japanese & English landing-page copywriting and technical prose de-slopping

Released under the [MIT License](LICENSE).
