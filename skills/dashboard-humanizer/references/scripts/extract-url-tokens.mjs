#!/usr/bin/env node
// extract-url-tokens.mjs
// Open a reference URL in a headless browser, sample computed styles, and print
// the shared :root token block (--brand-* and --ui-* variable names).
//
// Usage: node extract-url-tokens.mjs [--json] [--wait <ms>] <url>
// Requires Playwright (the `playwright` or `playwright-core` package and a Chromium build).
// Exit codes: 0 = printed tokens, 2 = usage error, 3 = Playwright unavailable, 4 = page failed to load.

import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const USAGE = 'Usage: node extract-url-tokens.mjs [--json] [--wait <ms>] <url>';

// Defaults from the shared token contract. Values the page cannot supply keep these.
const DEFAULTS = {
  '--brand-accent': '#0F62FE',
  '--brand-accent-hover': '#0043CE',
  '--brand-accent-subtle': '#EDF4FF',
  '--brand-heading': '#0F172A',
  '--radius-base': '6px',
  '--density-row-h': '40px',
  '--ui-bg': '#F7F8FA',
  '--ui-bg-subtle': '#F1F4F8',
  '--ui-surface': '#FFFFFF',
  '--ui-border': '#E2E8F0',
  '--ui-border-strong': '#CBD5E1',
  '--ui-ink': '#0F172A',
  '--ui-ink-secondary': '#475569',
  '--ui-ink-muted': '#64748B',
  '--ui-on-accent': '#FFFFFF',
  '--ui-sidebar-bg': '#F1F4F8',
  '--ui-sidebar-ink': '#1E293B',
  '--ui-sidebar-muted': '#64748B',
  '--ui-sidebar-border': '#E2E8F0',
  '--ui-sidebar-active-bg': '#FFFFFF',
  '--ui-sidebar-active-ink': '#0F172A',
  '--ui-danger-ink': '#B91C1C',
  '--ui-danger-bg': '#FEF2F2',
  '--ui-danger-border': '#FECACA',
  '--ui-warn-ink': '#B45309',
  '--ui-warn-bg': '#FFFBEB',
  '--ui-warn-border': '#FDE68A',
  '--ui-ok-ink': '#15803D',
  '--ui-ok-bg': '#F0FDF4',
  '--ui-ok-border': '#BBF7D0',
  '--ui-info-ink': '#1D4ED8',
  '--ui-info-bg': '#EFF6FF',
  '--ui-info-border': '#BFDBFE',
  '--ui-shadow-xs': '0 1px 2px rgba(15, 23, 42, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.6)',
  '--ui-shadow-sm': '0 4px 12px rgba(15, 23, 42, 0.08), 0 1px 2px rgba(15, 23, 42, 0.04)',
  '--ui-shadow-lg': '0 20px 40px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.06)',
  '--ui-font-sans': '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic UI", system-ui, sans-serif',
};
const JP_FALLBACK = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic UI", system-ui, sans-serif';
const COOL_OFF_WHITE = '#F7F8FA';

