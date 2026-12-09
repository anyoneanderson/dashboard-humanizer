#!/usr/bin/env node
// build-readme-images.mjs
// Renders the README showcase images into docs/images/ with headless Chrome at 2x:
//
//   hero-before-after.png    1440x780  typical AI-generated invoice screen vs 01-table-list
//   tokens-showcase.png      1440x860  07-analytics-report under 4 token sets (2x2)
//   archetypes-showcase.png  1440x860  archetypes 01, 08, 09 and 12 (2x2)
//
// Each panel is a token-swapped copy of an archetype with #demo-controls hidden,
// framed by a composite HTML page and captured with Chrome's --screenshot.
// Lucide icons and Google Fonts load from their CDNs, so the machine needs network access.
//
// Usage: node scripts/build-readme-images.mjs [--chrome <path>]
// Environment: CHROME_BIN overrides the Chrome executable.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tokenRootCss } from './build-pages.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REFS = join(REPO_ROOT, 'skills/dashboard-humanizer/references');
const OUT_DIR = join(REPO_ROOT, 'docs/images');
const chromeArg = process.argv.indexOf('--chrome');
const CHROME = chromeArg > -1 ? process.argv[chromeArg + 1]
  : process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

// Default width at which an archetype is laid out before it is scaled into a panel.
// Wide tables (01) get a larger width so their status column stays visible.
const PAGE_W = 1280;

const HIDE_DEMO = `<style id="capture-hide">
  #demo-controls, [data-demo-controls], #preview-catalog-host { display: none !important; }
  html, body { scrollbar-width: none; }
  ::-webkit-scrollbar { display: none; }
</style>`;

const FRAME_CSS = `
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body {
    width: var(--w); height: var(--h); overflow: hidden; padding: 20px;
    background: #E9ECF1; color: #1F2937;
    font: 500 14px/1.4 "Inter", "Noto Sans JP", -apple-system, "Hiragino Sans", sans-serif;
  }
  .grid { display: grid; gap: 16px; height: 100%; }
  .cell { display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .label { display: flex; align-items: baseline; gap: 10px; height: 20px; white-space: nowrap; }
  .label b { font-weight: 600; color: #111827; }
  .label span { color: #6B7280; font-weight: 400; }
  .label .tag { font: 600 12px/1 ui-monospace, "SF Mono", Menlo, monospace; padding: 4px 7px; border-radius: 4px; }
  .tag--before { background: #FEE2E2; color: #991B1B; }
  .tag--after { background: #DBEAFE; color: #1E40AF; }
  .viewport { position: relative; flex: 1; min-height: 0; overflow: hidden; border: 1px solid #CBD2DC; border-radius: 8px; background: #fff; }
  .viewport iframe { position: absolute; top: 0; left: 0; border: 0; transform-origin: 0 0; }
`;

function sh(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`${cmd} exited ${r.status}\n${r.stderr}`);
  return r;
}

// Writes a token-swapped, capture-ready copy of an archetype and returns its file name.
function preparePage(work, archetype, token, transform = (html) => html) {
  let html = readFileSync(join(REFS, 'archetypes', archetype), 'utf8');
  const begin = html.indexOf('/* TOKENS:BEGIN');
  const endMarker = '/* TOKENS:END */';
  const end = html.indexOf(endMarker, begin);
  if (begin < 0 || end < 0) throw new Error(`${archetype} has no TOKENS region`);
  html = html.slice(0, begin) + tokenRootCss(token) + html.slice(end + endMarker.length);
  html = transform(html).replace(/<\/head>/i, `${HIDE_DEMO}\n</head>`);
  const name = `${archetype.replace(/\.html$/, '')}--${token}.html`;
  writeFileSync(join(work, name), html);
  return name;
}

// A panel: label row plus a scaled iframe. Size is filled in by the grid.
const panel = ({ src, tag, tagClass = '', title, note = '', pageW = PAGE_W }) => `
  <div class="cell" data-src="${src}" data-page-w="${pageW}">
    <div class="label">${tag ? `<span class="tag ${tagClass}">${tag}</span>` : ''}<b>${title}</b>${note ? `<span>${note}</span>` : ''}</div>
    <div class="viewport"><iframe src="${src}" scrolling="no" loading="eager"></iframe></div>
  </div>`;

