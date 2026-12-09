#!/usr/bin/env bash
# Contract tests for the dashboard-humanizer skill.
#
# Checks:
#   1. The 11 token CSS files exist and define the same 55 CSS custom properties.
#   2. Every archetype skeleton passes the slop checker with FAIL 0 / WARN 0
#      under each token set (12 x 11 = 132 runs).
#   3. Every block catalog passes the same way (3 x 11 = 33 runs), and the
#      BLOCK:B01..B21 markers appear exactly once (BEGIN and END) in the expected file.
#   4. Synthetic negative fixtures trigger each of the 21 FAIL rules, --allow waives
#      a rule (WAIV, exit 0), placeholder names WARN, neutral shimmer and focus rings pass, content inside
#      #demo-controls is exempt, icon-only ghost buttons pass, and
#      <svg data-brand-logo="..."> passes through.
#   5. English/Japanese reference pairs have the same heading count, both pattern
#      indexes list all 33 patterns, SKILL.md stays under 500 lines and passes the
#      repository's skill quality checker.
#
# Sections 2 to 4 run in ONE Node.js process: the checker source is compiled once
# and executed per document, instead of spawning node for every combination.
#
# Usage: bash run_tests.sh
# Environment:
#   NODE_BIN       Node.js executable (default: node)
#   ALLOW_PARTIAL  Set to 1 to report missing token/archetype/block files as SKIP
#                  and test only the files that are present.

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REFS_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
SKILL_DIR="$(cd "$REFS_DIR/.." && pwd)"
REPO_ROOT="$(cd "$SKILL_DIR/../.." && pwd)"
CHECKER="$REFS_DIR/scripts/dashboard-humanizer-check.mjs"
TOKENS_DIR="$REFS_DIR/tokens"
NODE_BIN="${NODE_BIN:-node}"
ALLOW_PARTIAL="${ALLOW_PARTIAL:-0}"
EXPECTED_PROPS=55

TOKEN_SETS=(
  jp-b2b-standard dev-dense-tool linear-light linear-dark stripe-fintech
  cal-monochrome ibm-carbon supabase-emerald terracotta-warm
  analytics-financial field-high-contrast
)
ARCHETYPES=(
  01-table-list 02-master-detail 03-stream-progress 04-single-form-drawer
  05-minimal-auth 06-entity-detail 07-analytics-report 08-batch-import-wizard
  09-kanban-board 10-permission-matrix 11-calendar-schedule 12-ai-assistant-chat
)
BLOCK_FILES=(states-and-feedback data-and-actions forms-and-settings)
# id:slug:file
BLOCKS=(
  B01:empty-initial:states-and-feedback
  B02:empty-filtered:states-and-feedback
  B03:inline-banner:states-and-feedback
  B04:confirm-dialog:states-and-feedback
  B05:skeleton-rows:states-and-feedback
  B06:partial-error-retry:states-and-feedback
  B07:action-toast:states-and-feedback
  B08:bulk-action-bar:data-and-actions
  B09:filter-popover:data-and-actions
  B10:inline-summary-strip:data-and-actions
  B11:audit-timeline:data-and-actions
  B12:code-markdown-preview:data-and-actions
  B13:command-palette-dialog:data-and-actions
  B21:table-total-footer:data-and-actions
  B14:file-dropzone:forms-and-settings
  B15:api-key-row-list:forms-and-settings
  B16:slim-step-header:forms-and-settings
  B17:member-role-list:forms-and-settings
  B18:danger-zone-section:forms-and-settings
  B19:demo-controls-panel:forms-and-settings
  B20:ai-chat-panel:forms-and-settings
)

passed=0
failed=0
skipped=0

pass() { printf 'PASS  %s\n' "$1"; passed=$((passed + 1)); }
fail() { printf 'FAIL  %s\n' "$1" >&2; [ -n "${2:-}" ] && printf '%s\n' "$2" | sed 's/^/      /' >&2; failed=$((failed + 1)); }
skip() { printf 'SKIP  %s\n' "$1"; skipped=$((skipped + 1)); }

