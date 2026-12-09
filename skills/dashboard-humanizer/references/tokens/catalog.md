# Choosing a Token Set

This guide tells the agent building a mock how to pick one of the 11 token sets and how to turn a project's brand instructions into overrides of the three knobs.
All 11 files define exactly the same 55 CSS custom properties (`--brand-*` and `--ui-*`). Replace everything from `/* TOKENS:BEGIN … */` through `/* TOKENS:END */` in a skeleton HTML file with the `:root { … }` block of the chosen file, and the page takes on that set's look.

## 1. Selection Table

| Set | File | Suited screens | Measured from | Row | Radius | Sidebar | Accent | Fonts |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Japanese B2B standard | `jp-b2b-standard.css` | HR, payroll, expenses, requests and approvals, internal back office | SmartHR UI | 42px | 6px | White | `#0077C7` | Noto Sans JP, JetBrains Mono |
| Dense tool | `dev-dense-tool.css` | Developer tools, AI platforms, job runs, logs, ops consoles | GitHub Primer | 34px | 4px | Dark `#151B23` | `#0969DA` | Inter, Noto Sans JP, JetBrains Mono |
| Linear light | `linear-light.css` | Issue trackers, product and project tools, modern SaaS settings | Linear (measured) | 36px | 4px | Subtle gray `#F4F5F8` | Lavender indigo `#525EC4` | Inter, Noto Sans JP |
| Linear dark | `linear-dark.css` | Full dark-mode consoles, monitoring, command-heavy tools | Linear and Raycast (measured) | 36px | 6px | `#0B0C0E` next to a `#0F1012` ground and `#141518` surfaces | Lavender `#828FFF` | Inter, Noto Sans JP |
| Payments | `stripe-fintech.css` | Payments, billing, subscriptions, SaaS revenue | Stripe (measured) | 38px | 6px | Cool slate `#F7F9FC` | Blurple `#533AFD` | Inter, JetBrains Mono |
| Monochrome SaaS | `cal-monochrome.css` | Minimal SaaS, scheduling, booking and account settings | Cal.com and Geist (measured) | 38px | 6px | Zinc gray `#F4F4F5` | Charcoal `#111827` (primary button) | Plus Jakarta Sans, Noto Sans JP |
| Enterprise operations | `ibm-carbon.css` | Core business systems, enterprise operations, contracts, assets | IBM Carbon (Gray 10) | 40px | 0px | Dark shell `#161616` | `#0F62FE` | IBM Plex Sans JP, IBM Plex Mono |
| Data and cloud | `supabase-emerald.css` | Databases, AI pipelines, cloud infrastructure, usage and quotas | Supabase (measured) | 36px | 6px | Dark slate `#11171D` | Emerald `#047857` | Inter, JetBrains Mono |
| Warm operations | `terracotta-warm.css` | Hospitality, retail, restaurants, shifts and HR operations | Original (terracotta accent on cool gray) | 42px | 8px | Cool gray `#F6F7F9` on a white ground | Terracotta `#C2410C` | Plus Jakarta Sans, Noto Sans JP |
| Numbers and commerce | `analytics-financial.css` | Commerce, inventory, revenue reports, numeric audits | Shopify Polaris | 40px | 8px | Neutral gray `#EBEBEB` | `#005BD3` | Inter, Noto Sans JP, JetBrains Mono |
| Field, high contrast | `field-high-contrast.css` | Shop floors, tablets, healthcare, public counters, older users | Japan Digital Agency DADS | 48px | 8px | Light gray `#F2F2F2` with blue selection | `#0017C1` | BIZ UDPGothic, Noto Sans JP (16px body) |

When unsure, decide in this order:

1. Users operate with gloves or tablets, or are not comfortable with IT: `field-high-contrast`.
2. The user asked for dark mode, or the screen runs on a wall monitor or in a dark ops room: `linear-dark`.
3. The main content is developer information such as logs, jobs, code or API keys: `dev-dense-tool` (GitHub-like) or `supabase-emerald` (database, AI and cloud products).
4. The main content is payments, invoices or subscriptions: `stripe-fintech`. Commerce, inventory or other numeric tables: `analytics-financial`.
5. Large enterprise core systems with many forms and strict grids: `ibm-carbon`.
6. Issue, task or product management in a modern SaaS: `linear-light`. A minimal product that wants almost no color: `cal-monochrome`.
7. Hospitality, retail or shift work that should feel warm without a cream background: `terracotta-warm`.
8. Any other Japanese business screen: `jp-b2b-standard`.

When the user names a reference site URL or a product that none of the 11 sets covers, follow `SKILL.md` Step 1: sample its accent, surface polarity, radius and font character, choose the closest set from this table, and override only the three knobs. If the sampled background is a warm color, follow section 3.

## 2. How the Sets Differ

The sets differ in texture, not just in color.

