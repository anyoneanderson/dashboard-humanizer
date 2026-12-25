#!/usr/bin/env node
// render-check.mjs
// Headless Chromium visual & accessibility verifier + multi-state contact-sheet
// generator for dashboard-humanizer mocks and live admin URLs.
//
// Usage:
//   node render-check.mjs <html-or-url> [--states default,empty,filtered,loading,error,dialog] [--contact-sheet <out.png>] [--json]
// Exit codes: 0 = no FAIL, 1 = render FAIL found, 2 = usage/read/SSRF error, 3 = Playwright unavailable, 4 = page load error.

import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, normalize, resolve } from 'node:path';
import { loadPlaywright, validateSafeHttpUrl } from './playwright-loader.mjs';

const USAGE = `Usage: node render-check.mjs <html-or-url> [options]

Options:
  --states <list>          Comma-separated states to verify via ?state=<name>
                           (e.g. default,empty,filtered,loading,error,dialog).
  --view <id>              Optional ?view=<id> query parameter for multi-view mocks.
  --contact-sheet <png>    Composite all checked states into one labelled PNG contact sheet.
  --slices-dir <dir>       Write native 1:1 1440x900 viewport PNG slices per state for readability.
  --settle-ms <ms>         Settle delay per state in ms (default: 180; alias: --wait).
  --wait <ms>              Alias for --settle-ms.
  --allow <check-ids>      Comma-separated render rule IDs to waive.
  --allow-private          Allow RFC1918 LAN URLs (169.254/16, file:, data: stay blocked).
  --json                   Print findings as JSON.
  -h, --help               Show this help.`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

export function parseRenderArgs(argv) {
  const opts = {
    target: null,
    states: null,
    view: null,
    contactSheet: null,
    slicesDir: null,
    settleMs: 180,
    wait: 180,
    allow: new Set(),
    allowPrivate: false,
    json: false,
  };
  const setDelay = (raw, flagName) => {
    const n = Number(raw);
    if (raw === undefined || raw === '' || !Number.isFinite(n) || n < 0) {
      throw new Error(`${flagName} requires a non-negative number.`);
    }
    opts.settleMs = n;
    opts.wait = n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--allow-private') opts.allowPrivate = true;
    else if (a === '--states') opts.states = splitCsv(argv[++i], '--states');
    else if (a.startsWith('--states=')) opts.states = splitCsv(a.slice('--states='.length), '--states');
    else if (a === '--view') opts.view = argv[++i];
    else if (a.startsWith('--view=')) opts.view = a.slice('--view='.length);
    else if (a === '--contact-sheet') opts.contactSheet = argv[++i];
    else if (a.startsWith('--contact-sheet=')) opts.contactSheet = a.slice('--contact-sheet='.length);
    else if (a === '--slices-dir') opts.slicesDir = argv[++i];
    else if (a.startsWith('--slices-dir=')) opts.slicesDir = a.slice('--slices-dir='.length);
    else if (a === '--settle-ms') setDelay(argv[++i], '--settle-ms');
    else if (a.startsWith('--settle-ms=')) setDelay(a.slice('--settle-ms='.length), '--settle-ms');
    else if (a === '--wait') setDelay(argv[++i], '--wait');
    else if (a.startsWith('--wait=')) setDelay(a.slice('--wait='.length), '--wait');
    else if (a === '--allow') splitCsv(argv[++i], '--allow').forEach((id) => opts.allow.add(id));
    else if (a.startsWith('--allow=')) splitCsv(a.slice('--allow='.length), '--allow').forEach((id) => opts.allow.add(id));
    else if (a.startsWith('-')) throw new Error(`Unknown option: ${a}`);
    else if (opts.target) throw new Error('Only one HTML file or URL can be checked at a time.');
    else opts.target = a;
  }
  return opts;
}

function splitCsv(val, flag) {
  if (!val || val.startsWith('-')) throw new Error(`${flag} requires a comma-separated list.`);
  return val.split(',').map((s) => s.trim()).filter(Boolean);
}