missing() {
  if [ "$ALLOW_PARTIAL" = 1 ]; then skip "$1 (not present yet)"; else fail "$1 is missing"; fi
}

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/dashboard-humanizer-tests.XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT

if ! "$NODE_BIN" --version >/dev/null 2>&1; then
  printf 'Node.js not found (NODE_BIN=%s)\n' "$NODE_BIN" >&2
  exit 2
fi

# Prints the custom property names a token file defines, one per line, sorted.
token_props() {
  grep -oE '^[[:space:]]*--[A-Za-z0-9-]+[[:space:]]*:' "$1" | tr -d ' \t:' | LC_ALL=C sort -u
}

# --- 1. Token parity --------------------------------------------------------
printf '\n# 1. Token sets define the same %s custom properties\n' "$EXPECTED_PROPS"
PRESENT_SETS=()
for set in "${TOKEN_SETS[@]}"; do
  if [ -f "$TOKENS_DIR/$set.css" ]; then PRESENT_SETS+=("$set"); else missing "tokens/$set.css"; fi
done
for file in "$TOKENS_DIR"/*.css; do
  [ -e "$file" ] || continue
  name="$(basename "$file" .css)"
  case " ${TOKEN_SETS[*]} " in *" $name "*) ;; *) fail "tokens/$name.css is listed in the catalog" ;; esac
done
if [ "${#PRESENT_SETS[@]}" -gt 0 ]; then
  reference="${PRESENT_SETS[0]}"
  reference_props="$TMP_DIR/props-$reference.txt"
  token_props "$TOKENS_DIR/$reference.css" > "$reference_props"
  count="$(wc -l < "$reference_props" | tr -d ' ')"
  if [ "$count" = "$EXPECTED_PROPS" ]; then
    pass "$reference.css defines $EXPECTED_PROPS custom properties"
  else
    fail "$reference.css defines $EXPECTED_PROPS custom properties" "found $count"
  fi
  for set in "${PRESENT_SETS[@]:1}"; do
    props="$TMP_DIR/props-$set.txt"
    token_props "$TOKENS_DIR/$set.css" > "$props"
    diff_out="$(diff "$reference_props" "$props")"
    if [ -z "$diff_out" ]; then
      pass "$set.css matches $reference.css ($(wc -l < "$props" | tr -d ' ') properties)"
    else
      fail "$set.css matches $reference.css" "$diff_out"
    fi
  done
  for set in "${PRESENT_SETS[@]}"; do
    for name in tokens/catalog.md tokens/catalog.ja.md; do
      grep -q "$set.css" "$REFS_DIR/$name" || fail "$name documents $set.css"
    done
    grep -q "$set.css" "$SKILL_DIR/SKILL.md" || fail "SKILL.md documents $set.css"
  done
fi

# --- Manifest for the single Node.js run (sections 2 to 4) -----------------
# Each line: mode <TAB> label <TAB> html <TAB> extra
#   section  label is printed as a header
#   clean    html with TOKENS region replaced by extra (a CSS file) must give FAIL 0 / WARN 0
#   clean0   html as is must give FAIL 0 / WARN 0
#   fails    html must exit 1 and report FAIL <extra>
#   warns    html must exit 0 and report WARN <extra>
#   waived   html checked with --allow <extra> must exit 0 and report WAIV <extra>
MANIFEST="$TMP_DIR/manifest.tsv"
: > "$MANIFEST"
row() { printf '%s\t%s\t%s\t%s\n' "$1" "$2" "${3:-}" "${4:-}" >> "$MANIFEST"; }

add_matrix() {
  local file="$1" label="$2" set
  if ! grep -q '/\* TOKENS:BEGIN' "$file" || ! grep -q '/\* TOKENS:END \*/' "$file"; then
    fail "$label has TOKENS:BEGIN and TOKENS:END markers"
    return
  fi
  for set in "${PRESENT_SETS[@]}"; do
    row clean "$label is clean with $set" "$file" "$TOKENS_DIR/$set.css"
  done
}

