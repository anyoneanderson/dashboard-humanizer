# Porting an Approved HTML Mock to React, Next.js, Astro and Tailwind CSS

`dashboard-humanizer` builds and checks a zero-dependency single-file HTML mock first (`dashboard-humanizer-check.mjs` exit 0) when creating or rebuilding a screen, even inside a React, Next.js, Astro, Vue or Tailwind CSS repository. Once the HTML spec passes the checker and the user approves it (or waives review), follow this guide to port it onto application components without token drift, shadcn CSS collisions or AI slop regressions. For in-place cleanup of an existing route whose layout already holds, see `references/unslop-audit.md`.

## 1. Why the Single-File HTML Spec Runs First on New Builds

1. **Framework utility defaults pull models toward generic templates.** Writing raw Tailwind and component-library markup from scratch activates memorized SaaS boilerplate (`grid-cols-4 rounded-xl shadow-md border-l-4 p-6 text-gray-500`) before layout hierarchy and density are locked.
2. **Static and multi-state browser checking is deterministic on self-contained HTML.** `dashboard-humanizer-check.mjs --render --contact-sheet` inspects the resolved 55 custom properties, table row density, button borders, contrast, focus rings and every `#demo-controls` state in ~2 seconds without a bundler.
3. **Treat `mocks/<screen>.html` as the contract.** Save the Step 3–4 HTML spec under `mocks/<screen>.html` (or a scratch folder outside the app router), pass `FAIL 0`, and port against that baseline.

## 2. Token Wiring and `next/font` Placement

Copy the chosen `:root { ... }` block (`TOKENS:BEGIN` through `TOKENS:END`, including any Step 1 `--brand-*`, `--radius-base` and `--density-row-h` overrides) verbatim into `app/globals.css` or `src/styles/tokens.css`. Never approximate `--ui-*` values with default Tailwind `gray`/`slate` scales or default spacing steps.

### Tailwind CSS v4 (`@theme`)

```css
/* globals.css — paste ONLY :root custom properties and @theme token mappings here */
@theme inline {
  --color-ui-bg: var(--ui-bg);
  --color-ui-surface: var(--ui-surface);
  --color-ui-bg-subtle: var(--ui-bg-subtle);
  --color-ui-border: var(--ui-border);
  --color-ui-border-strong: var(--ui-border-strong);
  --color-ui-ink: var(--ui-ink);
  --color-ui-ink-secondary: var(--ui-ink-secondary);
  --color-ui-ink-muted: var(--ui-ink-muted);
  --color-brand-accent: var(--brand-accent);
  --color-brand-accent-hover: var(--brand-accent-hover);
  --color-brand-accent-subtle: var(--brand-accent-subtle);
  --color-brand-heading: var(--brand-heading);
  --radius-ui: var(--radius-base);
}
```

### Tailwind CSS v3 (`tailwind.config.ts`)

```ts
extend: {
  colors: {
    ui: {
      bg: 'var(--ui-bg)',
      surface: 'var(--ui-surface)',
      subtle: 'var(--ui-bg-subtle)',
      border: 'var(--ui-border)',
      'border-strong': 'var(--ui-border-strong)',
      ink: 'var(--ui-ink)',
      secondary: 'var(--ui-ink-secondary)',
      muted: 'var(--ui-ink-muted)',
    },
    brand: {
      DEFAULT: 'var(--brand-accent)',
      hover: 'var(--brand-accent-hover)',
      subtle: 'var(--brand-accent-subtle)',
      heading: 'var(--brand-heading)',
    },
  },
  borderRadius: {
    ui: 'var(--radius-base)',
  },
}
```

### Put `next/font` Variables on `<html>`, Never Only on `<body>`

In Next.js App Router (`app/layout.tsx`), attach `next/font` variable classes (`notoSansJp.variable`, `jetBrainsMono.variable`) to `<html>`, not `<body>`:

```tsx
<html lang="ja" className={`${notoSansJp.variable} ${jetBrainsMono.variable}`}>
```

`:root` custom properties resolve on `<html>`. If `--font-noto-sans-jp` is only defined on `<body>`, `--ui-font-sans: var(--font-noto-sans-jp), ...` declared on `:root` resolves to an unset variable and falls back to browser default fonts across portals and `:root`-inheriting elements.

## 3. Staged Migration CSS Isolation and shadcn Coexistence

When adding or upgrading admin routes inside an existing Next.js + Tailwind + shadcn repository:

1. **Keep bare element rules out of `globals.css`.** Put only `:root` `--ui-*` / `--brand-*` definitions and `@theme inline` aliases in `globals.css`. Scope base resets, typography (`background: var(--ui-bg)`, `color: var(--ui-ink)`, `line-break: strict`) and dense table/inspector rules to a CSS Module wrapper class (`.adminRoot` in `admin-shell.module.css`) so public marketing pages and unported routes never inherit admin element rules.
2. **Defend hairlines against shadcn `@layer base { * { @apply border-border; } }`.** Most shadcn setups apply `border-border` globally to `*`. Any `border` or `border-t` utility without an explicit color class silently adopts shadcn's `--border` instead of `--ui-border`. Always declare explicit `border-color: var(--ui-border)` (or `border-ui-border` / `1px solid var(--ui-border)`) on `.table-wrap`, `th`, `td`, section dividers, and `var(--ui-border-strong)` on `.btn` and `.input`.
3. **Split components along archetype regions and `BLOCK:Bxx` boundaries.** Keep dense table, hairline-inspector, sticky-bar and permission-matrix CSS inside `*.module.css` (or Astro scoped `<style>`) consuming `var(--ui-*)`, using Tailwind only for outer flex/grid placement and token-mapped classes. Make grid/flex children carrying inputs or truncated text `min-width: 0` (`min-w-0`) so controls never clip at `1024px`.