// Serve a local HTML directory on ephemeral 127.0.0.1 so ?view=...&state=... query params work cleanly.
function startLocalFileServer(rootDir) {
  const safeRoot = resolve(rootDir);
  return new Promise((resolvePromise, rejectPromise) => {
    const server = createServer((req, res) => {
      try {
        const u = new URL(req.url || '/', 'http://127.0.0.1');
        const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
        const full = resolve(safeRoot, normalize(rel));
        if (full !== safeRoot && !full.startsWith(safeRoot + '/')) {
          res.writeHead(403).end('Forbidden');
          return;
        }
        if (!existsSync(full) || !statSync(full).isFile()) {
          res.writeHead(404).end('Not found');
          return;
        }
        const ext = extname(full).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(readFileSync(full));
      } catch {
        res.writeHead(500).end('Internal error');
      }
    });
    server.on('error', rejectPromise);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolvePromise({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function buildStateUrl(baseUrl, view, state) {
  const u = new URL(baseUrl);
  if (view) u.searchParams.set('view', view);
  if (state && state !== 'default') u.searchParams.set('state', state);
  return u.href;
}

// Fallback state activator inside browser for older HTML files that do not yet carry B19's boot script.
function activateStateFallback({ view, state }) {
  if (document.documentElement.dataset.demoBooted === '1') {
    return { bootedByPage: true, matched: document.documentElement.dataset.demoStateMatched !== '0' };
  }
  const ALIASES = {
    default: ['default', 'rows', 'normal', 'data', 'clean', 'active', 'selected'],
    empty: ['empty', 'filtered-empty', 'none'],
    filtered: ['filtered', 'empty-filtered', 'filter'],
    loading: ['loading', 'pending', 'skeleton'],
    error: ['error', 'errors', 'fail', 'invalid', 'conflict', 'alert'],
    dialog: ['dialog', 'confirm', 'modal', 'palette', 'drawer', 'open'],
    bulk: ['bulk', 'selected', 'reselect', 'dirty'],
  };
  const fire = (el) => {
    if (!el) return false;
    if (el.tagName === 'OPTION' && el.parentElement) {
      el.parentElement.value = el.value;
      el.parentElement.dispatchEvent(new Event('input', { bubbles: true }));
      el.parentElement.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    if (el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'radio')) {
      if (!el.checked) el.click();
      return true;
    }
    if (typeof el.click === 'function') { el.click(); return true; }
    return false;
  };
  const esc = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/(["\\])/g, '\\$1'));
  let matched = false;
  if (view) {
    const q = esc(view);
    const ctrl = document.querySelector(`#demo-controls [data-demo-view="${q}"], #demo-controls [data-view="${q}"], #demo-controls [data-demo="${q}"], button[data-view="${q}"], a[data-view="${q}"]`);
    if (ctrl && fire(ctrl)) matched = true;
    const panels = [...document.querySelectorAll('[data-view]')].filter((el) => !['BUTTON', 'A', 'INPUT', 'OPTION'].includes(el.tagName));
    if (panels.some((el) => el.getAttribute('data-view') === view)) {
      panels.forEach((el) => { el.hidden = el.getAttribute('data-view') !== view; });
      matched = true;
    }
  }
  if (state && state !== 'default') {
    const candidates = [state, ...(ALIASES[state] || [])];
    for (const key of candidates) {
      const q = esc(key);
      const el = document.querySelector(`#demo-controls [data-demo-state="${q}"], [data-demo-state="${q}"], #demo-controls [data-demo="${q}"], #demo-controls input[value="${q}"], #demo-controls option[value="${q}"]`);
      if (el && fire(el)) { matched = true; break; }
    }
    if (!matched && state === 'dialog') {
      const dlg = document.querySelector('dialog.modal, dialog');
      if (dlg && !dlg.open && typeof dlg.showModal === 'function') { dlg.showModal(); matched = true; }
    }
  } else {
    matched = true;
  }
  return { bootedByPage: false, matched };
}

function discoverDemoStates() {
  const found = ['default'];
  const seen = new Set(['default', 'rows', 'normal', 'data', 'clean', 'active', 'selected']);
  const els = document.querySelectorAll('#demo-controls [data-demo-state], #demo-controls [data-demo]');
  for (const el of els) {
    const v = (el.getAttribute('data-demo-state') || el.getAttribute('data-demo') || '').trim();
    if (!v || seen.has(v)) continue;
    seen.add(v);
    found.push(v);
  }
  return found.slice(0, 8);
}

// Runs inside the browser at a given viewport to inspect layout & contrast.
function inspectLayoutAndContrast(viewportLabel) {
  const issues = [];
  const inDemo = (el) => Boolean(el.closest('#demo-controls, [data-demo-controls]'));
  const isVisible = (el) => {
    if (!el || inDemo(el)) return false;
    if (el.closest('[hidden], dialog:not([open])')) return false;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || parseFloat(s.opacity) === 0) return false;
    if (el.classList.contains('sr-only')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  };

  const scrollableSelector = '.table-wrap, .key-scroll, .matrix-wrap, .schedule-wrap, .kanban, pre, [role="log"]';
  const insideScrollableX = (el) => {
    for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentElement) {
      if (n.matches && n.matches(scrollableSelector)) return true;
      const ox = getComputedStyle(n).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
    }
    return false;
  };

  // 1. Viewport horizontal overflow outside scrollable containers.
  const docWidth = document.documentElement.clientWidth || window.innerWidth;
  const scrollW = document.documentElement.scrollWidth;
  if (scrollW > docWidth + 2) {
    const culprits = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!isVisible(el) || insideScrollableX(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > docWidth + 3) {
        culprits.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''} (${Math.round(r.right)}px > ${docWidth}px)`);
        if (culprits.length >= 3) break;
      }
    }
    if (culprits.length > 0) {
      issues.push({
        rule: 'horizontal-overflow',
        severity: 'FAIL',
        message: `[${viewportLabel}] Page overflows horizontally (${scrollW}px > ${docWidth}px) outside scrollable .table-wrap containers.`,
        excerpt: culprits.join(', '),
      });
    }
  }

  // 2. Clipped grid/flex form controls (missing min-width: 0 on grid/flex tracks).
  for (const ctrl of document.querySelectorAll('input, select, textarea, button')) {
    if (!isVisible(ctrl)) continue;
    if (ctrl.type === 'hidden' || ctrl.type === 'file') continue;
    const parent = ctrl.parentElement;
    if (!parent || insideScrollableX(ctrl)) continue;
    const ps = getComputedStyle(parent);
    if (!ps.display.includes('grid') && !ps.display.includes('flex')) continue;
    const cr = ctrl.getBoundingClientRect();
    const pr = parent.getBoundingClientRect();
    if (pr.width > 0 && cr.right > pr.right + 4 && ps.overflowX !== 'auto' && ps.overflowX !== 'scroll') {
      issues.push({
        rule: 'clipped-grid-control',
        severity: 'FAIL',
        message: `[${viewportLabel}] Control overflows its ${ps.display} parent (${Math.round(cr.right - pr.right)}px past right edge; add min-width: 0).`,
        excerpt: `<${ctrl.tagName.toLowerCase()}${ctrl.className ? ` class="${String(ctrl.className).slice(0, 40)}"` : ''}>`,
      });
      break;
    }
  }

  // 3. Wrapped numeric count cells/spans inside <td> (missing white-space: nowrap).
  const TABLE_COUNT_RE = /^\d[\d,]*\s*(?:件|行|人|名|社|回|点|%|pt)$/;
  const reportedWrapTds = new Set();
  for (const el of document.querySelectorAll('td span, td div, td')) {
    if (!isVisible(el)) continue;
    const hostTd = el.tagName === 'TD' ? el : el.closest('td');
    if (!hostTd || reportedWrapTds.has(hostTd)) continue;
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!TABLE_COUNT_RE.test(text)) continue;
    // Prefer the innermost matching element inside <td>.
    if (Array.from(el.children).some((c) => TABLE_COUNT_RE.test((c.textContent || '').replace(/\s+/g, ' ').trim()))) {
      continue;
    }
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize) || 14;
    const lhNum = parseFloat(cs.lineHeight);
    let wraps = false;
    if (el.tagName !== 'TD' && el.getClientRects().length >= 2) {
      wraps = true;
    } else if (el.tagName !== 'TD' && Number.isFinite(lhNum) && el.getBoundingClientRect().height > lhNum * 1.75) {
      wraps = true;
    } else {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
      if (rects.length >= 2) {
        const minTop = Math.min(...rects.map((r) => r.top));
        const maxTop = Math.max(...rects.map((r) => r.top));
        if (maxTop - minTop >= fs * 0.6) wraps = true;
      }
      if (!wraps && Number.isFinite(lhNum) && range.getBoundingClientRect().height > lhNum * 1.75) {
        wraps = true;
      }
    }
    if (wraps) {
      reportedWrapTds.add(hostTd);
      issues.push({
        rule: 'two-line-table-cell',
        severity: 'FAIL',
        message: `[${viewportLabel}] Table count "${text}" wraps onto multiple lines inside <td>; add white-space: nowrap.`,
        excerpt: `<${el.tagName.toLowerCase()}>${text}</${el.tagName.toLowerCase()}>`,
      });
    }
  }

  // 4. Text & badge contrast (< 3.5:1) on primary viewport.
  if (viewportLabel === '1440x900') {
    let colorProbeCtx = null;
    const parseRgba = (str) => {
      if (!str || str === 'transparent') return null;
      const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/.exec(str);
      if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
      try {
        if (!colorProbeCtx) {
          const cv = document.createElement('canvas');
          cv.width = 1;
          cv.height = 1;
          colorProbeCtx = cv.getContext('2d', { willReadFrequently: true });
        }
        if (colorProbeCtx) {
          colorProbeCtx.clearRect(0, 0, 1, 1);
          colorProbeCtx.fillStyle = 'rgba(0, 0, 0, 0)';
          colorProbeCtx.fillStyle = str;
          colorProbeCtx.fillRect(0, 0, 1, 1);
          const d = colorProbeCtx.getImageData(0, 0, 1, 1).data;
          return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
        }
      } catch {
        // Ignore unsupported color strings
      }
      return null;
    };
    const blend = (fg, bg) => {
      const a = fg.a + bg.a * (1 - fg.a);
      if (a <= 0) return { r: 255, g: 255, b: 255, a: 1 };
      return {
        r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
        g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
        b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
        a,
      };
    };
    const effectiveBg = (el) => {
      const layers = [];
      for (let n = el; n; n = n.parentElement) {
        const c = parseRgba(getComputedStyle(n).backgroundColor);
        if (c && c.a > 0) {
          layers.push(c);
          if (c.a >= 0.99) break;
        }
      }
      let out = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = layers.length - 1; i >= 0; i--) out = blend(layers[i], out);
      return out;
    };
    const lum = (c) => {
      const ch = [c.r, c.g, c.b].map((v) => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    };
    const ratio = (a, b) => {
      const l1 = lum(a);
      const l2 = lum(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    let lowContrastCount = 0;
    const candidates = document.querySelectorAll('h1, h2, h3, th, td, button, a, label, .badge, .status, p, dt, dd, li');
    for (const el of candidates) {
      if (!isVisible(el)) continue;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[disabled], [aria-disabled="true"]')) continue;
      const directText = Array.from(el.childNodes)
        .filter((n) => n.nodeType === 3)
        .map((n) => n.textContent.trim())
        .join('');
      if (!directText) continue;
      const fgRaw = parseRgba(getComputedStyle(el).color);
      if (!fgRaw || fgRaw.a < 0.15) continue;
      const bg = effectiveBg(el);
      const fg = fgRaw.a < 1 ? blend(fgRaw, bg) : fgRaw;
      const cr = ratio(fg, bg);
      if (cr < 3.5) {
        lowContrastCount++;
        if (lowContrastCount <= 3) {
          issues.push({
            rule: 'low-contrast-text',
            severity: 'FAIL',
            message: `Text contrast ${cr.toFixed(2)}:1 is below 3.5:1 minimum.`,
            excerpt: `"${directText.slice(0, 36)}" on rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`,
          });
        }
      }
    }
  }

  return issues;
}

async function checkFocusVisibleRing(page) {
  let checked = 0;
  let missing = 0;
  let missingExcerpt = '';

  for (let step = 0; step < 12; step++) {
    await page.keyboard.press('Tab');
    const res = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body || el === document.documentElement) return null;
      if (el.closest('#demo-controls, [data-demo-controls]')) return { skip: true };
      if (el.getAttribute('tabindex') === '-1') return { skip: true };
      const s = getComputedStyle(el);
      const hasOutline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 1 && !/rgba\([^)]*,\s*0\)$/.test(s.outlineColor);
      const hasShadow = s.boxShadow && s.boxShadow !== 'none';
      const matchesFocusVisible = el.matches(':focus-visible');
      return {
        skip: false,
        matchesFocusVisible,
        visibleRing: hasOutline || hasShadow,
        tag: `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''}`,
      };
    });
    if (!res) break;
    if (res.skip || !res.matchesFocusVisible) continue;
    checked++;
    if (!res.visibleRing) {
      missing++;
      if (!missingExcerpt) missingExcerpt = res.tag;
    }
  }

  if (checked > 0 && missing > 0) {
    return [{
      rule: 'missing-focus-ring',
      severity: 'FAIL',
      message: `${missing} of ${checked} Tab-focused control(s) lacked a visible :focus-visible outline or box-shadow ring.`,
      excerpt: missingExcerpt,
    }];
  }
  return [];
}

async function compositeContactSheet(browser, tiles, targetLabel, outPath) {
  const cols = tiles.length <= 1 ? 1 : tiles.length <= 4 ? 2 : 3;
  const tileW = 640;
  const pad = 20;
  const sheetW = cols * tileW + (cols + 1) * pad;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${sheetW}px;
    padding: ${pad}px;
    background: #0F172A;
    color: #F8FAFC;
    font: 500 13px/1.4 -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Noto Sans JP", sans-serif;
  }
  header {
    display: flex; align-items: baseline; justify-content: space-between;
    padding-bottom: 14px; margin-bottom: 16px; border-bottom: 1px solid #334155;
  }
  header h1 { font-size: 15px; font-weight: 600; color: #F8FAFC; }
  header span { font-size: 12px; color: #94A3B8; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
  .grid {
    display: grid;
    grid-template-columns: repeat(${cols}, ${tileW}px);
    gap: ${pad}px;
  }
  .tile {
    background: #1E293B;
    border: 1px solid #334155;
    border-radius: 6px;
    overflow: hidden;
  }
  .tile-head {
    display: flex; align-items: center; justify-content: space-between;
    padding: 8px 12px;
    border-bottom: 1px solid #334155;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 12px;
  }
  .state-name { color: #E2E8F0; font-weight: 600; }
  .pill { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; }
  .pill--ok { background: #064E3B; color: #A7F3D0; }
  .pill--ng { background: #7F1D1D; color: #FECACA; }
  .tile img { display: block; width: 100%; height: auto; background: #FFFFFF; }
</style>
</head>
<body>
  <header>
    <h1>dashboard-humanizer multi-state contact sheet</h1>
    <span>${esc(targetLabel)} · ${tiles.length} state(s) · 1440×900</span>
  </header>
  <div class="grid">
    ${tiles.map((t) => `<div class="tile">
      <div class="tile-head">
        <span class="state-name">state=${esc(t.state)}</span>
        <span class="pill ${t.failCount === 0 ? 'pill--ok' : 'pill--ng'}">${t.failCount === 0 ? 'PASS' : `FAIL ${t.failCount}`}</span>
      </div>
      <img src="data:image/png;base64,${t.pngBase64}" alt="state ${esc(t.state)}" />
    </div>`).join('')}
  </div>
</body>
</html>`;

  const page = await browser.newPage({ viewport: { width: sheetW, height: 800 }, deviceScaleFactor: 1 });
  try {
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => Promise.all(Array.from(document.images).map((img) => img.decode().catch(() => {}))));
    const fullPath = resolve(outPath);
    mkdirSync(dirname(fullPath), { recursive: true });
    await page.screenshot({ path: fullPath, fullPage: true });
    return fullPath;
  } finally {
    await page.close();
  }
}

export async function runRenderCheck(opts) {
  const isHttp = /^https?:\/\//i.test(opts.target);
  const looksOtherScheme = /^[a-z][a-z0-9+.-]*:/i.test(opts.target);

  let baseUrl;
  let localServer = null;
  let targetLabel = opts.target;

  if (isHttp || looksOtherScheme) {
    baseUrl = validateSafeHttpUrl(opts.target, { allowPrivate: opts.allowPrivate });
    targetLabel = baseUrl;
  } else {
    const file = resolve(opts.target);
    if (!existsSync(file) || !statSync(file).isFile()) {
      const err = new Error(`Cannot read HTML file: ${file}`);
      err.exitCode = 2;
      throw err;
    }
    targetLabel = file;
    localServer = await startLocalFileServer(dirname(file));
    baseUrl = `${localServer.baseUrl}/${encodeURIComponent(basename(file))}`;
  }

  const pw = await loadPlaywright();
  if (!pw?.chromium) {
    if (localServer) localServer.server.close();
    const err = new Error('Playwright is not available.');
    err.exitCode = 3;
    throw err;
  }

  let browser;
  try {
    browser = await pw.chromium.launch({ headless: true });
  } catch (launchErr) {
    if (localServer) localServer.server.close();
    const err = new Error(`Chromium could not start: ${launchErr.message.split('\n')[0]}`);
    err.exitCode = 3;
    throw err;
  }

  try {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1440, height: 900 } });

    // Intercept network requests: enforce SSRF rules on remote targets and short-circuit slow external fonts when offline.
    await context.route('**/*', async (route) => {
      const reqUrl = route.request().url();
      if (localServer && reqUrl.startsWith(localServer.baseUrl)) {
        await route.continue();
        return;
      }
      if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
        await route.continue();
        return;
      }
      // When rendering local static HTML files, external Google Fonts aren't needed for layout geometry and can stall offline CI.
      if (localServer && /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//i.test(reqUrl)) {
        await route.abort('blockedbyclient');
        return;
      }
      try {
        validateSafeHttpUrl(reqUrl, { allowPrivate: opts.allowPrivate });
        await route.continue();
      } catch {
        await route.abort('accessdenied');
      }
    });

    // Discover states if --states was not explicitly supplied and --contact-sheet was requested.
    let states = opts.states;
    if (!states || states.length === 0) {
      if (opts.contactSheet) {
        const probe = await context.newPage();
        try {
          await probe.goto(buildStateUrl(baseUrl, opts.view, 'default'), { waitUntil: 'domcontentloaded', timeout: 20000 });
          states = await probe.evaluate(discoverDemoStates);
        } catch (navErr) {
          const err = new Error(`Failed to load ${targetLabel}: ${navErr.message.split('\n')[0]}`);
          err.exitCode = 4;
          throw err;
        } finally {
          await probe.close();
        }
      } else {
        states = ['default'];
      }
    }

    const settleMs = opts.settleMs ?? opts.wait ?? 180;

    // Verify all requested states in parallel tabs for ~2s turnaround.
    const stateResults = await Promise.all(states.map(async (state) => {
      const page = await context.newPage();
      const stateFindings = [];
      const runtimeErrors = [];
      const seenErrors = new Set();
      const seenHttpUrls = new Set();
      const pushRuntimeError = (msgText) => {
        const clean = String(msgText).trim().slice(0, 320);
        if (!clean || seenErrors.has(clean)) return;
        seenErrors.add(clean);
        runtimeErrors.push(clean);
      };

      page.on('response', (res) => {
        const status = res.status();
        if (status < 400) return;
        const url = res.url();
        if (status === 404 && /\/favicon\.ico(?:\?|$)/i.test(url)) return;
        seenHttpUrls.add(url);
        const statusText = res.statusText() || (status === 404 ? 'Not Found' : 'HTTP Error');
        pushRuntimeError(`${status} (${statusText}) — ${url}`);
      });
      page.on('pageerror', (err) => {
        pushRuntimeError(err.message.split('\n')[0]);
      });
      page.on('console', (msg) => {
        if (msg.type() !== 'error') return;
        const text = msg.text();
        if (/ERR_BLOCKED_BY_CLIENT|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED/i.test(text)) return;
        if (/Failed to load resource/i.test(text)) {
          const locUrl = msg.location()?.url || '';
          if (!locUrl || seenHttpUrls.has(locUrl) || /\/favicon\.ico(?:\?|$)/i.test(locUrl)) return;
          pushRuntimeError(`${text} — ${locUrl}`);
          return;
        }
        pushRuntimeError(text);
      });

      try {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(buildStateUrl(baseUrl, opts.view, state), { waitUntil: 'domcontentloaded', timeout: 20000 });
        if (settleMs > 0) await page.waitForTimeout(settleMs);
        await page.evaluate(activateStateFallback, { view: opts.view, state });
        if (settleMs > 0) await page.waitForTimeout(Math.min(120, settleMs));

        for (const errText of runtimeErrors) {
          stateFindings.push({
            rule: 'runtime-error',
            severity: 'FAIL',
            state,
            line: 1,
            message: `[state=${state}] Browser console/page error: ${errText}`,
          });
        }

        const desktopIssues = await page.evaluate(inspectLayoutAndContrast, '1440x900');
        for (const iss of desktopIssues) stateFindings.push({ ...iss, state, line: 1 });

        let focusSliceBuf = null;
        if (state === states[0]) {
          const focusIssues = await checkFocusVisibleRing(page);
          for (const iss of focusIssues) stateFindings.push({ ...iss, state, line: 1 });
          if (opts.slicesDir) {
            const hasProductFocus = await page.evaluate(() => {
              const dc = document.getElementById('demo-controls');
              if (dc) dc.open = false;
              const el = document.activeElement;
              return Boolean(
                el
                && el !== document.body
                && el !== document.documentElement
                && !el.closest('#demo-controls, [data-demo-controls]')
                && el.matches(':focus-visible'),
              );
            });
            if (hasProductFocus) {
              focusSliceBuf = await page.screenshot({ type: 'png', fullPage: false });
            }
          }
          await page.evaluate(() => {
            if (document.activeElement && typeof document.activeElement.blur === 'function') {
              document.activeElement.blur();
            }
            window.scrollTo({ top: 0, behavior: 'instant' });
          });
          await page.waitForTimeout(30);
        }

        let pngBase64 = null;
        const sliceFiles = [];
        if (opts.contactSheet || opts.slicesDir) {
          await page.evaluate(() => {
            const dc = document.getElementById('demo-controls');
            if (dc) dc.open = false;
          });
          const buf = await page.screenshot({ type: 'png', fullPage: false });
          if (opts.contactSheet) pngBase64 = buf.toString('base64');
          if (opts.slicesDir) {
            const absSlices = resolve(opts.slicesDir);
            mkdirSync(absSlices, { recursive: true });
            const safeState = String(state).replace(/[^A-Za-z0-9_-]/g, '_');
            const firstPath = join(absSlices, `desktop-${safeState}-01-fold.png`);
            writeFileSync(firstPath, buf);
            sliceFiles.push(firstPath);
            if (focusSliceBuf) {
              const focusPath = join(absSlices, 'desktop-focus-ring.png');
              writeFileSync(focusPath, focusSliceBuf);
              sliceFiles.push(focusPath);
            }
            const scrollH = await page.evaluate(() => document.documentElement.scrollHeight);
            const maxScroll = Math.max(0, scrollH - 900);
            if (maxScroll > 48) {
              const stride = Math.round(900 * 0.85);
              let lastY = 0;
              for (let idx = 2; idx <= 8; idx++) {
                const nextY = Math.min(maxScroll, (idx - 1) * stride);
                if (nextY <= lastY + 24) break;
                lastY = nextY;
                await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), nextY);
                await page.waitForTimeout(60);
                const sBuf = await page.screenshot({ type: 'png', fullPage: false });
                const sPath = join(absSlices, `desktop-${safeState}-${String(idx).padStart(2, '0')}.png`);
                writeFileSync(sPath, sBuf);
                sliceFiles.push(sPath);
                if (nextY >= maxScroll) break;
              }
              await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
              await page.waitForTimeout(40);
            }
          }
        }

        // Narrow/tablet admin viewport check (1024x768) on primary state.
        if (state === states[0]) {
          await page.setViewportSize({ width: 1024, height: 768 });
          await page.waitForTimeout(60);
          const narrowIssues = await page.evaluate(inspectLayoutAndContrast, '1024x768');
          for (const iss of narrowIssues) stateFindings.push({ ...iss, state, line: 1 });
          if (opts.slicesDir) {
            const absSlices = resolve(opts.slicesDir);
            const narrowPath = join(absSlices, 'narrow-1024-01-fold.png');
            writeFileSync(narrowPath, await page.screenshot({ type: 'png', fullPage: false }));
            sliceFiles.push(narrowPath);
          }
        }

        const failCount = stateFindings.filter((f) => f.severity === 'FAIL' && !opts.allow.has(f.rule)).length;
        return { state, findings: stateFindings, failCount, pngBase64, sliceFiles };
      } catch (navErr) {
        const err = new Error(`Failed to render state "${state}" on ${targetLabel}: ${navErr.message.split('\n')[0]}`);
        err.exitCode = 4;
        throw err;
      } finally {
        await page.close();
      }
    }));

    const findings = [];
    for (const sr of stateResults) {
      for (const f of sr.findings) {
        findings.push({
          ...f,
          severity: opts.allow.has(f.rule) ? 'WAIV' : f.severity,
        });
      }
    }

    let contactSheetPath = null;
    if (opts.contactSheet) {
      contactSheetPath = await compositeContactSheet(browser, stateResults, basename(targetLabel) || targetLabel, opts.contactSheet);
    }
    const slices = stateResults.flatMap((sr) => sr.sliceFiles || []);

    const fail = findings.filter((f) => f.severity === 'FAIL').length;
    const warn = findings.filter((f) => f.severity === 'WARN').length;
    const waived = findings.filter((f) => f.severity === 'WAIV').length;

    return {
      target: targetLabel,
      states,
      contactSheet: contactSheetPath,
      slices,
      summary: { fail, warn, waived },
      findings,
    };
  } finally {
    await browser.close();
    if (localServer) localServer.server.close();
  }
}

async function main() {
  let opts;
  try {
    opts = parseRenderArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`${err.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opts.help) {
    console.log(USAGE);
    process.exit(0);
  }
  if (!opts.target) {
    console.error(USAGE);
    process.exit(2);
  }

  let result;
  try {
    result = await runRenderCheck(opts);
  } catch (err) {
    console.error(err.message);
    process.exit(err.exitCode || 2);
  }

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const f of result.findings) {
      console.log(`${f.severity.padEnd(4)} ${f.rule} [state=${f.state}]: ${f.message}`);
      if (f.excerpt) console.log(`     ${f.excerpt}`);
    }
    if (result.contactSheet) console.log(`Contact sheet: ${result.contactSheet}`);
    if (result.slices?.length) console.log(`Native slices (${result.slices.length}): ${resolve(opts.slicesDir)}`);
    const { fail, warn, waived } = result.summary;
    console.log(`\n${result.target} (render: ${result.states.join(', ')})\nFAIL ${fail} / WARN ${warn}${waived ? ` / WAIV ${waived}` : ''}`);
  }
  process.exit(result.summary.fail > 0 ? 1 : 0);
}

if (import.meta.url === `file://${resolve(process.argv[1] || '')}`) {
  main();
}