printf '\n# 2-3. Collecting archetypes and blocks\n'
row section "# 2. Archetype skeletons pass the checker under every token set"
for name in "${ARCHETYPES[@]}"; do
  file="$REFS_DIR/archetypes/$name.html"
  if [ -f "$file" ]; then add_matrix "$file" "archetypes/$name.html"; else missing "archetypes/$name.html"; fi
done
for file in "$REFS_DIR"/archetypes/*.html; do
  [ -e "$file" ] || continue
  name="$(basename "$file" .html)"
  case " ${ARCHETYPES[*]} " in *" $name "*) ;; *) fail "archetypes/$name.html is listed in the catalog" ;; esac
done

row section "# 3. Block catalogs pass the checker under every token set"
for name in "${BLOCK_FILES[@]}"; do
  file="$REFS_DIR/blocks/$name.html"
  if [ -f "$file" ]; then add_matrix "$file" "blocks/$name.html"; else missing "blocks/$name.html"; fi
done
for entry in "${BLOCKS[@]}"; do
  IFS=: read -r id slug name <<< "$entry"
  file="$REFS_DIR/blocks/$name.html"
  [ -f "$file" ] || continue
  begin_count="$(grep -c "<!-- BLOCK:$id:$slug:BEGIN -->" "$file")"
  end_count="$(grep -c "<!-- BLOCK:$id:$slug:END -->" "$file")"
  begin_line="$(grep -n "<!-- BLOCK:$id:$slug:BEGIN -->" "$file" | head -1 | cut -d: -f1)"
  end_line="$(grep -n "<!-- BLOCK:$id:$slug:END -->" "$file" | head -1 | cut -d: -f1)"
  if [ "$begin_count" = 1 ] && [ "$end_count" = 1 ] && [ "${begin_line:-0}" -lt "${end_line:-0}" ]; then
    pass "blocks/$name.html has $id ($slug) markers once, BEGIN before END"
  else
    fail "blocks/$name.html has $id ($slug) markers once, BEGIN before END" "BEGIN=$begin_count END=$end_count"
  fi
done

# --- 4. Negative fixtures ---------------------------------------------------
fixture() {
  local name="$1" head_css="$2" body="$3"
  cat > "$TMP_DIR/fixture-$name.html" <<EOF
<!doctype html>
<html lang="ja">
<head><meta charset="utf-8"><title>fixture</title>
<style>
:root { --ui-bg: #F7F8FA; }
body { background: var(--ui-bg); }
$head_css
</style>
</head>
<body>
<main>
$body
</main>
</body>
</html>
EOF
  printf '%s\n' "$TMP_DIR/fixture-$name.html"
}
# expect_fail <rule> <fixture> [label]: the label defaults to the rule name.
expect_fail() { row fails "${3:-$1} fires with exit 1" "$2" "$1"; }

row section "# 4. Each FAIL rule fires on a synthetic fixture"
expect_fail tiny-jp-text "$(fixture tiny '.note { font-size: 10px; }' '<p class="note">締め日の注記</p>')"
expect_fail cream-background "$(fixture cream 'html { background: #F5F3EE; }' '<h1>請求書</h1>')"
expect_fail side-stripe-border "$(fixture stripe '.row { border-left: 4px solid #0077C7; }' '<div class="row">支払期限超過</div>')"
expect_fail nested-boxed-cards "$(fixture nested '' '<div class="card"><div class="card"><div class="card">取引先</div></div></div>')"
expect_fail kpi-card-grid "$(fixture kpi '' '<div class="stats"><div class="kpi-card">総件数 128</div><div class="kpi-card">処理中 12</div><div class="kpi-card">完了 98</div><div class="kpi-card">エラー 3</div></div>')"
expect_fail redundant-heading-caption "$(fixture caption '' '<h1>請求書一覧</h1><p>請求書の一覧です。</p>')"
expect_fail leaked-backend-jargon "$(fixture jargon '' '<h2>GET /runs/1024/events</h2>')"
expect_fail heavy-jp-heading "$(fixture heavy 'h1 { font-weight: 700; } h2 { font-weight: 700; } h3 { font-weight: 700; } th { font-weight: 700; } label { font-weight: 700; } dt { font-weight: 700; }' '<h1>経費精算</h1>')"
expect_fail inline-metric-dump "$(fixture metric '' '<h2>今月の請求 <span class="meta">8件・合計 ¥1,240,000</span></h2>
<p class="table-summary">128 件中 3 件が要確認・合計 ¥4,820,000・平均 ¥37,656・最終同期 2026/12/07 14:32</p>')"
expect_fail overloaded-meta-bar "$(fixture meta '' '<h1>株式会社ミナトロジスティクス</h1>
<div class="meta-bar"><span>担当 佐藤 美咲</span><span>作成 2026/11/02</span><span>更新 2026/12/07</span><span>部署 東日本営業部</span><span>プラン ビジネス</span><span>契約番号 C-20418</span></div>')"
expect_fail verbose-action-button "$(fixture button '' '<h1>商品の一括登録</h1><button type="button" class="btn-primary">要修正の 3 件を除いて 125 件を取り込む</button>')"
expect_fail ui-tutorial-copy "$(fixture tutorial '' '<h1>経費申請</h1><p>行を押すと詳細が開きます。</p><p>左の一覧で行を選ぶと右側が切り替わります。</p>')"
expect_fail hand-drawn-svg-icon "$(fixture svgicon '' '<h1>経費申請</h1><button type="button" aria-label="検索"><svg viewBox="0 0 24 24" width="16" height="16"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor"/></svg></button>')"
expect_fail invisible-ghost-button "$(fixture ghost '' '<h1>請求書の設定</h1><button class="btn btn--ghost" type="button">変更を取り消す</button>')"
expect_fail two-line-table-cell "$(fixture cellsub '' '<h1>取引先</h1><table><tbody><tr><td><span class="cell-primary">株式会社青葉ロジスティクス</span><span class="cell-sub">東京都品川区</span></td></tr></tbody></table>')"
expect_fail inline-metric-dump "$(fixture recentcount '' '<div class="block-head"><h2>請求履歴</h2><span class="meta">直近 8 件</span></div>')" 'inline-metric-dump (heading row "直近 8 件")'
expect_fail inline-metric-dump "$(fixture titlerow '' '<header class="title-row"><h1>製品カテゴリ別の内訳</h1><span class="meta">8 カテゴリ・前年を下回ったのは 1 カテゴリ</span></header>')" 'inline-metric-dump (title-row count commentary)'
expect_fail inline-metric-dump "$(fixture toolbar '' '<h1>案件ボード</h1><div class="toolbar"><input type="search" aria-label="検索" /><span class="muted">全 12件・期限超過 2件</span></div>')" 'inline-metric-dump (toolbar count chain)'
expect_fail ui-tutorial-copy "$(fixture truncation '' '<h1>取引先の一括取り込み</h1><p>正常な行は先頭の 5 件だけを並べています。残り 120 件は取り込み時にそのまま登録されます。</p>')" 'ui-tutorial-copy (mock truncation excuse)'
expect_fail ui-tutorial-copy "$(fixture narration '' '<h1>診断レポート</h1><p>請求データを診断しました。優先度の高い課題が 2 件あります。</p>')" 'ui-tutorial-copy (AI report narration)'
expect_fail ui-tutorial-copy "$(fixture greeting '' '<h1>データ照会</h1><p>こんにちは！何でも聞いてください</p>')" 'ui-tutorial-copy (chat greeting)'
expect_fail ui-tutorial-copy "$(fixture robot '' '<h1>データ照会</h1><p>🤖 AI アシスタント</p>')" 'ui-tutorial-copy (robot emoji)'
expect_fail heading-caption-habit "$(fixture capthabit '' '<h1>請求書</h1><p class="page-subtitle">取引先への請求をまとめて扱います</p>
<section><h2>今月の請求</h2><p>締め日までに送付する請求です</p><table><tbody><tr><td>INV-2041</td></tr></tbody></table></section>')"
expect_fail gradient-text "$(fixture gradtext '.hero-num { background: linear-gradient(90deg, #6D28D9, #DB2777); -webkit-background-clip: text; background-clip: text; color: transparent; }' '<h1>売上</h1><span class="hero-num">¥4,820,000</span>')"
expect_fail decorative-gradient "$(fixture gradbg '.banner { background: linear-gradient(135deg, #7C3AED 0%, #EC4899 100%); }' '<h1>請求書</h1><div class="banner">今月の締め処理</div>')"
expect_fail glow-shadow "$(fixture glow '.btn-primary { box-shadow: 0 0 16px rgba(124, 58, 237, 0.6); }' '<h1>請求書</h1><button type="button" class="btn-primary">発行する</button>')"
expect_fail emoji-in-ui "$(fixture emoji '' '<h1>請求書 📄</h1>')"
expect_fail arrow-suffix "$(fixture arrow '' '<h1>請求書</h1><a href="#detail">詳細を見る →</a>')"
expect_fail arrow-suffix "$(fixture arrowascii '' '<h1>Invoices</h1><button type="button" class="btn">View all -></button>')" 'arrow-suffix (ASCII ->)'
row warns "placeholder-name warns on a cliché dummy name (exit 0)" "$(fixture dummyname '' '<h1>取引先</h1><table><tbody><tr><td>山田太郎</td><td>サンプル株式会社</td></tr></tbody></table>')" placeholder-name
row waived "--allow kpi-card-grid waives the KPI grid (WAIV, exit 0)" "$(fixture kpiallow '' '<h1>概況</h1><div class="stats"><div class="kpi-card">総件数 128</div><div class="kpi-card">処理中 12</div><div class="kpi-card">完了 98</div><div class="kpi-card">エラー 3</div></div>')" kpi-card-grid

row section "# 4b. Exemptions"
row clean0 "content inside #demo-controls is exempt (exit 0)" "$(fixture demo '#demo-controls { position: fixed; right: 16px; bottom: 16px; }' '<h1>経費精算</h1>
<details id="demo-controls" data-demo-controls>
  <summary>モック操作</summary>
  <button type="button">エラー表示プレビュー</button>
  <button type="button">進行をシミュレート</button>
  <p>GET /runs/1024/events を再現用に呼ぶ</p>
  <p style="font-size: 10px">MAX_RETRY_COUNT</p>
  <button type="button" class="btn btn--ghost">状態を戻す</button>
</details>')"
row clean0 'icon-only ghost button with aria-label passes invisible-ghost-button (exit 0)' "$(fixture ghosticon '' '<h1>取引先</h1>
<button class="btn btn--ghost btn--icon" aria-label="閉じる"><i data-lucide="x"></i></button>')"
row clean0 'one-line table cells and a heading without side captions pass (exit 0)' "$(fixture oneline '' '<div class="block-head"><h2>請求履歴</h2><button class="btn" type="button">CSV を出力</button></div>
<table><tbody><tr><td><span class="cell-primary">株式会社青葉ロジスティクス</span></td><td>東京都品川区</td></tr></tbody></table>')"
row clean0 '<svg data-brand-logo="google"> on a provider button passes through (exit 0)' "$(fixture brandlogo '.provider { border: 1px solid #D5DAE1; }' '<h1>ログイン</h1>
<button type="button" class="provider"><svg data-brand-logo="google" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/></svg>Google Workspace でログイン</button>')"
row clean0 'neutral skeleton shimmer, a 0 0 0 3px focus ring, one heading caption and text symbols pass (exit 0)' "$(fixture neutral '.skeleton { background: linear-gradient(90deg, #EEF0F3 25%, #F5F6F8 50%, #EEF0F3 75%); } .btn:focus-visible { box-shadow: 0 0 0 3px rgba(0, 119, 199, 0.35); } .panel { box-shadow: 0 1px 2px rgba(16, 24, 40, 0.06), 0 0 0 1px rgba(16, 24, 40, 0.08); }' '<h1>取引先</h1><p>締め日は毎月 25 日です。</p>
<h2>並び順</h2><div class="toolbar"><a href="#next">次へ</a></div>
<table><tbody><tr><td>株式会社青葉ロジスティクス</td><td>前年比 +12.4% ↑</td><td>© ™ ⌘K #1024 *</td></tr></tbody></table><div class="skeleton"></div>')"
row clean0 'multi-sentence prose mentioning one count per sentence passes inline-metric-dump (exit 0)' "$(fixture multiprose '' '<h1>診断レポート</h1>
<p>権限確認を欠く経路が 1 件見つかりました。実行ファイルは 1,200 行を超えています。確信度が低い 2 件は担当者確認に残しました。</p>')"

# --- Run sections 2 to 4 in one Node.js process -----------------------------
RUNNER="$TMP_DIR/runner.mjs"
cat > "$RUNNER" <<'NODE'
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';

const [checker, manifest] = process.argv.slice(2);
const require = createRequire(pathToFileURL(checker).href);

// Compile the checker once as an async function body. ES module imports become
// require() calls, so the module-level state (findings) is fresh on every call.
function compileChecker() {
  let src = readFileSync(checker, 'utf8').replace(/^#!.*\n/, '');
  src = src.replace(/^[ \t]*import\s+([\s\S]*?)\s+from\s+(['"][^'"]+['"])\s*;?[ \t]*$/gm, (_, clause, mod) => {
    const parts = [];
    const named = clause.match(/\{[\s\S]*\}/);
    if (named) parts.push(`const ${named[0].replace(/\s+as\s+/g, ': ')} = __require(${mod});`);
    const ns = clause.match(/\*\s+as\s+([\w$]+)/);
    if (ns) parts.push(`const ${ns[1]} = __require(${mod});`);
    const def = clause.replace(/\{[\s\S]*\}/, '').replace(/\*\s+as\s+[\w$]+/, '').replace(/,/g, '').trim();
    if (def) parts.push(`const ${def} = (m => (m && m.default !== undefined ? m.default : m))(__require(${mod}));`);
    return parts.join(' ');
  });
  src = src.replace(/^[ \t]*export\s+(default\s+)?(?=(async\s+)?function|const|let|class)/gm, '');
  src = src.replace(/^[ \t]*export\s*\{[^}]*\}\s*;?/gm, '');
  src = src.replace(/import\.meta\.url/g, '__importMetaUrl');
  const wrapped = `(async function (__require, __importMetaUrl, process, console) {\n${src}\n})`;
  return new vm.Script(wrapped, { filename: checker }).runInThisContext();
}

class ExitSignal { constructor(code) { this.code = code; } }

let compiled = null;
try { compiled = compileChecker(); } catch { compiled = null; }

async function runChecker(file, html, args = []) {
  if (compiled) {
    const out = [];
    const log = (...a) => out.push(a.map(String).join(' '));
    const fakeProcess = {
      argv: [process.execPath, checker, ...args, file],
      env: process.env,
      cwd: () => process.cwd(),
      platform: process.platform,
      exitCode: undefined,
      stdout: { write: (s) => { out.push(String(s).replace(/\n$/, '')); return true; } },
      stderr: { write: (s) => { out.push(String(s).replace(/\n$/, '')); return true; } },
      exit: (code = 0) => { throw new ExitSignal(code); },
    };
    const fakeConsole = { log, error: log, warn: log, info: log };
    try {
      await compiled(require, pathToFileURL(checker).href, fakeProcess, fakeConsole);
      await new Promise((r) => setImmediate(r));
      return { status: fakeProcess.exitCode ?? 0, output: out.join('\n') };
    } catch (err) {
      if (err instanceof ExitSignal) return { status: err.code, output: out.join('\n') };
      // Unexpected in-process failure: fall through to a real child process.
    }
  }
  const r = spawnSync(process.execPath, [checker, ...args, file], { encoding: 'utf8' });
  return { status: r.status, output: `${r.stdout}${r.stderr}` };
}

function swapTokens(html, css) {
  const lines = html.split('\n');
  const begin = lines.findIndex((l) => l.includes('/* TOKENS:BEGIN'));
  const end = lines.findIndex((l, i) => i >= begin && l.includes('/* TOKENS:END */'));
  if (begin < 0 || end < 0) return null;
  return [...lines.slice(0, begin), css.replace(/\n$/, ''), ...lines.slice(end + 1)].join('\n');
}