function parseArgs(argv) {
  const opts = { json: false, wait: 1500, url: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--wait') opts.wait = Number(argv[++i]);
    else if (a === '-h' || a === '--help') opts.help = true;
    else if (a.startsWith('-')) throw new Error(`Unknown option: ${a}`);
    else if (opts.url) throw new Error('Only one URL can be sampled at a time.');
    else opts.url = a;
  }
  if (opts.url && !/^[a-z][a-z0-9+.-]*:\/\//i.test(opts.url)) opts.url = `https://${opts.url}`;
  if (!Number.isFinite(opts.wait) || opts.wait < 0) throw new Error('--wait needs a non-negative number of milliseconds.');
  return opts;
}

async function loadPlaywright() {
  for (const name of ['playwright', 'playwright-core']) {
    try {
      return await import(name);
    } catch { /* try the next location */ }
    try {
      const req = createRequire(join(process.cwd(), 'noop.js'));
      return await import(pathToFileURL(req.resolve(name)).href);
    } catch { /* try the next location */ }
  }
  return null;
}

function fallbackGuide() {
  return [
    'Playwright was not found, so the page could not be sampled.',
    '',
    'Option 1: install Playwright where you run this script, then retry.',
    '  npm i -D playwright && npx playwright install chromium',
    '  node extract-url-tokens.mjs <url>',
    '',
    'Option 2: sample by hand in the browser DevTools console on the reference page.',
    '  Read getComputedStyle() of: body (background, color, font-family), the main content surface,',
    '  the primary button (background, color, border-radius), a table row (height),',
    '  the sidebar (background, color), and a card or popover (box-shadow).',
    '  Put the values into the :root block of tokens/<family>.css under the same variable names.',
    '',
    'Option 3: skip sampling and pick the closest family in tokens/catalog.md, then override only',
    '  --brand-accent, --radius-base and --density-row-h.',
  ].join('\n');
}

// Runs inside the page. Returns raw samples; the Node side turns them into tokens.
function samplePage() {
  const cs = (el) => getComputedStyle(el);
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = cs(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  const isTransparent = (c) => !c || c === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(c);
  const tally = (values) => {
    const m = new Map();
    for (const v of values) if (v) m.set(v, (m.get(v) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, count }));
  };
  const effectiveBg = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const bg = cs(n).backgroundColor;
      if (!isTransparent(bg)) return bg;
    }
    return 'rgb(255, 255, 255)';
  };
  const all = [...document.querySelectorAll('body *')].filter(visible).slice(0, 6000);
  const area = (el) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
  const vw = innerWidth;
  const vh = innerHeight;

  // Page background and the main surface (largest non-transparent region that is not the page bg).
  const pageBg = effectiveBg(document.body);
  const bigBgs = all.filter((el) => area(el) > vw * vh * 0.08 && !isTransparent(cs(el).backgroundColor)).map((el) => cs(el).backgroundColor);

  // Text colors.
  const textEls = all.filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1));
  const inkTally = tally(textEls.map((el) => cs(el).color));
  const smallInk = tally(textEls.filter((el) => parseFloat(cs(el).fontSize) <= 13).map((el) => cs(el).color));
  const heading = [...document.querySelectorAll('h1, h2, [role="heading"]')].find(visible);

  // Borders (1px hairlines).
  const borders = [];
  for (const el of all) {
    const s = cs(el);
    for (const side of ['Top', 'Bottom', 'Left', 'Right']) {
      if (s[`border${side}Style`] !== 'none' && parseFloat(s[`border${side}Width`]) === 1 && !isTransparent(s[`border${side}Color`])) {
        borders.push(s[`border${side}Color`]);
      }
    }
  }

  // Primary button: the most frequent chromatic background among button-like elements.
  const buttons = [...document.querySelectorAll('button, [role="button"], a[class*="btn" i], a[class*="button" i], input[type="submit"]')].filter(visible);
  const buttonSamples = buttons.map((el) => {
    const s = cs(el);
    return { bg: s.backgroundColor, color: s.color, radius: s.borderTopLeftRadius, height: el.getBoundingClientRect().height };
  });

  // Radii of controls.
  const controls = [...buttons, ...document.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]), select, textarea')].filter(visible);
  const radii = controls.map((el) => parseFloat(cs(el).borderTopLeftRadius)).filter((n) => Number.isFinite(n) && n < 40);

  // Row heights: table rows first, then list rows.
  let rows = [...document.querySelectorAll('tbody tr')].filter(visible).map((el) => el.getBoundingClientRect().height);
  // Only real rows count. Navigation and list items vary too much to stand in for table density.
  if (rows.length < 3) rows = [...document.querySelectorAll('[role="row"]')].filter(visible).map((el) => el.getBoundingClientRect().height).filter((h) => h >= 28 && h <= 64);

  // Shadows on raised elements.
  const shadows = tally(all.map((el) => cs(el).boxShadow).filter((v) => v && v !== 'none'));

  // Sidebar: a tall, narrow element hugging the left edge.
  const sidebar = all.find((el) => {
    const r = el.getBoundingClientRect();
    return r.left <= 4 && r.width >= 160 && r.width <= 340 && r.height >= vh * 0.6 && ['NAV', 'ASIDE', 'DIV', 'HEADER'].includes(el.tagName);
  });
  let sidebarSample = null;
  if (sidebar) {
    const links = [...sidebar.querySelectorAll('a, button')].filter(visible);
    const active = links.find((a) => a.getAttribute('aria-current') || /active|current|selected/i.test(a.className));
    sidebarSample = {
      bg: effectiveBg(sidebar),
      ink: tally(links.map((a) => cs(a).color))[0]?.value,
      border: cs(sidebar).borderRightColor,
      borderWidth: cs(sidebar).borderRightWidth,
      activeBg: active ? effectiveBg(active) : null,
      activeInk: active ? cs(active).color : null,
    };
  }

  const th = [...document.querySelectorAll('thead th, [role="columnheader"]')].find(visible);

  return {
    title: document.title,
    thBg: th ? effectiveBg(th) : null,
    pageBg,
    surfaceBgs: tally(bigBgs),
    ink: inkTally,
    smallInk,
    heading: heading ? cs(heading).color : null,
    borders: tally(borders),
    buttons: buttonSamples,
    radii,
    rows,
    shadows: shadows.slice(0, 5),
    fontFamily: cs(document.body).fontFamily,
    sidebar: sidebarSample,
  };
}

