#!/usr/bin/env node
// snapshot-url.mjs
// SSRF-safe live URL DOM + CSS snapshotter for dashboard-humanizer audits.
// Captures the rendered DOM and accessible CSS rules into a static HTML file
// with runtime scripts stripped, so dashboard-humanizer-check.mjs can audit live screens.
//
// Usage: node snapshot-url.mjs <url> <out.html> [--screenshot <out.png>] [--wait <ms>] [--allow-private] [--json]
// Exit codes: 0 = snapshot saved, 2 = usage or SSRF-blocked URL, 3 = Playwright unavailable, 4 = page load error.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { loadPlaywright, validateSafeHttpUrl } from './playwright-loader.mjs';

const USAGE = `Usage: node snapshot-url.mjs <url> <out.html> [options]

Options:
  --screenshot <out.png>  Also capture a 1440x900 PNG screenshot.
  --wait <ms>             Extra settle delay after load (default: 600).
  --allow-private         Allow RFC1918 LAN addresses (10/8, 172.16/12, 192.168/16).
                          169.254.0.0/16, file:, data: and metadata hosts remain blocked.
  --json                  Print capture summary as JSON.
  -h, --help              Show this help.`;

function parseArgs(argv) {
  const opts = { url: null, outHtml: null, screenshot: null, wait: 600, allowPrivate: false, json: false };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--allow-private') opts.allowPrivate = true;
    else if (a === '--screenshot') opts.screenshot = argv[++i];
    else if (a.startsWith('--screenshot=')) opts.screenshot = a.slice('--screenshot='.length);
    else if (a === '--wait') opts.wait = Number(argv[++i]);
    else if (a.startsWith('--wait=')) opts.wait = Number(a.slice('--wait='.length));
    else if (a.startsWith('-')) throw new Error(`Unknown option: ${a}`);
    else positional.push(a);
  }
  if (positional.length > 2) throw new Error('Too many positional arguments.');
  opts.url = positional[0] ?? null;
  opts.outHtml = positional[1] ?? null;
  if (!Number.isFinite(opts.wait) || opts.wait < 0) throw new Error('--wait requires a non-negative number.');
  return opts;
}