import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
const work = mkdtempSync(join(tmpdir(), 'dum-run-'));

let passed = 0;
let failed = 0;
const cssCache = new Map();
const htmlCache = new Map();
const read = (cache, p) => { if (!cache.has(p)) cache.set(p, readFileSync(p, 'utf8')); return cache.get(p); };
const ok = (label) => { console.log(`PASS  ${label}`); passed++; };
const ng = (label, detail) => {
  console.error(`FAIL  ${label}`);
  if (detail) console.error(detail.split('\n').map((l) => `      ${l}`).join('\n'));
  failed++;
};
const clean = (r) => r.status === 0 && /^FAIL 0 \/ WARN 0$/m.test(r.output);

const started = Date.now();
for (const line of readFileSync(manifest, 'utf8').split('\n')) {
  if (!line) continue;
  const [mode, label, html, extra] = line.split('\t');
  if (mode === 'section') { console.log(`\n${label}`); continue; }
  if (mode === 'clean') {
    const swapped = swapTokens(read(htmlCache, html), read(cssCache, extra));
    if (swapped === null || !swapped.includes('</html>') || !swapped.includes('--brand-accent')) {
      ng(`${label} (token swap lost part of the page)`);
      continue;
    }
    const out = join(work, `${basename(html, '.html')}--${basename(extra, '.css')}.html`);
    writeFileSync(out, swapped);
    const r = await runChecker(out, swapped);
    clean(r) ? ok(label) : ng(`${label} (exit ${r.status})`, r.output);
  } else if (mode === 'clean0') {
    const r = await runChecker(html);
    clean(r) ? ok(label) : ng(`${label} (exit ${r.status})`, r.output);
  } else if (mode === 'fails') {
    const r = await runChecker(html);
    const hit = new RegExp(`^FAIL\\s+${extra}\\s`, 'm').test(r.output);
    r.status === 1 && hit ? ok(label) : ng(`${label} (exit ${r.status})`, r.output);
  } else if (mode === 'warns') {
    const r = await runChecker(html);
    const hit = new RegExp(`^WARN\\s+${extra}\\s`, 'm').test(r.output);
    r.status === 0 && hit ? ok(label) : ng(`${label} (exit ${r.status})`, r.output);
  } else if (mode === 'waived') {
    const r = await runChecker(html, html, ['--allow', extra]);
    const hit = new RegExp(`^WAIV\\s+${extra}\\s`, 'm').test(r.output) && /^FAIL 0 \/ WARN 0 \/ WAIV [1-9]/m.test(r.output);
    r.status === 0 && hit ? ok(label) : ng(`${label} (exit ${r.status})`, r.output);
  }
}
console.log(`\nNODE_RESULT ${passed} ${failed} ${Date.now() - started}ms ${compiled ? 'in-process' : 'spawn'}`);
NODE