- jp-b2b-standard: White surfaces on a pale cool-gray ground, with short 1–2px shadows only. It uses SmartHR font sizes S (13.7px) and L (19.2px) as they are.
- dev-dense-tool: White ground and white surfaces, divided by `#D1D9E0` rules. Only floating elements (drawers, menus) clearly lift off the page. The sidebar uses Primer dark theme values.
- linear-light: A subtle gray navigation pane next to a white work area, separated by 1px hairlines instead of shadows. The accent is used sparingly on selection and the primary button.
- linear-dark: Near-black ground and slightly lighter surfaces, divided by low-contrast hairlines. No glow, gradient or neon edge; the accent stays a muted lavender indigo.
- stripe-fintech: A cool slate ground with white cards lifted by crisp multi-layer shadows. Amounts and IDs use the monospace font and `tabular-nums`.
- cal-monochrome: Black, white and grays only. The primary button is charcoal; color appears only in status badges.
- ibm-carbon: Square corners everywhere, a dark shell header and sidebar, and a gray-10 work area. Fields have a bottom border, as in Carbon.
- supabase-emerald: A dark slate sidebar with an emerald accent on a light work area. Suited to tables of resources, usage and logs.
- terracotta-warm: White and cool-gray surfaces with a warm terracotta accent and larger radius. The warmth comes from the accent only, never from a cream ground.
- analytics-financial: A neutral Polaris gray (R=G=B) ground, with white cards outlined by `shadow-100` and a 1px inner line. Numeric columns assume `font-variant-numeric: tabular-nums`.
- field-high-contrast: Weak shadows; regions are divided by rules and color differences. Input borders use `#767676` (4.5:1 against white), body text is 16px, and rows are 48px tall so a fingertip can hit them.

The top comment of each file records the source and the values that were measured.

## 3. Mapping a Project's Brand Colors onto the Three Knobs

When the requirements specify brand colors, put them only into the following six variables. Background, borders, text hierarchy and status colors keep the set's values.

| What was specified | Variables to override |
| --- | --- |
| Accent color (buttons, links, selected state) | `--brand-accent`, `--brand-accent-hover`, `--brand-accent-subtle` |
| Heading color | `--brand-heading` |
| Corner roundness | `--radius-base` |
| Information density | `--density-row-h` |

Make `--brand-accent-hover` the accent darkened by 8–10% in lightness, and `--brand-accent-subtle` the accent mixed 6–8% into white (into the surface color for `linear-dark`). After overriding, compute the contrast ratio of `--brand-accent` against the set's `--ui-surface`; if it is below 4.5:1, adjust the lightness.

### Do Not Turn an "Off-White Background" into Warm Cream

Even when the requirements say "off-white", "unbleached" or "ivory", do not set `--ui-bg` to a warm cream such as `#F5F3EE`, `#FAF8F5` or `#EBE7DF` (a high-lightness color with strong red and weak blue). Use a low-chroma cool off-white such as `#F7F8FA` instead. A warm cream ground is a typical sign of an AI-generated admin screen and fails `cream-background` in `dashboard-humanizer-check.mjs`.

Example: the requirements say "off-white background, dark navy headings, cobalt blue accent"

```css
:root {
  /* Keep every value of the set (for example jp-b2b-standard). Override only these 4 variables. */
  --brand-accent: #0047AB;          /* cobalt blue */
  --brand-accent-hover: #003A8C;
  --brand-accent-subtle: #EBF1FA;
  --brand-heading: #14213D;         /* dark navy */
  /* --ui-bg stays #F7F8FA; this color satisfies "off-white" */
}
```

### When a Slide, Print or Landing-Page Background (`#F5F3EE` and Similar) Is Specified

Color guidelines written for presentation decks (`brand.json` and similar), print or corporate landing pages are often pasted straight into admin screen requirements (for example `background #F5F3EE, secondary surface #EBE7DF, headings and sidebar navy #0A1430, accent #2A4CD9`).
Reusing a slide paper color such as `#F5F3EE`, `#EBE7DF` or `#FAF7F0` as the `--ui-bg` of a web admin screen instantly produces the cream-colored look typical of AI-generated screens. Hero gradients from a marketing landing page do not belong on an admin screen either.

Translate the palette for a web admin screen as follows:
- Apply only the core accent (for example `#2A4CD9`) and the dark heading color (for example `#0A1430`) to the three knobs (and to `--ui-sidebar-bg` when a set with a dark sidebar was chosen).
- Keep `--ui-bg` and `--ui-bg-subtle` at the chosen set's cool off-white (`#F7F8FA` and similar) or white. For a warm brand, choose `terracotta-warm` instead of a cream ground.
- Add one line about the translation to the final report (for example "Replaced the slide paper color `#F5F3EE` with the cool off-white `#F7F8FA` for the web admin screen, and applied the navy `#0A1430` and the accent `#2A4CD9`"). Override the background only if the user reads this and asks again for `#F5F3EE` on the admin screen.

## 4. Web Fonts

Every archetype and block loads the fonts of all 11 sets with one Google Fonts link in `<head>`. Keep it as is when copying an archetype:

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=BIZ+UDPGothic:wght@400;700&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+JP:wght@400;500;600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Noto+Sans+JP:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600&display=swap" rel="stylesheet" />
```

- `--ui-font-sans` and `--ui-font-mono` in each set name the web font first and then OS fonts (Hiragino Sans, Yu Gothic UI, Segoe UI, SF Mono and similar). Offline, or when the CDN is blocked, the page falls back to those OS fonts without breaking the layout.
- Latin-first stacks (`Inter`, `Plus Jakarta Sans`) are followed by a Japanese font, so kana and kanji always come from a Japanese face.
- You may delete families the chosen set does not use. Do not add other font families; a font outside the set changes its character.

## 5. Notes on Measurement

- SmartHR grays are slightly warm grays with hues of 31–52 degrees. `jp-b2b-standard` keeps the same lightness and moves the hue to the cool side (around 215 degrees).
- The Polaris primary button is black (`#303030`); blue (`#005BD3`) is the emphasis and link color. `analytics-financial` uses blue for the primary button too. Projects that want a black primary button can use `cal-monochrome` or override the knobs.
- The Linear, Raycast, Stripe, Cal.com, Geist and Supabase values were measured from their public product pages and documentation, not from token packages. They follow the character of those products, not exact brand assets.
- `ibm-carbon` keeps Carbon's 0px radius. Do not override `--radius-base` for this set unless the user asks; square corners are part of its character.