// ---------------------------------------------------------------------------
// Color helpers (Node side)
// ---------------------------------------------------------------------------

function toRgb(css) {
  if (!css) return null;
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/.exec(css);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  const h = /^#([0-9a-f]{6})$/i.exec(css);
  if (h) return { r: parseInt(h[1].slice(0, 2), 16), g: parseInt(h[1].slice(2, 4), 16), b: parseInt(h[1].slice(4, 6), 16), a: 1 };
  return null;
}
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
const toHex = (css) => { const c = toRgb(css); return c && c.a >= 0.5 ? hex(c) : null; };
const chroma = (c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
const mix = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: 1 });
function luminance(c) {
  const ch = [c.r, c.g, c.b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
function isCream(c) {
  const min = Math.min(c.r, c.g, c.b);
  return min >= 200 && c.r >= c.g && c.g >= c.b && c.r - c.b >= 4 && c.r - c.b <= 24 && c.r - c.g <= 8 && c.g - c.b <= 12 && c.g - c.b >= 1;
}
const median = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

// ---------------------------------------------------------------------------
// Samples -> tokens
// ---------------------------------------------------------------------------

function buildTokens(sample) {
  const tokens = { ...DEFAULTS };
  const measured = new Set();
  const notes = [];
  const set = (name, value, note) => {
    if (!value) return;
    tokens[name] = value;
    measured.add(name);
    if (note) notes.push(`${name}: ${note}`);
  };

  // Backgrounds.
  const pageBg = toRgb(sample.pageBg);
  if (pageBg) {
    if (isCream(pageBg)) set('--ui-bg', COOL_OFF_WHITE, `measured ${hex(pageBg)} is warm cream; translated to cool off-white`);
    else set('--ui-bg', hex(pageBg));
  }
  // Main surface: the brightest large region (cards and tables sit on it).
  const regions = sample.surfaceBgs.map((t) => toRgb(t.value)).filter((c) => c && c.a >= 0.5 && luminance(c) > 0.8);
  const brightest = [...regions, ...(pageBg ? [pageBg] : [])].sort((a, b) => luminance(b) - luminance(a))[0];
  if (brightest) set('--ui-surface', isCream(brightest) ? '#FFFFFF' : hex(brightest));
  // Subtle background: table header first, then any other light neutral region.
  const subtleCandidates = [toRgb(sample.thBg), ...regions];
  const bgSubtle = subtleCandidates.find((c) => c && c.a >= 0.5 && luminance(c) > 0.7 && chroma(c) < 16 && !isCream(c) && hex(c) !== tokens['--ui-surface']);
  if (bgSubtle) set('--ui-bg-subtle', hex(bgSubtle));

  // Ink.
  const bgForContrast = toRgb(tokens['--ui-bg']);
  const ink = sample.ink.map((t) => toRgb(t.value)).find((c) => c && luminance(c) < 0.2);
  if (ink) set('--ui-ink', hex(ink));
  const secondary = sample.smallInk.map((t) => toRgb(t.value)).find((c) => c && chroma(c) < 40 && hex(c) !== tokens['--ui-ink'] && luminance(c) < 0.45);
  if (secondary) {
    const ratio = contrast(secondary, bgForContrast);
    if (ratio < 4.5) notes.push(`--ui-ink-secondary: measured ${hex(secondary)} has contrast ${ratio.toFixed(2)}:1 on --ui-bg; kept the default`);
    else set('--ui-ink-secondary', hex(secondary));
  }
  const headingColor = toRgb(sample.heading);
  if (headingColor && luminance(headingColor) < 0.25) set('--brand-heading', hex(headingColor));

  // Borders.
  const hairline = sample.borders.map((t) => toRgb(t.value)).find((c) => c && luminance(c) > 0.55 && chroma(c) < 30);
  if (hairline) {
    set('--ui-border', hex(hairline));
    set('--ui-border-strong', hex(mix(hairline, toRgb(tokens['--ui-ink']), 0.12)), 'derived: --ui-border mixed 12% toward --ui-ink');
  }

  // Primary button and accent.
  const chromatic = sample.buttons
    .map((b) => ({ ...b, rgb: toRgb(b.bg) }))
    .filter((b) => b.rgb && b.rgb.a >= 0.9 && chroma(b.rgb) >= 60);
  const counts = new Map();
  for (const b of chromatic) counts.set(hex(b.rgb), (counts.get(hex(b.rgb)) || 0) + 1);
  const accentHex = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (accentHex) {
    const accent = toRgb(accentHex);
    const btn = chromatic.find((b) => hex(b.rgb) === accentHex);
    set('--brand-accent', accentHex, 'most frequent chromatic button background');
    set('--brand-accent-hover', hex(mix(accent, { r: 0, g: 0, b: 0 }, 0.16)), 'derived: accent darkened 16%');
    set('--brand-accent-subtle', hex(mix(accent, { r: 255, g: 255, b: 255 }, 0.92)), 'derived: accent at 8% over white');
    const onAccent = toRgb(btn?.color);
    if (onAccent) set('--ui-on-accent', hex(onAccent));
    if (contrast(accent, { r: 255, g: 255, b: 255 }) < 4.5) notes.push(`--brand-accent: ${accentHex} has contrast below 4.5:1 against white text`);
  } else {
    notes.push('--brand-accent: no chromatic primary button found; kept the default');
  }

  // Radius and density.
  const radius = median(sample.radii);
  if (radius !== null) set('--radius-base', `${Math.max(2, Math.min(12, Math.round(radius)))}px`, `median of ${sample.radii.length} controls`);
  const row = median(sample.rows);
  if (row !== null) set('--density-row-h', `${Math.max(32, Math.min(56, Math.round(row)))}px`, `median of ${sample.rows.length} rows`);

  // Shadows: keep only neutral (non-colored) shadows as the medium elevation.
  const neutralShadow = sample.shadows.find((s) => {
    const colors = s.value.match(/rgba?\([^)]*\)/g) || [];
    const neutral = colors.length && colors.every((c) => { const rgb = toRgb(c); return rgb && chroma(rgb) < 40; });
    // Blur radius is the third length of a layer: "<color> x y blur spread".
    const blurs = s.value.split(/,(?![^(]*\))/).filter((l) => !/inset/.test(l)).map((l) => parseFloat((l.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) || [])[2]));
    return neutral && blurs.some((b) => b >= 6);
  });
  if (neutralShadow) set('--ui-shadow-sm', neutralShadow.value);

  // Font stack: keep the site's Latin face, always end with Japanese fallbacks.
  if (sample.fontFamily) {
    const families = sample.fontFamily.split(',').map((f) => f.trim()).filter(Boolean);
    const hasJp = families.some((f) => /hiragino|noto sans jp|yu gothic|meiryo|biz ud/i.test(f));
    const latin = families.filter((f) => !/^"?(sans-serif|system-ui)"?$/i.test(f));
    set('--ui-font-sans', hasJp ? families.join(', ') : [...latin, JP_FALLBACK].join(', '));
  }

  // Sidebar.
  if (sample.sidebar) {
    const sb = sample.sidebar;
    const sbBg = toRgb(sb.bg);
    if (sbBg) set('--ui-sidebar-bg', isCream(sbBg) ? tokens['--ui-bg-subtle'] : hex(sbBg));
    const sbInk = toRgb(sb.ink);
    if (sbInk) {
      set('--ui-sidebar-ink', hex(sbInk));
      set('--ui-sidebar-muted', hex(mix(sbInk, sbBg || sbInk, 0.4)), 'derived: sidebar ink mixed 40% toward sidebar bg');
    }
    if (parseFloat(sb.borderWidth) > 0) set('--ui-sidebar-border', toHex(sb.border));
    if (sb.activeBg) set('--ui-sidebar-active-bg', toHex(sb.activeBg));
    if (sb.activeInk) set('--ui-sidebar-active-ink', toHex(sb.activeInk));
  } else {
    notes.push('--ui-sidebar-*: no left sidebar found; kept the defaults');
  }

  return { tokens, measured, notes };
}