node_output="$("$NODE_BIN" "$RUNNER" "$CHECKER" "$MANIFEST" 2>&1)"
node_status=$?
printf '%s\n' "$node_output" | grep -v '^NODE_RESULT '
result_line="$(printf '%s\n' "$node_output" | grep '^NODE_RESULT ' | tail -1)"
if [ -z "$result_line" ]; then
  fail "Node.js test runner finished (exit $node_status)"
else
  read -r _ node_passed node_failed node_ms node_mode <<< "$result_line"
  passed=$((passed + node_passed))
  failed=$((failed + node_failed))
  printf '      (%s checker runs in one Node.js process, %s, %s)\n' "$((node_passed + node_failed))" "$node_mode" "$node_ms"
fi

# --- 5. Bilingual references, pattern index and SKILL.md --------------------
printf '\n# 5. Bilingual references, the 32-pattern index and SKILL.md\n'
heading_count() { grep -cE '^#{1,6} ' "$1"; }
for base in tokens/catalog dashboard-rules parts-index; do
  en="$REFS_DIR/$base.md"
  ja="$REFS_DIR/$base.ja.md"
  if [ ! -s "$en" ] || [ ! -s "$ja" ]; then
    fail "$base.md and $base.ja.md both exist and are not empty"
    continue
  fi
  en_count="$(heading_count "$en")"
  ja_count="$(heading_count "$ja")"
  if [ "$en_count" = "$ja_count" ]; then
    pass "$base.md and $base.ja.md exist with $en_count headings each"
  else
    fail "$base.md and $base.ja.md have the same heading count" "en=$en_count ja=$ja_count"
  fi