## 4. Direct Radix Primitive Binding, Icons and Honest Form States

1. **Bind directly to `@radix-ui/*` primitives instead of pre-padded shadcn wrappers.** Wire modals (`B04`, `B13`), drawers (`04`, `09`), filter popovers (`B09`), tabs (`01`, `06`) and `?` tooltips directly onto `@radix-ui/react-dialog`, `@radix-ui/react-popover`, `@radix-ui/react-tabs` and `@radix-ui/react-tooltip` styled with `--ui-*` surfaces, `--ui-radius-*` and `--ui-shadow-*`. Importing stock `components/ui/card.tsx` or `components/ui/dialog.tsx` wrappers unmodified re-introduces `p-6`, `rounded-xl`, `gap-4` and borderless ghost buttons.
2. **Icons:** Remove the CDN Lucide `<script>` and render the same icon names via `lucide-react`, `lucide-vue-next` or `@lucide/astro` with `strokeWidth={1.75}` and `aria-hidden="true"`. Preserve `<svg data-brand-logo="...">` on SSO buttons and `<svg data-chart>` on charts.
3. **Strip `#demo-controls` (`B19`), guard unbuilt `<Link>` prefetches and keep unwired states honest:** Never ship `#demo-controls` or fake `setTimeout` mock actions to production code. Drive `B01`/`B02` empty states, `B05` skeletons, `B06` retry banners and `B08` bulk bars from real query/mutation state. If a backend mutation is out of scope for the current PR, render the button `disabled` with an honest business status in `title` rather than wiring a deceptive no-op handler. In Next.js App Router (including `next-intl` `<Link>`), Next.js automatically prefetches visible `<Link>` destinations (`?_rsc=...`); add `prefetch={false}` on any sidebar, breadcrumb or row `<Link>` whose target route is not implemented yet so background `404 (Not Found)` prefetch responses do not pollute browser logs or fail `render-check.mjs`.
4. **Reserve `min-height: 1lh` for field validation slots:** Give inline field error elements a fixed `min-height: 1lh` (`font-size: var(--ui-text-xs); color: var(--ui-danger-ink)`) or surface form-level errors in `B03` so validation messages never shift form inputs vertically on submit.

## 5. Anti-Regression Rules During Porting

Run `dashboard-humanizer-check.mjs --follow-imports` directly on the ported `.tsx` / `.jsx` / `.astro` / `.vue` directory (scanning local imported components and `.module.css` / `.css` stylesheets while skipping `:root` token blocks, `node_modules` and `.next`) to block framework regressions:

- No 3–4 KPI cards in `grid-cols-3` / `grid-cols-4` (`kpi-card-grid`), no nested `border rounded-*` cards or inner radius `> max(4px, outer - padding)` (`nested-boxed-cards`), no `.module.css` `2px`+ `border-left` / `border-inline-start` or Tailwind `border-l-2`/`4`/`[2..8px]` stripes (`side-stripe-border`), and no summary callouts repeating 2+ figures right above a metric strip, `<dl>` or `<table>` (`inline-metric-dump`).
- No `font-bold` (`700+`) on Japanese `h1`–`h3` (`heavy-jp-heading`), no `text-[10px]` / `text-[11px]` on Japanese labels (`tiny-jp-text`), no parenthetical remaining counts inside buttons (`さらに表示（残り 64 件）`, `verbose-action-button`), and no arbitrary `bg-[#...]` or odd `mt-[13px]` utilities (`hardcoded-hex-outside-tokens`).
- No `bg-clip-text text-transparent`, non-chart `bg-gradient-to-*` (including arbitrary hex stops like `from-[#2563EB] to-[#7D4AEA]`), colored glow (`shadow-indigo-500/...` or `shadow-[0_0_20px_#7D4AEA]`), emojis, decorative `→` / `↗` arrows or `<ArrowRight />` / `<ArrowUpRight />` / `<MoveRight />` icons on text links and buttons (`arrow-suffix`), borderless text `variant="ghost"` buttons, or `hover:scale-*` / split `group transition-all` + `group-hover:scale-*` / non-skeleton `animate-pulse` (`excessive-motion`).

## 6. Automated Wiring and Multi-State Parity Verification

Before completing the port, run all three checks and confirm zero regressions:

```bash
# 1. Direct static scan on framework route + local ./, ../, @/, ~/ imports (must report FAIL 0)
node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs --follow-imports <app-route-dir>

# 2. Structural & wiring check against the approved HTML spec (pass extra shared component paths after --after if split)
node <skill-dir>/references/scripts/wiring-check.mjs compare \
  --compare-html mocks/<screen>.html \
  --after <app-route-dir> [shared-components-dir ...]

# 3. Headless browser check at 1440x900 & 1024x768 + multi-state contact sheet (add --settle-ms 400 for async hydration)
node <skill-dir>/references/scripts/render-check.mjs <dev-server-url> \
  --states default,empty,filtered,loading,error,dialog \
  --contact-sheet <scratch>/port-states.png
```