function compositeHtml({ width, height, columns, rows, panels, template }) {
  // Scale each iframe so PAGE_W fits the measured viewport width exactly.
  const sizeScript = `
    for (const vp of document.querySelectorAll('.viewport')) {
      const f = vp.querySelector('iframe');
      const w = Number(vp.parentElement.dataset.pageW);
      const s = vp.clientWidth / w;
      f.style.width = w + 'px';
      f.style.height = Math.ceil(vp.clientHeight / s) + 'px';
      f.style.transform = 'scale(' + s + ')';
    }`;
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Noto+Sans+JP:wght@400;500;600&display=swap" rel="stylesheet">
<style>:root { --w: ${width}px; --h: ${height}px; } ${FRAME_CSS}
  .grid { grid-template-columns: ${template || `repeat(${columns}, minmax(0, 1fr))`}; grid-template-rows: repeat(${rows}, minmax(0, 1fr)); }
</style></head>
<body><div class="grid">${panels.map(panel).join('')}</div>
<script>${sizeScript}</script>
</body></html>`;
}

function capture(work, name, html, width, height) {
  const file = join(work, `${name}.html`);
  writeFileSync(file, html);
  const out = join(OUT_DIR, `${name}.png`);
  sh(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
    '--force-device-scale-factor=2', '--allow-file-access-from-files',
    `--user-data-dir=${join(work, 'chrome-profile')}`,
    `--window-size=${width},${height}`, '--virtual-time-budget=2500',
    `--screenshot=${out}`, pathToFileURL(file).href,
  ]);
  if (!existsSync(out)) throw new Error(`Chrome did not write ${out}`);
  console.log(`wrote ${out.replace(REPO_ROOT + '/', '')} (${Math.round(statSync(out).size / 1024)} KB)`);
  return statSync(out).size;
}

// The "before" panel: the same invoice screen as a typical AI-generated dashboard.
// Every pattern the checker rejects is here on purpose: cream ground, greeting with an
// emoji, a caption under every heading, four KPI cards with side stripes and gradient
// numbers, a card inside a card, two-line cells, borderless ghost actions, arrow links.
const SLOP_HTML = `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><title>請求書管理 — 株式会社みなと製作所</title>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;700;800&display=swap" rel="stylesheet">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #F5F3EE; color: #2D2A26; font-family: "Noto Sans JP", sans-serif; }
  .shell { display: grid; grid-template-columns: 232px 1fr; min-height: 100vh; }
  .side { background: linear-gradient(180deg, #4C1D95 0%, #7C3AED 100%); color: #EDE9FE; padding: 24px 18px; }
  .logo { font-weight: 800; font-size: 20px; margin-bottom: 28px; }
  .side a { display: block; padding: 11px 14px; border-radius: 12px; color: #EDE9FE; text-decoration: none; margin-bottom: 4px; font-weight: 700; }
  .side a.on { background: rgba(255,255,255,.18); box-shadow: 0 0 18px rgba(167,139,250,.7); }
  main { padding: 32px 40px; }
  h1 { font-size: 30px; font-weight: 800; margin: 0 0 6px; }
  .sub { color: #7A736A; margin: 0 0 28px; font-size: 15px; }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-bottom: 28px; }
  .kpi-card { background: #FFFDF8; border: 1px solid #E8E2D6; border-left: 4px solid var(--c); border-radius: 16px; padding: 20px; box-shadow: 0 10px 30px rgba(124,58,237,.12); }
  .kpi-card .k { font-size: 13px; color: #7A736A; font-weight: 700; }
  .kpi-card .v { font-size: 32px; font-weight: 800; background: linear-gradient(90deg, #7C3AED, #DB2777); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .kpi-card .d { font-size: 12px; color: #16A34A; font-weight: 700; }
  .card { background: #FFFDF8; border: 1px solid #E8E2D6; border-radius: 20px; padding: 24px; box-shadow: 0 10px 30px rgba(0,0,0,.06); }
  .card h2 { margin: 0 0 4px; font-size: 20px; font-weight: 800; }
  .card .caption { color: #7A736A; font-size: 14px; margin: 0 0 18px; }
  .inner-card { border: 1px solid #E8E2D6; border-radius: 16px; padding: 8px 16px; background: #fff; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 13px; color: #7A736A; font-weight: 700; padding: 12px 8px; }
  td { padding: 14px 8px; border-top: 1px solid #F0EBE1; vertical-align: top; font-size: 14px; }
  .cell-sub { display: block; color: #A39B8F; font-size: 12px; margin-top: 3px; }
  .pill { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; color: #fff; }
  .p1 { background: #8B5CF6; } .p2 { background: #EC4899; } .p3 { background: #10B981; } .p4 { background: #F59E0B; }
  .btn--ghost { border: 0; background: none; color: #8B5CF6; font: inherit; font-weight: 700; padding: 0; margin-right: 12px; }
  .more { display: inline-block; margin-top: 16px; color: #7C3AED; font-weight: 800; text-decoration: none; }
</style></head>
<body><div class="shell">
  <aside class="side"><div class="logo">✨ 経理ハブ</div>
    <a href="#">🏠 ホーム</a><a class="on" href="#">📄 請求書管理</a><a href="#">🏢 取引先</a><a href="#">💰 入金消込</a><a href="#">⚙️ 設定</a></aside>
  <main>
    <h1>おはようございます、佐藤さん！ 👋</h1>
    <p class="sub">ここでは請求書の確認・承認・管理を効率的に行うことができます。</p>
    <div class="kpis">
      <div class="kpi-card" style="--c:#8B5CF6"><div class="k">📄 総請求書数</div><div class="v">128</div><div class="d">↑ +12.4%</div></div>
      <div class="kpi-card" style="--c:#EC4899"><div class="k">⏳ 承認待ち</div><div class="v">3</div><div class="d">↑ +8.1%</div></div>
      <div class="kpi-card" style="--c:#10B981"><div class="k">✅ 入金済み</div><div class="v">114</div><div class="d">↑ +4.2%</div></div>
      <div class="kpi-card" style="--c:#F59E0B"><div class="k">⚠️ 要確認</div><div class="v">2</div><div class="d">↑ +1.0%</div></div>
    </div>
    <div class="card">
      <h2>📋 最近の請求書</h2>
      <p class="caption">最新の請求書の一覧を表示しています。各請求書の詳細を確認できます。</p>
      <div class="inner-card"><table>
        <thead><tr><th>取引先</th><th>金額</th><th>ステータス</th><th>アクション</th></tr></thead>
        <tbody>
          <tr><td>合同会社しらかば設計事務所<span class="cell-sub">店舗改装 基本設計（第2回中間金）</span></td><td>¥3,300,000<span class="cell-sub">2026/11/28 発行</span></td><td><span class="pill p2">期日超過</span></td><td><button class="btn--ghost">確認する</button><button class="btn--ghost">編集</button></td></tr>
          <tr><td>一般社団法人みなと観光協会<span class="cell-sub">観光パンフレット 増刷 5,000部</span></td><td>¥418,000<span class="cell-sub">2026/11/21 発行</span></td><td><span class="pill p4">差戻し</span></td><td><button class="btn--ghost">確認する</button><button class="btn--ghost">編集</button></td></tr>
          <tr><td>株式会社北斗ロジスティクス<span class="cell-sub">11月分 倉庫保管料・入出庫作業費</span></td><td>¥1,284,700<span class="cell-sub">2026/11/30 発行</span></td><td><span class="pill p1">送付済み</span></td><td><button class="btn--ghost">確認する</button><button class="btn--ghost">編集</button></td></tr>
          <tr><td>東邦精機工業株式会社<span class="cell-sub">保守契約 2026年度下期分</span></td><td>¥594,000<span class="cell-sub">2026/11/27 発行</span></td><td><span class="pill p3">承認待ち</span></td><td><button class="btn--ghost">確認する</button><button class="btn--ghost">編集</button></td></tr>
        </tbody></table></div>
      <a class="more" href="#">詳細を見る →</a>
    </div>
  </main>
</div></body></html>`;

function main() {
  if (!existsSync(CHROME)) {
    console.error(`Chrome not found: ${CHROME}\nPass --chrome <path> or set CHROME_BIN.`);
    process.exit(2);
  }
  mkdirSync(OUT_DIR, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), 'dh-readme-images-'));
  let total = 0;
  try {
    // 1. Hero: before and after for the same invoice screen.
    writeFileSync(join(work, 'before-slop.html'), SLOP_HTML);
    const after = preparePage(work, '01-table-list.html', 'jp-b2b-standard');
    total += capture(work, 'hero-before-after', compositeHtml({
      width: 1440, height: 780, columns: 2, rows: 1, template: 'minmax(0, 0.84fr) minmax(0, 1.16fr)',
      panels: [
        { src: 'before-slop.html', tag: 'Before', tagClass: 'tag--before', title: 'Typical AI-Generated Slop', note: '請求書管理 — 株式会社みなと製作所', pageW: 1200 },
        { src: after, tag: 'After', tagClass: 'tag--after', title: 'dashboard-humanizer', note: '01-table-list · jp-b2b-standard', pageW: 1560 },
      ],
    }), 1440, 780);

    // 2. One report under four measured token sets.
    const tokens = [
      ['jp-b2b-standard', 'SmartHR Light'],
      ['linear-dark', 'Full Dark Hairline'],
      ['stripe-fintech', 'Fintech Slate'],
      ['ibm-carbon', '0px Sharp Enterprise'],
    ];
    total += capture(work, 'tokens-showcase', compositeHtml({
      width: 1440, height: 860, columns: 2, rows: 2,
      panels: tokens.map(([key, note]) => ({
        src: preparePage(work, '07-analytics-report.html', key), tag: key, title: note, note: '07-analytics-report',
      })),
    }), 1440, 860);

    // 3. Four signature archetypes.
    const archetypes = [
      ['01-table-list.html', '01', 'Table list', 'count tabs · one-line rows · pills only where action is needed', 1560],
      ['08-batch-import-wizard.html', '08', 'Batch import wizard', 'step 2 validation · pager', 1400],
      ['09-kanban-board.html', '09', 'Kanban board', '1px lane dividers', 1280],
      ['12-ai-assistant-chat.html', '12', 'AI assistant chat', 'grounded answers · file attachment', 1280],
    ];
    total += capture(work, 'archetypes-showcase', compositeHtml({
      width: 1440, height: 860, columns: 2, rows: 2,
      panels: archetypes.map(([file, code, title, note, pageW]) => ({
        src: preparePage(work, file, 'jp-b2b-standard'), tag: code, title, note, pageW,
      })),
    }), 1440, 860);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  console.log(`total ${Math.round(total / 1024)} KB`);
}

main();