done
for index in parts-index.md parts-index.ja.md; do
  file="$REFS_DIR/$index"
  [ -f "$file" ] || continue
  absent=""
  for name in "${ARCHETYPES[@]}"; do grep -q "$name.html" "$file" || absent="$absent $name.html"; done
  for entry in "${BLOCKS[@]}"; do
    IFS=: read -r id slug name <<< "$entry"
    grep -q "$id" "$file" && grep -q "$slug" "$file" && grep -q "$name.html" "$file" || absent="$absent $id:$slug"
  done
  if [ -z "$absent" ]; then pass "$index lists all ${#ARCHETYPES[@]} archetypes and ${#BLOCKS[@]} blocks"; else fail "$index lists all $(( ${#ARCHETYPES[@]} + ${#BLOCKS[@]} )) patterns" "missing:$absent"; fi
done
for rule in tiny-jp-text cream-background side-stripe-border nested-boxed-cards kpi-card-grid \
  redundant-heading-caption leaked-backend-jargon heavy-jp-heading inline-metric-dump \
  overloaded-meta-bar verbose-action-button ui-tutorial-copy hand-drawn-svg-icon \
  invisible-ghost-button two-line-table-cell heading-caption-habit gradient-text \
  decorative-gradient glow-shadow emoji-in-ui arrow-suffix placeholder-name; do
  grep -q "\`$rule\`" "$SKILL_DIR/SKILL.md" || fail "SKILL.md fix table names $rule"