// Executed inside the browser page to serialize live DOM + active CSS rules without scripts.
function serializeStaticDom() {
  const cssChunks = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = Array.from(sheet.cssRules || []);
      if (rules.length) {
        cssChunks.push(`/* stylesheet: ${sheet.href || 'inline'} */\n` + rules.map((r) => r.cssText).join('\n'));
      }
    } catch {
      // Cross-origin stylesheet whose rules are unreadable from JS; recorded below if needed.
    }
  }

  // Sync live form field state onto attributes before cloning so static inspection sees current values.
  document.querySelectorAll('input').forEach((el) => {
    if (el.type === 'checkbox' || el.type === 'radio') {
      if (el.checked) el.setAttribute('checked', '');
      else el.removeAttribute('checked');
    } else if (el.type !== 'password' && el.type !== 'file') {
      el.setAttribute('value', el.value ?? '');
    }
  });
  document.querySelectorAll('textarea').forEach((el) => {
    el.textContent = el.value ?? '';
  });
  document.querySelectorAll('select').forEach((sel) => {
    Array.from(sel.options).forEach((opt, idx) => {
      if (idx === sel.selectedIndex) opt.setAttribute('selected', '');
      else opt.removeAttribute('selected');
    });
  });

  const clone = document.documentElement.cloneNode(true);

  // Strip scripts, external stylesheet links (already inlined), modulepreloads and inline event handlers.
  clone.querySelectorAll('script, noscript').forEach((n) => n.remove());
  clone.querySelectorAll('link').forEach((lnk) => {
    const rel = (lnk.getAttribute('rel') || '').toLowerCase();
    if (rel === 'stylesheet' || rel === 'modulepreload' || rel === 'preload' || rel === 'prefetch') {
      lnk.remove();
    }
  });
  clone.querySelectorAll('style').forEach((st) => st.remove());
  clone.querySelectorAll('*').forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (/^on[a-z]/i.test(attr.name)) el.removeAttribute(attr.name);
      if ((attr.name === 'href' || attr.name === 'src') && /^\s*javascript:/i.test(attr.value)) {
        el.removeAttribute(attr.name);
      }
    }
  });

  let head = clone.querySelector('head');
  if (!head) {
    head = document.createElement('head');
    clone.insertBefore(head, clone.firstChild);
  }
  if (!head.querySelector('meta[charset]')) {
    const meta = document.createElement('meta');
    meta.setAttribute('charset', 'utf-8');
    head.insertBefore(meta, head.firstChild);
  }
  const styleEl = document.createElement('style');
  styleEl.setAttribute('data-snapshot-inlined', 'true');
  styleEl.textContent = cssChunks.join('\n\n');
  head.appendChild(styleEl);

  return {
    title: document.title || '',
    styleBlockCount: cssChunks.length,
    html: '<!doctype html>\n' + clone.outerHTML,
  };
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`${err.message}\n${USAGE}`);
    process.exit(2);
  }
  if (opts.help) {
    console.log(USAGE);
    process.exit(0);
  }
  if (!opts.url || !opts.outHtml) {
    console.error(USAGE);
    process.exit(2);
  }

  let safeUrl;
  try {
    safeUrl = validateSafeHttpUrl(opts.url, { allowPrivate: opts.allowPrivate });
  } catch (err) {
    console.error(`Blocked URL (${err.message})`);
    process.exit(2);
  }

  const pw = await loadPlaywright();
  if (!pw?.chromium) {
    console.error('Playwright is not available. Install playwright or check cache paths.');
    process.exit(3);
  }

  let browser;
  try {
    browser = await pw.chromium.launch({ headless: true });
  } catch (err) {
    console.error(`Chromium could not start: ${err.message.split('\n')[0]}`);
    process.exit(3);
  }

  let blockedRedirect = null;
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'ja-JP',
    });
    const page = await context.newPage();

    // Enforce SSRF validation on every main-frame and subresource request (including redirects).
    await page.route('**/*', async (route) => {
      const reqUrl = route.request().url();
      if (reqUrl.startsWith('data:image/') || reqUrl.startsWith('data:font/') || reqUrl.startsWith('blob:')) {
        await route.continue();
        return;
      }
      try {
        validateSafeHttpUrl(reqUrl, { allowPrivate: opts.allowPrivate });
        await route.continue();
      } catch (err) {
        if (route.request().isNavigationRequest() && route.request().frame() === page.mainFrame()) {
          blockedRedirect = `${reqUrl} (${err.message})`;
        }
        await route.abort('accessdenied');
      }
    });

    try {
      await page.goto(safeUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
      if (opts.wait > 0) await page.waitForTimeout(opts.wait);
    } catch (err) {
      if (blockedRedirect) {
        console.error(`Blocked redirect to unsafe URL: ${blockedRedirect}`);
        process.exit(2);
      }
      console.error(`Failed to load ${safeUrl}: ${err.message.split('\n')[0]}`);
      process.exit(4);
    }

    if (blockedRedirect) {
      console.error(`Blocked redirect to unsafe URL: ${blockedRedirect}`);
      process.exit(2);
    }

    try {
      validateSafeHttpUrl(page.url(), { allowPrivate: opts.allowPrivate });
    } catch (err) {
      console.error(`Blocked final URL ${page.url()}: ${err.message}`);
      process.exit(2);
    }

    const outHtmlPath = resolve(opts.outHtml);
    mkdirSync(dirname(outHtmlPath), { recursive: true });

    let screenshotPath = null;
    if (opts.screenshot) {
      screenshotPath = resolve(opts.screenshot);
      mkdirSync(dirname(screenshotPath), { recursive: true });
      await page.screenshot({ path: screenshotPath, fullPage: false });
    }

    const captured = await page.evaluate(serializeStaticDom);
    writeFileSync(outHtmlPath, captured.html, 'utf8');

    const summary = {
      url: safeUrl,
      finalUrl: page.url(),
      title: captured.title,
      outHtml: outHtmlPath,
      screenshot: screenshotPath,
      inlinedStyleSheets: captured.styleBlockCount,
    };
    if (opts.json) {
      console.log(JSON.stringify(summary, null, 2));
    } else {
      console.log(`Snapshot saved: ${outHtmlPath}${screenshotPath ? `\nScreenshot saved: ${screenshotPath}` : ''}`);
    }
  } finally {
    await browser.close();
  }
}

main();