function renderCss(url, title, { tokens, measured, notes }) {
  const line = (name) => `  ${name}: ${tokens[name]};${measured.has(name) ? ' /* measured */' : ''}`;
  const group = (label, names) => [`  /* === ${label} === */`, ...names.map(line)].join('\n');
  const radiusAndShadow = [
    '  --ui-radius-sm: max(2px, calc(var(--radius-base) - 2px));',
    '  --ui-radius-md: var(--radius-base);',
    '  --ui-radius-lg: calc(var(--radius-base) + 4px);',
    line('--ui-shadow-xs'), line('--ui-shadow-sm'), line('--ui-shadow-lg'),
  ].join('\n');
  const type = [
    line('--ui-font-sans'),
    '  --ui-font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;',
    '  --ui-text-xs: 0.75rem;',
    '  --ui-text-sm: 0.8125rem;',
    '  --ui-text-md: 0.875rem;',
    '  --ui-text-lg: 1rem;',
    '  --ui-text-xl: 1.25rem;',
    '  --ui-weight-normal: 400;',
    '  --ui-weight-medium: 500;',
    '  --ui-weight-semibold: 600;',
  ].join('\n');
  const space = ['  --ui-space-1: 4px;', '  --ui-space-2: 8px;', '  --ui-space-3: 12px;', '  --ui-space-4: 16px;', '  --ui-space-6: 24px;', '  --ui-space-8: 32px;'].join('\n');
  return [
    `/* Sampled from ${url}${title ? ` (${title.replace(/\*\//g, '')})` : ''} */`,
    ...notes.map((n) => `/* note: ${n.replace(/\*\//g, '')} */`),
    ':root {',
    group('3 knobs', ['--brand-accent', '--brand-accent-hover', '--brand-accent-subtle', '--brand-heading', '--radius-base', '--density-row-h']),
    '',
    group('background and borders', ['--ui-bg', '--ui-bg-subtle', '--ui-surface', '--ui-border', '--ui-border-strong']),
    '',
    group('text', ['--ui-ink', '--ui-ink-secondary', '--ui-ink-muted', '--ui-on-accent']),
    '',
    group('sidebar', ['--ui-sidebar-bg', '--ui-sidebar-ink', '--ui-sidebar-muted', '--ui-sidebar-border', '--ui-sidebar-active-bg', '--ui-sidebar-active-ink']),
    '',
    group('status (not sampled)', ['--ui-danger-ink', '--ui-danger-bg', '--ui-danger-border', '--ui-warn-ink', '--ui-warn-bg', '--ui-warn-border', '--ui-ok-ink', '--ui-ok-bg', '--ui-ok-border', '--ui-info-ink', '--ui-info-bg', '--ui-info-border']),
    '',
    '  /* === radius and shadow === */',
    radiusAndShadow,
    '',
    '  /* === type (scale is fixed by the Japanese UI rules) === */',
    type,
    '',
    '  /* === spacing === */',
    space,
    '}',
  ].join('\n');
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`${err.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opts.help) { console.log(USAGE); process.exit(0); }
  if (!opts.url) { console.error(USAGE); process.exit(2); }

  const pw = await loadPlaywright();
  const chromium = pw?.chromium ?? pw?.default?.chromium;
  if (!chromium) {
    console.error(fallbackGuide());
    process.exit(3);
  }

  let browser;
  try {
    browser = await chromium.launch({ headless: true });
  } catch (err) {
    console.error(`Chromium could not start: ${err.message.split('\n')[0]}\nRun: npx playwright install chromium\n\n${fallbackGuide()}`);
    process.exit(3);
  }
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'ja-JP' });
    try {
      await page.goto(opts.url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(opts.wait);
    } catch (err) {
      console.error(`Could not load ${opts.url}: ${err.message.split('\n')[0]}`);
      process.exit(4);
    }
    const sample = await page.evaluate(samplePage);
    const result = buildTokens(sample);
    if (opts.json) {
      console.log(JSON.stringify({ url: opts.url, title: sample.title, tokens: result.tokens, measured: [...result.measured], notes: result.notes }, null, 2));
    } else {
      console.log(renderCss(opts.url, sample.title, result));
    }
  } finally {
    await browser.close();
  }
}

main();