done
skill_absent=""
for name in "${ARCHETYPES[@]}"; do grep -qs "$name.html" "$SKILL_DIR/SKILL.md" || skill_absent="$skill_absent $name.html"; done
for name in "${BLOCK_FILES[@]}"; do grep -qs "blocks/$name.html" "$SKILL_DIR/SKILL.md" || skill_absent="$skill_absent blocks/$name.html"; done
if [ -z "$skill_absent" ]; then pass "SKILL.md names every archetype and block file"; else fail "SKILL.md names every archetype and block file" "missing:$skill_absent"; fi

skill_lines="$(awk 'END { print NR }' "$SKILL_DIR/SKILL.md")"
if [ "$skill_lines" -lt 500 ]; then pass "SKILL.md is under 500 lines ($skill_lines)"; else fail "SKILL.md is under 500 lines" "lines=$skill_lines"; fi

QUALITY="$REPO_ROOT/scripts/check_skill_quality.sh"
if [ -f "$QUALITY" ]; then
  quality_out="$(bash "$QUALITY" "$SKILL_DIR/SKILL.md" 2>&1)"
  if [ $? -eq 0 ]; then pass "check_skill_quality.sh passes for SKILL.md"; else fail "check_skill_quality.sh passes for SKILL.md" "$quality_out"; fi
else
  skip "check_skill_quality.sh (not found outside the repository)"
fi

printf '\nRESULT  passed=%s failed=%s skipped=%s\n' "$passed" "$failed" "$skipped"
[ "$failed" -eq 0 ]
