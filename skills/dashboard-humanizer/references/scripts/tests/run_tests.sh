#!/usr/bin/env bash
# Contract tests for the dashboard-humanizer skill.
#
# Checks:
#   1. The 11 token CSS files exist and define the same 55 CSS custom properties.
#   2. Every archetype skeleton passes the slop checker with FAIL 0 / WARN 0
#      under each token set (12 x 11 = 132 runs).
#   3. Every block catalog passes the same way (3 x 11 = 33 runs), and the
#      BLOCK:B01..B21 markers appear exactly once (BEGIN and END) in the expected file.
#   4. Synthetic negative fixtures trigger each of the static FAIL rules, --allow waives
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
expect_fail arrow-suffix "$(fixture arrowspan '' '<h1>請求書</h1><a href="#detail">詳細を見る <span aria-hidden="true">→</span></a>')" 'arrow-suffix (HTML <span aria-hidden="true">→</span>)'
expect_fail arrow-suffix "$(fixture arrowne '' '<h1>外部連携</h1><a href="https://example.com">仕様書 <span aria-hidden="true">↗</span></a>')" 'arrow-suffix (HTML <span aria-hidden="true">↗</span>)'
expect_fail arrow-suffix "$(fixture arrowascii '' '<h1>Invoices</h1><button type="button" class="btn">View all -></button>')" 'arrow-suffix (ASCII ->)'
expect_fail arrow-suffix "$(fixture arrowlucide '' '<h1>請求書</h1><a href="#detail">詳細を見る <i data-lucide="arrow-right"></i></a>')" 'arrow-suffix (data-lucide="arrow-right" in text link)'
expect_fail arrow-suffix "$(fixture arrowsvgcls '' '<h1>外部連携</h1><button type="button" class="btn">仕様書を開く <svg class="lucide lucide-arrow-up-right" viewBox="0 0 24 24"><path d="M7 17L17 7"/></svg></button>')" 'arrow-suffix (.lucide-arrow-up-right in text button)'
expect_fail inline-metric-dump "$(fixture calloutstrip '' '<h1>監査結果</h1><p class="summary-lead">全 970 件のうち要対応は 12 件（1.2%）です。</p><div class="summary-strip"><div><span>総件数</span><span>970 件</span></div><div><span>要対応</span><span>12 件</span></div><div><span>要対応率</span><span>1.2%</span></div></div>')" 'inline-metric-dump (summary <p> repeating figures above summary-strip)'
expect_fail inline-metric-dump "$(fixture calloutdl '' '<h1>導入効果</h1><div class="callout">確認工数を 1/3、差し戻し率を 1/2 に削減しました。</div><dl><dt>確認工数</dt><dd>1/3</dd><dt>差し戻し率</dt><dd>1/2</dd></dl>')" 'inline-metric-dump (summary <div> repeating ratios above <dl>)'
expect_fail verbose-action-button "$(fixture btnrem1 '' '<h1>監査ログ</h1><button type="button" class="btn">さらに表示（残り 64 件）</button>')" 'verbose-action-button (さらに表示（残り 64 件）)'
expect_fail verbose-action-button "$(fixture btnrem2 '' '<h1>監査ログ</h1><button type="button" class="btn">もっと見る (残り12件)</button>')" 'verbose-action-button (もっと見る (残り12件))'
expect_fail verbose-action-button "$(fixture btnrem3 '' '<h1>Audit Logs</h1><button type="button" class="btn">Load more (64 remaining)</button>')" 'verbose-action-button (Load more (64 remaining))'
expect_fail badge-flood "$(fixture badge4 '' '<h1>監査指摘</h1><table><tbody><tr><td><span class="badge badge--danger">重大</span><span class="tag">認証</span><span class="badge badge--info">自動検出</span><span class="badge badge--warn">未確認</span></td></tr></tbody></table>')" 'badge-flood (4+ badges in one cell)'
expect_fail badge-flood "$(fixture badgecryptic '' '<h1>監査指摘</h1><table><tbody><tr><td><span class="badge badge--danger">C 1</span><span class="badge badge--warn">H 10</span></td></tr></tbody></table>')" 'badge-flood (cryptic 1-letter badge C 1)'
expect_fail badge-flood "$(fixture badgegreen '' '<header class="page-header"><h1>監査レポート</h1><span class="badge badge--success">網羅率: 完全</span></header>')" 'badge-flood (routine green completion header badge)'
expect_fail hidden-disabled-reason "$(fixture disabledtitle '' '<h1>監査設定</h1><button type="button" class="btn" disabled title="読み取り権限が有効な対象がないため実行できません">診断を開始</button>')" 'hidden-disabled-reason (disabled button with reason in title)'
expect_fail misaligned-table-action "$(fixture thnumaction '' '<h1>取引先</h1><table><thead><tr><th>取引先名</th><th class="num">操作</th></tr></thead><tbody><tr><td>株式会社青葉ロジスティクス</td><td><button type="button" class="btn">編集</button></td></tr></tbody></table>')" 'misaligned-table-action (<th class="num">操作</th>)'
expect_fail kpi-card-grid "$(fixture strip6 '' '<h1>監査集計</h1><section class="summary-strip"><div class="summary-strip__cell"><span>重大</span><span>1</span></div><div class="summary-strip__cell"><span>高</span><span>4</span></div><div class="summary-strip__cell"><span>中</span><span>8</span></div><div class="summary-strip__cell"><span>低</span><span>12</span></div><div class="summary-strip__cell"><span>要確認</span><span>2</span></div><div class="summary-strip__cell"><span>保留</span><span>3</span></div></section>')" 'kpi-card-grid (6-cell summary-strip > limit 5)'
expect_fail overloaded-meta-bar "$(fixture overviewmeta '' '<h1>監査レポート</h1><section class="report-overview"><div class="report-overview__summary"><p>今期の監査結果の概要です。</p></div><div class="report-overview__meta"><span>対象: billing-api</span><span>実行者: 高橋 修平</span><span>作成日時: 2026/12/08 09:00</span><span>監査 ID: AUD-2041</span></div><div class="scanner-strip"><span class="badge badge--warn">要確認 2 件</span></div></section>')" 'overloaded-meta-bar (4-item report-overview__meta + 3-block report-overview)'
expect_fail leaked-backend-jargon "$(fixture jargoncfg '' '<h1>実行環境</h1><p>隔離環境（consumer: sandbox）で検証ジョブを実行します。</p>')" 'leaked-backend-jargon (consumer: sandbox)'
expect_fail leaked-backend-jargon "$(fixture jargonenum '' '<h1>適用範囲</h1><ul><li>アプリ全体（app）</li><li>テナント（tenant）</li><li>個人（user）</li></ul>')" 'leaked-backend-jargon (アプリ全体（app） enum key)'
expect_fail leaked-backend-jargon "$(fixture jargonengine '' '<h1>判定情報</h1><dl><dt>判定エンジン</dt><dd><span class="mono">typesafe.decision / jev-1.14.0</span></dd></dl>')" 'leaked-backend-jargon (typesafe.decision / jev-1.14.0)'
expect_fail leaked-backend-jargon "$(fixture jargonuuid '' '<h1>実行詳細</h1><p>ジョブ識別子: <span class="mono">0d42c284-492f-4ccf-822b-cd7718ff14ad</span></p>')" 'leaked-backend-jargon (raw 36-char UUID)'
expect_fail leaked-backend-jargon "$(fixture jargonhd '' '<h1>シングルサインオン設定</h1><label><span>Google Workspace ドメイン hd</span><input type="text" /></label>')" 'leaked-backend-jargon (ドメイン hd OAuth param)'
expect_fail inline-metric-dump "$(fixture headwrapcount '' '<div class="section__head"><div><h2>登録対象一覧</h2><span class="section__meta">3 件登録済み</span></div></div>')" 'inline-metric-dump (wrapped heading row "3 件登録済み")'
expect_fail two-line-table-cell "$(fixture triagecell '' '<h1>監査履歴</h1><table><tbody><tr><td class="num"><div class="triage-cell"><span>12 件</span><span class="badge badge--info">未確認 3</span></div></td></tr></tbody></table>')" 'two-line-table-cell (plain count + sibling badge in <td>)'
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
<button class="btn btn--ghost btn--icon" aria-label="閉じる"><i data-lucide="x"></i></button>
<button class="btn btn--ghost btn--icon" aria-label="別タブで開く"><i data-lucide="arrow-up-right"></i></button>')"
row clean0 'blockquote, :focus-visible, active 2px nav indicator and clean load-more button pass (exit 0)' "$(fixture stripeexempt 'blockquote { border-left: 3px solid #94A3B8; padding-left: 12px; } .row:focus-visible { border-left: 2px solid #0077C7; } .nav a[aria-current="page"] { border-left: 2px solid #0077C7; }' '<h1>監査ログ</h1><nav class="nav"><a href="/logs" aria-current="page">ログ一覧</a></nav><blockquote>監査メモの引用</blockquote><button type="button" class="btn">さらに表示</button>')"
row clean0 'one-line table cells and a heading without side captions pass (exit 0)' "$(fixture oneline '' '<div class="block-head"><h2>請求履歴</h2><button class="btn" type="button">CSV を出力</button></div>
<table><tbody><tr><td><span class="cell-primary">株式会社青葉ロジスティクス</span></td><td>東京都品川区</td></tr></tbody></table>')"
row clean0 '<svg data-brand-logo="google"> on a provider button passes through (exit 0)' "$(fixture brandlogo '.provider { border: 1px solid #D5DAE1; }' '<h1>ログイン</h1>
<button type="button" class="provider"><svg data-brand-logo="google" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/></svg>Google Workspace でログイン</button>')"
row clean0 'neutral skeleton shimmer, a 0 0 0 3px focus ring, one heading caption and text symbols pass (exit 0)' "$(fixture neutral '.skeleton { background: linear-gradient(90deg, #EEF0F3 25%, #F5F6F8 50%, #EEF0F3 75%); } .btn:focus-visible { box-shadow: 0 0 0 3px rgba(0, 119, 199, 0.35); } .panel { box-shadow: 0 1px 2px rgba(16, 24, 40, 0.06), 0 0 0 1px rgba(16, 24, 40, 0.08); }' '<h1>取引先</h1><p>締め日は毎月 25 日です。</p>
<h2>並び順</h2><div class="toolbar"><a href="#next">次へ</a></div>
<table><tbody><tr><td>株式会社青葉ロジスティクス</td><td>前年比 +12.4% ↑</td><td>© ™ ⌘K #1024 *</td></tr></tbody></table><div class="skeleton"></div>')"
row clean0 'multi-sentence prose mentioning one count per sentence passes inline-metric-dump (exit 0)' "$(fixture multiprose '' '<h1>診断レポート</h1>
<p>権限確認を欠く経路が 1 件見つかりました。実行ファイルは 1,200 行を超えています。確信度が低い 2 件は担当者確認に残しました。</p>')"
row clean0 'disabled pager button without title excuse and 1x4 B10 summary-strip with business acronyms pass (exit 0)' "$(fixture cleanb10 '' '<h1>請求書出力</h1>
<section class="summary-strip"><div class="summary-strip__cell"><span>対象</span><span>128 件</span></div><div class="summary-strip__cell"><span>請求額合計</span><span>¥4,820,000</span></div><div class="summary-strip__cell"><span>未入金</span><span>¥320,000</span></div><div class="summary-strip__cell"><span>要確認</span><span>2 件</span></div></section>
<p>詳細報告書（PDF）と一覧（CSV）を出力します。技術ログ: <code>0d42c284-492f-4ccf-822b-cd7718ff14ad / consumer: sandbox</code></p>
<button type="button" class="btn" disabled aria-label="前のページ">前へ</button>')"

# --- 4c. Direct .tsx Tailwind / JSX admin slop scanning ---------------------
tsx_fixture() {
  local name="$1" body="$2"
  cat > "$TMP_DIR/fixture-$name.tsx" <<EOF
import React, { useState } from 'react';
import { Search, Download, X, ArrowRight, ArrowUpRight, MoveRight, MoveUpRight } from 'lucide-react';

interface InvoiceRow { id: string; client: string; amount: number; }

export function Screen({ rows, remaining = 64 }: { rows: Array<InvoiceRow>; remaining?: number }) {
  const [selected, setSelected] = useState<string[]>([]);
  const MAX_RETRY_COUNT = 3;
  return (
$body
  );
}
EOF
  printf '%s\n' "$TMP_DIR/fixture-$name.tsx"
}

row section "# 4c. Direct .tsx Tailwind + JSX admin slop rules"
expect_fail kpi-card-grid "$(tsx_fixture tsx-kpi '    <main className="p-6"><div className="grid grid-cols-4 gap-4"><div className="border rounded-xl p-4">総件数 128</div><div className="border rounded-xl p-4">未承認 12</div><div className="border rounded-xl p-4">承認済 98</div><div className="border rounded-xl p-4">差戻し 3</div></div></main>')" 'TSX kpi-card-grid (4 cards in grid-cols-4)'
expect_fail kpi-card-grid "$(tsx_fixture tsx-kpimap '    <main className="p-6"><div className="grid md:grid-cols-4 gap-4">{stats.map((s) => (<Card key={s.id} className="p-4"><span>{s.value}</span></Card>))}</div></main>')" 'TSX kpi-card-grid (stats.map in md:grid-cols-4)'
expect_fail side-stripe-border "$(tsx_fixture tsx-stripe '    <main className="p-6"><div className="border-l-4 border-blue-500 pl-3">支払期限超過</div></main>')" 'TSX side-stripe-border (border-l-4)'
expect_fail side-stripe-border "$(tsx_fixture tsx-stripe2 '    <main className="p-6"><div className="border-l-[3px] border-slate-700 pl-3">要確認</div></main>')" 'TSX side-stripe-border (border-l-[3px])'
expect_fail nested-boxed-cards "$(tsx_fixture tsx-nested '    <main className="p-6"><div className="border rounded-xl bg-white p-6"><div className="border rounded-xl bg-slate-50 p-4">内側のカード</div></div></main>')" 'TSX nested-boxed-cards (with radius mismatch)'
expect_fail heavy-jp-heading "$(tsx_fixture tsx-heavy '    <main className="p-6"><h1 className="text-xl font-bold">請求書一覧</h1></main>')" 'TSX heavy-jp-heading (font-bold on JP h1)'
expect_fail tiny-jp-text "$(tsx_fixture tsx-tiny '    <main className="p-6"><h1>請求書</h1><span className="text-[10px]">締め日 25 日</span></main>')" 'TSX tiny-jp-text (text-[10px] on JP label)'
expect_fail arrow-suffix "$(tsx_fixture tsx-arrow '    <main className="p-6"><h1>請求書</h1><Button className="border px-3">詳細を見る →</Button></main>')" 'TSX arrow-suffix (trailing → on Button)'
expect_fail arrow-suffix "$(tsx_fixture tsx-arrowspan '    <main className="p-6"><h1>請求書</h1><a href="/admin/invoices">詳細を見る <span aria-hidden="true">→</span></a></main>')" 'TSX arrow-suffix (<span aria-hidden="true">→</span>)'
expect_fail arrow-suffix "$(tsx_fixture tsx-arrowne '    <main className="p-6"><h1>外部連携</h1><a href="https://example.com">仕様書 <span aria-hidden="true">↗</span></a></main>')" 'TSX arrow-suffix (<span aria-hidden="true">↗</span>)'
expect_fail arrow-suffix "$(tsx_fixture tsx-arrowicon1 '    <main className="p-6"><h1>請求書</h1><a href="/admin/invoices">一覧を見る <ArrowRight className="w-4 h-4" /></a></main>')" 'TSX arrow-suffix (<ArrowRight /> inside text <a>)'
expect_fail arrow-suffix "$(tsx_fixture tsx-arrowicon2 '    <main className="p-6"><h1>外部連携</h1><Button className="border px-3">仕様書を開く <ArrowUpRight className="w-4 h-4" /></Button></main>')" 'TSX arrow-suffix (<ArrowUpRight /> inside text <Button>)'
expect_fail arrow-suffix "$(tsx_fixture tsx-moveright '    <main className="p-6"><h1>監査</h1><button type="button" className="btn border px-3">次へ進む <MoveRight className="w-4 h-4" /></button></main>')" 'TSX arrow-suffix (<MoveRight /> inside text <button>)'
expect_fail inline-metric-dump "$(tsx_fixture tsx-dupmetric '    <main className="p-6"><h1>月次売上</h1><div className="mb-3 text-sm">売上合計 ¥4,820,000、前年比 +12.4% の実績です。</div><table><thead><tr><th>売上合計</th><th>前年比</th></tr></thead><tbody><tr><td>¥4,820,000</td><td>+12.4%</td></tr></tbody></table></main>')" 'TSX inline-metric-dump (summary <div> repeating 2+ figures above <table>)'
expect_fail verbose-action-button "$(tsx_fixture tsx-btnrem '    <main className="p-6"><h1>監査ログ</h1><button type="button" className="btn border px-3">さらに表示（残り {remaining} 件）</button></main>')" 'TSX verbose-action-button (さらに表示（残り {remaining} 件）)'
expect_fail glow-shadow "$(tsx_fixture tsx-glow '    <main className="p-6"><h1>請求書</h1><button type="button" className="px-3 py-1 shadow-lg shadow-purple-500/40">発行する</button></main>')" 'TSX glow-shadow (shadow-purple-500/40)'
expect_fail glow-shadow "$(tsx_fixture tsx-hexglow '    <main className="p-6"><h1>請求書</h1><button type="button" className="px-3 py-1 shadow-[0_0_20px_#7D4AEA]">発行する</button></main>')" 'TSX glow-shadow (arbitrary hex shadow-[0_0_20px_#7D4AEA])'
expect_fail gradient-text "$(tsx_fixture tsx-gradtxt '    <main className="p-6"><h1 className="bg-gradient-to-r from-indigo-500 to-pink-500 bg-clip-text text-transparent">売上レポート</h1></main>')" 'TSX gradient-text (bg-clip-text text-transparent)'
expect_fail decorative-gradient "$(tsx_fixture tsx-gradbg '    <main className="p-6"><h1>請求書</h1><div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-4 text-white">締め処理</div></main>')" 'TSX decorative-gradient (bg-gradient-to-r)'
expect_fail decorative-gradient "$(tsx_fixture tsx-hexgrad '    <main className="p-6"><div className="loading-shell"><div className="bg-gradient-to-r from-[#2563EB] to-[#7D4AEA] p-4 text-white">AI 集計</div></div></main>')" 'TSX decorative-gradient (arbitrary purple hex from-[#2563EB] to-[#7D4AEA])'
expect_fail decorative-gradient "$(tsx_fixture tsx-arbgrad '    <main className="p-6"><h1>請求書</h1><div className="bg-[linear-gradient(135deg,#2563EB,#7D4AEA)] p-4 text-white">締め処理</div></main>')" 'TSX decorative-gradient (arbitrary bg-[linear-gradient(...)])'
expect_fail emoji-in-ui "$(tsx_fixture tsx-emoji '    <main className="p-6"><h1>請求管理 🚀</h1></main>')" 'TSX emoji-in-ui'
expect_fail excessive-motion "$(tsx_fixture tsx-motion '    <main className="p-6"><h1>請求管理</h1><div className="transition-all hover:scale-105 p-4">取引先</div></main>')" 'TSX excessive-motion (transition-all hover:scale-105)'
expect_fail excessive-motion "$(tsx_fixture tsx-splitmotion '    <main className="p-6"><h1>請求管理</h1><div className="group transition-all border p-4"><span className="inline-block group-hover:scale-105">取引先</span></div></main>')" 'TSX excessive-motion (split parent group transition-all + child group-hover:scale-105)'
expect_fail invisible-ghost-button "$(tsx_fixture tsx-ghost '    <main className="p-6"><h1>請求設定</h1><Button variant="ghost">変更を取り消す</Button></main>')" 'TSX invisible-ghost-button (variant="ghost" with text)'
expect_fail arrow-suffix "$(tsx_fixture tsx-link-arrow '    <main className="p-6"><h1>監査一覧</h1><Link href="/admin/audits" className="btn"><span>レポートを見る</span><ArrowUpRight className="w-4 h-4" /></Link></main>')" 'TSX arrow-suffix (<ArrowUpRight /> inside Next.js <Link>)'
expect_fail verbose-action-button "$(tsx_fixture tsx-ternary-verbose '    <main className="p-6"><h1>一括登録</h1><button type="button" className="btn">{selected.length > 0 ? "要修正の 3 件を除いて 125 件を今すぐ取り込む" : "取り込む"}</button></main>')" 'TSX verbose-action-button (one ternary branch exceeds 18 units)'
expect_fail kpi-card-grid "$(tsx_fixture tsx-strip6 '    <main className="p-6"><h1>監査レポート</h1><section className="summary-strip"><div className="summary-strip__cell"><span>重大</span><span>{remaining}</span></div><div className="summary-strip__cell"><span>高</span><span>4</span></div><div className="summary-strip__cell"><span>中</span><span>8</span></div><div className="summary-strip__cell"><span>低</span><span>12</span></div><div className="summary-strip__cell"><span>要確認</span><span>2</span></div><div className="summary-strip__cell"><span>保留</span><span>1</span></div></section></main>')" 'TSX kpi-card-grid (6-cell semantic .summary-strip)'
expect_fail kpi-card-grid "$(tsx_fixture tsx-strip-stacked '    <main className="p-6"><h1>監査レポート</h1><section className="summary-strip"><div className="summary-strip__cell"><span>重大</span><span>1</span></div><div className="summary-strip__cell"><span>高</span><span>4</span></div><div className="summary-strip__cell"><span>中</span><span>8</span></div></section><section className="summary-strip"><div className="summary-strip__cell"><span>未確認</span><span>5</span></div><div className="summary-strip__cell"><span>確定</span><span>6</span></div><div className="summary-strip__cell"><span>誤検知</span><span>2</span></div></section></main>')" 'TSX kpi-card-grid (2 stacked semantic .summary-strip blocks)'
expect_fail badge-flood "$(tsx_fixture tsx-badge-row '    <main className="p-6"><h1>監査指摘</h1><div role="listbox"><button type="button" role="option" className="finding-row"><span className="badge">重大</span><span className="tag">認証</span><span className="badge">自動検出</span><span className="badge">未確認</span></button></div></main>')" 'TSX badge-flood (4 badges in role="option" row)'
expect_fail badge-flood "$(tsx_fixture tsx-badge-cryptic '    <main className="p-6"><h1>監査指摘</h1><table><tbody><tr><td><span className="badge">C {remaining}</span></td></tr></tbody></table></main>')" 'TSX badge-flood (cryptic 1-letter JSX expression badge C {remaining})'
expect_fail hidden-disabled-reason "$(tsx_fixture tsx-disabled-title '    <main className="p-6"><h1>監査一覧</h1><button type="button" className="btn" disabled={rows.length === 0} title={rows.length > 0 ? "監査を実行" : "対象データがありません"}>監査を開始</button></main>')" 'TSX hidden-disabled-reason (disabled={...} with reason in title={...})'
expect_fail misaligned-table-action "$(tsx_fixture tsx-th-num-action '    <main className="p-6"><h1>請求一覧</h1><table><thead><tr><th>取引先</th><th className="num">操作</th></tr></thead><tbody><tr><td>株式会社青葉ロジスティクス</td><td><button type="button" className="btn">詳細</button></td></tr></tbody></table></main>')" 'TSX misaligned-table-action (<th className="num">操作</th>)'
row clean0 "TSX ternary button labels (both branches <= 18 units) and 1x4 B10 summary-strip pass with FAIL 0" "$(tsx_fixture tsx-ternary-ok '    <main className="min-h-screen bg-[var(--ui-bg)] text-[var(--ui-ink)]">
      <h1 className="font-semibold">請求出力</h1>
      <section className="summary-strip">
        <div className="summary-strip__cell"><span>総件数</span><span>{rows.length}</span></div>
        <div className="summary-strip__cell"><span>未入金</span><span>4</span></div>
        <div className="summary-strip__cell"><span>入金済</span><span>24</span></div>
        <div className="summary-strip__cell"><span>要確認</span><span>1</span></div>
      </section>
      <button type="button" className="btn border border-[var(--ui-border-strong)] px-3" disabled={rows.length === 0}>
        {selected.length > 0 ? "ログイン処理中..." : "モックアカウントでログイン"}
      </button>
      <button type="button" className="btn border border-[var(--ui-border-strong)] px-3">
        <Download className="w-4 h-4" />
        <span>{selected.length > 0 ? "報告書を生成しています..." : "報告書を生成"}</span>
      </button>
    </main>')"
row warns "TSX hardcoded-hex-outside-tokens warns on arbitrary hex and odd px (exit 0)" "$(tsx_fixture tsx-hex '    <main className="p-6"><h1>請求一覧</h1><div className="bg-[#123456] mt-[13px] h-[31px] text-white">集計</div></main>')" hardcoded-hex-outside-tokens
row clean0 "TSX clean token-mapped admin screen passes with FAIL 0 / WARN 0" "$(tsx_fixture tsx-clean '    <main className="min-h-screen bg-[var(--ui-bg)] text-[var(--ui-ink)]">
      <header className="flex items-center justify-between border-b border-[var(--ui-border)] px-8 py-4">
        <h1 className="text-[length:var(--ui-text-xl)] font-semibold text-[var(--brand-heading)]">請求一覧</h1>
        <div className="flex items-center gap-2">
          <button type="button" className="btn inline-flex items-center gap-1.5 border border-[var(--ui-border-strong)] px-3 h-8">
            <Download className="w-4 h-4" />
            CSV を出力
          </button>
          <Button variant="ghost" aria-label="閉じる"><X className="w-4 h-4" /></Button>
          <Button variant="ghost" className="btn--icon" aria-label="詳細へ移動"><ArrowRight className="w-4 h-4" /></Button>
        </div>
      </header>
      <div className="skeleton animate-pulse h-8 bg-[var(--ui-bg-subtle)]" aria-busy="true" />
      <div className="table-wrap border border-[var(--ui-border)] bg-[var(--ui-surface)]">
        <table>
          <thead><tr><th>取引先</th><th className="num">請求額</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><td>{r.client}</td><td className="num">{r.amount}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>')"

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
printf '\n# 5. Bilingual references, the 33-pattern index and SKILL.md\n'
heading_count() { grep -cE '^#{1,6} ' "$1"; }
for base in tokens/catalog dashboard-rules parts-index framework-porting unslop-audit adversarial-evaluator; do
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
  decorative-gradient glow-shadow emoji-in-ui arrow-suffix excessive-motion \
  badge-flood hidden-disabled-reason misaligned-table-action \
  hardcoded-hex-outside-tokens placeholder-name; do
  grep -q "\`$rule\`" "$SKILL_DIR/SKILL.md" || fail "SKILL.md fix table names $rule"
done
skill_absent=""
for name in "${ARCHETYPES[@]}"; do grep -qs "$name.html" "$SKILL_DIR/SKILL.md" || skill_absent="$skill_absent $name.html"; done
for name in "${BLOCK_FILES[@]}"; do grep -qs "blocks/$name.html" "$SKILL_DIR/SKILL.md" || skill_absent="$skill_absent blocks/$name.html"; done
if [ -z "$skill_absent" ]; then pass "SKILL.md names every archetype and block file"; else fail "SKILL.md names every archetype and block file" "missing:$skill_absent"; fi

skill_lines="$(awk 'END { print NR }' "$SKILL_DIR/SKILL.md")"
if [ "$skill_lines" -lt 300 ]; then pass "SKILL.md is under 300 lines ($skill_lines)"; else fail "SKILL.md is under 300 lines" "lines=$skill_lines"; fi

QUALITY="$REPO_ROOT/scripts/check_skill_quality.sh"
if [ -f "$QUALITY" ]; then
  quality_out="$(bash "$QUALITY" "$SKILL_DIR/SKILL.md" 2>&1)"
  if [ $? -eq 0 ]; then pass "check_skill_quality.sh passes for SKILL.md"; else fail "check_skill_quality.sh passes for SKILL.md" "$quality_out"; fi
else
  skip "check_skill_quality.sh (not found outside the repository)"
fi

# --- 6. Directory scan & wiring-check.mjs -----------------------------------
printf '\n# 6. Directory scanning and wiring-check.mjs\n'
WIRING="$REFS_DIR/scripts/wiring-check.mjs"
DIR_SCAN="$TMP_DIR/dir-scan"
mkdir -p "$DIR_SCAN/before" "$DIR_SCAN/after-ok" "$DIR_SCAN/after-broken"

cat > "$DIR_SCAN/before/page.tsx" <<'EOF'
import Link from 'next/link';
export default function InvoicesPage({ register }: any) {
  return (
    <main>
      <h1>請求一覧</h1>
      <div data-testid="kpi-cards" className="grid grid-cols-3 gap-4">
        <div className="border rounded-xl p-4">総件数 40</div>
        <div className="border rounded-xl p-4">未入金 4</div>
        <div className="border rounded-xl p-4">完了 36</div>
      </div>
      <Link href="/admin/invoices/new">新規作成</Link>
      <form action="/api/invoices/filter" data-testid="filter-form">
        <input name="keyword" aria-label="検索語" />
        <input {...register('customerCode')} aria-label="取引先コード" />
        <button type="submit" className="btn">絞り込む</button>
      </form>
      <table>
        <thead><tr><th>請求番号</th><th>取引先</th><th>請求額</th></tr></thead>
        <tbody><tr><td>INV-01</td><td>株式会社青葉ロジスティクス</td><td>¥120,000</td></tr></tbody>
      </table>
    </main>
  );
}
EOF

cat > "$DIR_SCAN/after-ok/page.tsx" <<'EOF'
import Link from 'next/link';
export default function InvoicesPage({ register }: any) {
  return (
    <main className="bg-[var(--ui-bg)] text-[var(--ui-ink)]">
      <h1 className="font-semibold">請求一覧</h1>
      <div role="tablist">
        <button role="tab" aria-selected="true">すべて 40</button>
        <button role="tab" aria-selected="false">未入金 4</button>
      </div>
      <Link href="/admin/invoices/new">新規作成</Link>
      <form action="/api/invoices/filter" data-testid="filter-form">
        <input name="keyword" aria-label="検索語" />
        <input {...register('customerCode')} aria-label="取引先コード" />
        <button type="submit" className="btn border border-[var(--ui-border-strong)]">絞り込む</button>
      </form>
      <table>
        <thead><tr><th>請求番号</th><th>取引先</th><th>請求額</th></tr></thead>
        <tbody><tr><td>INV-01</td><td>株式会社青葉ロジスティクス</td><td>¥120,000</td></tr></tbody>
      </table>
    </main>
  );
}
EOF

cat > "$DIR_SCAN/after-broken/page.tsx" <<'EOF'
export default function InvoicesPage() {
  return (
    <main>
      <h1>請求一覧</h1>
      <form action="/api/invoices/filter">
        <input name="keyword" aria-label="検索語" />
      </form>
      <table><thead><tr><th>請求番号</th></tr></thead></table>
    </main>
  );
}
EOF

dir_fail_out="$("$NODE_BIN" "$CHECKER" "$DIR_SCAN/before" 2>&1)"
if [ $? -eq 1 ] && printf '%s\n' "$dir_fail_out" | grep -q 'kpi-card-grid'; then
  pass "directory scan catches .tsx kpi-card-grid inside a route folder"
else
  fail "directory scan catches .tsx kpi-card-grid inside a route folder" "$dir_fail_out"
fi

dir_ok_out="$("$NODE_BIN" "$CHECKER" "$DIR_SCAN/after-ok" 2>&1)"
if [ $? -eq 0 ] && printf '%s\n' "$dir_ok_out" | grep -q '^FAIL 0 / WARN 0$'; then
  pass "directory scan passes polished token-mapped route folder"
else
  fail "directory scan passes polished token-mapped route folder" "$dir_ok_out"
fi

"$NODE_BIN" "$WIRING" extract --json "$DIR_SCAN/before" > "$TMP_DIR/wiring-before.json"
if [ $? -eq 0 ] && grep -q 'customerCode' "$TMP_DIR/wiring-before.json" && grep -q '/admin/invoices/new' "$TMP_DIR/wiring-before.json"; then
  pass "wiring-check.mjs extract captures Link href, form action, input name, register() and data-testid"
else
  fail "wiring-check.mjs extract captures wiring items"
fi

wiring_drop_out="$("$NODE_BIN" "$WIRING" compare --before "$TMP_DIR/wiring-before.json" --after "$DIR_SCAN/after-broken" 2>&1)"
if [ $? -eq 1 ] && printf '%s\n' "$wiring_drop_out" | grep -q 'customerCode' && printf '%s\n' "$wiring_drop_out" | grep -q '/admin/invoices/new'; then
  pass "wiring-check.mjs compare fails with exit 1 when links, register() fields or data-testids are dropped"
else
  fail "wiring-check.mjs compare fails on dropped wiring" "$wiring_drop_out"
fi

wiring_waive_out="$("$NODE_BIN" "$WIRING" compare --before "$TMP_DIR/wiring-before.json" --after "$DIR_SCAN/after-ok" --allow-drop testIds:kpi-cards 2>&1)"
if [ $? -eq 0 ] && printf '%s\n' "$wiring_waive_out" | grep -q 'WIRING PASS'; then
  pass "wiring-check.mjs compare passes when preserved and retired KPI testid is waived via --allow-drop"
else
  fail "wiring-check.mjs compare passes with --allow-drop" "$wiring_waive_out"
fi

# Test --follow-imports across relative (../) and repo-root (@/, ~/) imports while skipping node_modules and .next
FOLLOW_APP="$TMP_DIR/follow-app"
mkdir -p "$FOLLOW_APP/app/admin/invoices" "$FOLLOW_APP/src/components/admin" "$FOLLOW_APP/components/shared" "$FOLLOW_APP/node_modules/fake-pkg" "$FOLLOW_APP/.next/server"
cat > "$FOLLOW_APP/package.json" <<'EOF'
{ "name": "follow-app-fixture", "private": true }
EOF
cat > "$FOLLOW_APP/app/admin/invoices/page.tsx" <<'EOF'
import { SlopBanner } from '@/components/admin/SlopBanner';
import { ActionRow } from '~/components/shared/ActionRow';
import { RelWidget } from '../../../src/components/admin/RelWidget';
import { IgnoredPkg } from 'fake-pkg';
export default function Page() {
  return <main className="bg-[var(--ui-bg)]"><h1 className="font-semibold">請求一覧</h1><SlopBanner /><ActionRow /><RelWidget /><IgnoredPkg /></main>;
}
EOF
cat > "$FOLLOW_APP/src/components/admin/SlopBanner.tsx" <<'EOF'
export function SlopBanner() {
  return <div className="bg-gradient-to-r from-[#2563EB] to-[#7D4AEA] p-4 text-white">AI 要約</div>;
}
EOF
cat > "$FOLLOW_APP/components/shared/ActionRow.tsx" <<'EOF'
export function ActionRow() {
  return <div className="group transition-all"><button type="button" className="border px-3 group-hover:scale-105">承認 <span aria-hidden="true">↗</span></button></div>;
}
EOF
cat > "$FOLLOW_APP/src/components/admin/RelWidget.tsx" <<'EOF'
import styles from './RelWidget.module.css';
export function RelWidget() {
  return <div className={styles.callout}>期限超過</div>;
}
EOF
cat > "$FOLLOW_APP/src/components/admin/RelWidget.module.css" <<'EOF'
:root {
  --local-tiny: 10px;
}
.callout {
  border-inline-start: 3px solid var(--brand-accent);
  padding-left: 12px;
}
blockquote.quote {
  border-left: 3px solid var(--ui-border-strong);
}
.navTab[aria-selected="true"] {
  border-left: 2px solid var(--brand-accent);
}
EOF
cat > "$FOLLOW_APP/node_modules/fake-pkg/index.tsx" <<'EOF'
export function IgnoredPkg() {
  return <h1>node_modules 内の絵文字 🚀</h1>;
}
EOF
cat > "$FOLLOW_APP/node_modules/fake-pkg/slop.module.css" <<'EOF'
.bad { font-size: 9px; border-left: 4px solid #ff0000; }
EOF
cat > "$FOLLOW_APP/.next/server/chunk.tsx" <<'EOF'
export function NextChunk() {
  return <h1>.next 内の絵文字 🤖</h1>;
}
EOF
cat > "$FOLLOW_APP/.next/server/chunk.css" <<'EOF'
.bad { font-size: 9px; border-left: 4px solid #ff0000; }
EOF

css_dir_out="$("$NODE_BIN" "$CHECKER" "$FOLLOW_APP/src/components/admin" 2>&1)"
if [ $? -eq 1 ] \
  && printf '%s\n' "$css_dir_out" | grep -q 'RelWidget\.module\.css' \
  && printf '%s\n' "$css_dir_out" | grep -q 'side-stripe-border' \
  && ! printf '%s\n' "$css_dir_out" | grep -q 'tiny-jp-text'; then
  pass "directory scan checks .module.css files while skipping :root token blocks and blockquote/nav exemptions"
else
  fail "directory scan checks .module.css files while skipping :root token blocks" "$css_dir_out"
fi

no_follow_out="$("$NODE_BIN" "$CHECKER" "$FOLLOW_APP/app/admin/invoices" 2>&1)"
if [ $? -eq 0 ] && printf '%s\n' "$no_follow_out" | grep -q '^FAIL 0 / WARN 0$'; then
  pass "route scan without --follow-imports checks only files inside the route directory"
else
  fail "route scan without --follow-imports checks only files inside the route directory" "$no_follow_out"
fi

follow_out="$("$NODE_BIN" "$CHECKER" --follow-imports "$FOLLOW_APP/app/admin/invoices" 2>&1)"
if [ $? -eq 1 ] \
  && printf '%s\n' "$follow_out" | grep -q 'decorative-gradient' \
  && printf '%s\n' "$follow_out" | grep -q 'excessive-motion' \
  && printf '%s\n' "$follow_out" | grep -q 'arrow-suffix' \
  && printf '%s\n' "$follow_out" | grep -q 'side-stripe-border' \
  && ! printf '%s\n' "$follow_out" | grep -q 'emoji-in-ui'; then
  pass "--follow-imports follows relative (../) and repo-root (@/, ~/) imports while skipping node_modules and .next"
else
  fail "--follow-imports follows relative and @/ ~/ imports while skipping node_modules and .next" "$follow_out"
fi

# Test multi-path wiring-check.mjs: { href } nav array, fetch('/api/...'), ${id} vs $%7Bid%7D normalization, and .map() heading exclusion
MP_DIR="$TMP_DIR/multipath-wiring"
mkdir -p "$MP_DIR/before-route" "$MP_DIR/before-nav" "$MP_DIR/after-route" "$MP_DIR/after-nav"
cat > "$MP_DIR/before-nav/Sidebar.tsx" <<'EOF'
const NAV_ITEMS = [
  { label: '請求一覧', href: '/admin/invoices' },
  { label: '監査ログ', href: '/admin/audit-logs' },
];
export function Sidebar() {
  return <aside><h2>{NAV_ITEMS.map((item) => (<span key={item.href}>{item.label}</span>))}</h2></aside>;
}
EOF
cat > "$MP_DIR/before-route/page.tsx" <<'EOF'
export default function BeforeInvoiceDetail({ id }: { id: string }) {
  async function onSubmit() {
    await fetch('/api/invoices/approve', { method: 'POST' });
    await fetch(`/api/invoices/${id}`, { method: 'PATCH' });
  }
  return (
    <main>
      <h1>請求詳細</h1>
      <h2>{['基本情報', '明細'].map((tab) => (<span key={tab}>{tab}</span>))}</h2>
      <a href="/admin/invoices/$%7Bid%7D/history">変更履歴</a>
      <button type="button" onClick={onSubmit}>承認する</button>
    </main>
  );
}
EOF
cat > "$MP_DIR/after-nav/Sidebar.tsx" <<'EOF'
const NAV_ITEMS = [
  { label: '請求一覧', href: '/admin/invoices' },
  { label: '監査ログ', href: '/admin/audit-logs' },
];
export function Sidebar() {
  return <nav aria-label="管理メニュー">{NAV_ITEMS.map((item) => (<span key={item.href}>{item.label}</span>))}</nav>;
}
EOF
cat > "$MP_DIR/after-route/page.tsx" <<'EOF'
import Link from 'next/link';
export default function AfterInvoiceDetail({ invoice }: { invoice: { id: string } }) {
  async function handleSave() {
    await fetch('/api/invoices/approve', { method: 'POST' });
    await fetch(`/api/invoices/${invoice.id}`, { method: 'PATCH' });
  }
  return (
    <main>
      <h1>請求詳細</h1>
      <Link href={`/admin/invoices/${invoice.id}/history`} prefetch={false}>変更履歴</Link>
      <button type="button" onClick={handleSave}>承認する</button>
    </main>
  );
}
EOF

MP_MANIFEST="$TMP_DIR/multipath-before.json"
mp_extract_out="$("$NODE_BIN" "$WIRING" extract "$MP_DIR/before-route" "$MP_DIR/before-nav" --out "$MP_MANIFEST" 2>&1)"
if [ $? -eq 0 ] && [ -s "$MP_MANIFEST" ] \
  && grep -q '"/admin/audit-logs"' "$MP_MANIFEST" \
  && grep -q '"/api/invoices/approve"' "$MP_MANIFEST" \
  && grep -q '"/admin/invoices/\${id}/history"' "$MP_MANIFEST" \
  && ! grep -q '\.map(' "$MP_MANIFEST" \
  && ! grep -q '\$%7B' "$MP_MANIFEST"; then
  pass "wiring-check.mjs multi-path extract --out captures { href } arrays, fetch('/api/...'), normalized \${id}, and excludes .map() headings"
else
  fail "wiring-check.mjs multi-path extract --out precision check" "$mp_extract_out $(cat "$MP_MANIFEST" 2>/dev/null)"
fi

mp_compare_pos="$("$NODE_BIN" "$WIRING" compare --before "$MP_MANIFEST" --after "$MP_DIR/after-route" "$MP_DIR/after-nav" 2>&1)"
mp_compare_rep="$("$NODE_BIN" "$WIRING" compare --before "$MP_MANIFEST" --after "$MP_DIR/after-route" --after "$MP_DIR/after-nav" 2>&1)"
if [ $? -eq 0 ] && printf '%s\n' "$mp_compare_pos" | grep -q 'WIRING PASS' && printf '%s\n' "$mp_compare_rep" | grep -q 'WIRING PASS'; then
  pass "wiring-check.mjs compare passes across multi-path and repeatable --after with normalized <a>/<Link> \${id} URLs"
else
  fail "wiring-check.mjs compare multi-path / repeatable --after" "pos=$mp_compare_pos rep=$mp_compare_rep"
fi

# --- 7. snapshot-url.mjs SSRF guard -----------------------------------------
printf '\n# 7. snapshot-url.mjs SSRF guard\n'
SNAPSHOT="$REFS_DIR/scripts/snapshot-url.mjs"
for bad_url in \
  "file:///etc/passwd" \
  "data:text/html,<h1>hello</h1>" \
  "http://169.254.169.254/latest/meta-data/" \
  "http://[::ffff:169.254.169.254]/latest/meta-data/" \
  "http://metadata.google.internal/computeMetadata/v1/"; do
  ssrf_out="$("$NODE_BIN" "$SNAPSHOT" "$bad_url" "$TMP_DIR/blocked.html" 2>&1)"
  ssrf_code=$?
  if [ "$ssrf_code" -eq 2 ] && [ ! -e "$TMP_DIR/blocked.html" ]; then
    pass "snapshot-url.mjs rejects $bad_url with exit 2"
  else
    fail "snapshot-url.mjs rejects $bad_url with exit 2" "exit=$ssrf_code out=$ssrf_out"
  fi
done

# --- 8. render-check.mjs (?state= URL harness & --contact-sheet) ------------
printf '\n# 8. render-check.mjs (?state= URL harness & multi-state contact sheet)\n'
RENDER="$REFS_DIR/scripts/render-check.mjs"
SHEET_PNG="$TMP_DIR/forms-contact-sheet.png"
SLICES_OUT="$TMP_DIR/forms-slices"
render_out="$("$NODE_BIN" "$RENDER" "$REFS_DIR/blocks/forms-and-settings.html" --states default,dragover,step-next --slices-dir "$SLICES_OUT" --contact-sheet "$SHEET_PNG" 2>&1)"
render_code=$?
if [ "$render_code" -eq 3 ]; then
  skip "render-check.mjs browser checks (Playwright unavailable on this runner)"
else
  if [ "$render_code" -eq 0 ] && [ -s "$SHEET_PNG" ] \
    && [ -s "$SLICES_OUT/desktop-default-01-fold.png" ] \
    && [ -s "$SLICES_OUT/desktop-focus-ring.png" ] \
    && [ -s "$SLICES_OUT/narrow-1024-01-fold.png" ] \
    && ! cmp -s "$SLICES_OUT/desktop-default-01-fold.png" "$SLICES_OUT/desktop-focus-ring.png" \
    && printf '%s\n' "$render_out" | grep -q '^FAIL 0 / WARN 0$'; then
    pass "render-check.mjs verifies forms-and-settings.html, separates resting default slice from desktop-focus-ring.png, and writes PNG contact sheet"
  else
    fail "render-check.mjs verifies forms-and-settings.html and writes separated focus/resting slices + PNG contact sheet" "exit=$render_code out=$render_out"
  fi

  # Verify B19 URL query-parameter boot harness actually mutates DOM state on ?state=dragover
  boot_verify="$("$NODE_BIN" -e '
    import { createServer } from "node:http";
    import { readFileSync } from "node:fs";
    import { loadPlaywright } from "'"$REFS_DIR"'/scripts/playwright-loader.mjs";
    const html = readFileSync("'"$REFS_DIR"'/blocks/forms-and-settings.html");
    const srv = createServer((_, res) => { res.writeHead(200, {"Content-Type": "text/html; charset=utf-8"}); res.end(html); });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const port = srv.address().port;
    const pw = await loadPlaywright();
    const browser = await pw.chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.route("https://fonts.**/**", (r) => r.abort());
    await page.goto(`http://127.0.0.1:${port}/?state=dragover`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(100);
    const active = await page.evaluate(() => ({
      booted: document.documentElement.dataset.demoBooted,
      dragover: document.querySelector("[data-dropzone]")?.classList.contains("is-dragover"),
      pressed: document.querySelector("#demo-controls [data-demo=\"dragover\"]")?.getAttribute("aria-pressed"),
    }));
    await browser.close();
    srv.close();
    if (active.booted === "1" && active.dragover === true && active.pressed === "true") console.log("BOOT_OK");
    else { console.error("BOOT_FAIL", JSON.stringify(active)); process.exit(1); }
  ' 2>&1)"
  if [ $? -eq 0 ] && printf '%s\n' "$boot_verify" | grep -q 'BOOT_OK'; then
    pass "B19 URL query harness (?state=dragover) activates #demo-controls state on load"
  else
    fail "B19 URL query harness (?state=dragover) activates #demo-controls state on load" "$boot_verify"
  fi

  # Verify dashboard-humanizer-check.mjs --render flag integration
  integrated_out="$("$NODE_BIN" "$CHECKER" --render --states default,empty "$REFS_DIR/archetypes/01-table-list.html" 2>&1)"
  if [ $? -eq 0 ] && printf '%s\n' "$integrated_out" | grep -q '^FAIL 0 / WARN 0$'; then
    pass "dashboard-humanizer-check.mjs --render --states default,empty passes on 01-table-list.html"
  else
    fail "dashboard-humanizer-check.mjs --render --states default,empty passes on 01-table-list.html" "$integrated_out"
  fi

  # Verify render-check.mjs catches horizontal overflow outside .table-wrap
  cat > "$TMP_DIR/overflow.html" <<'EOF'
<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>overflow</title>
<style>body { margin: 0; background: #F7F8FA; color: #1E2329; } .wide { width: 2200px; height: 40px; border: 1px solid #D5DAE1; }</style>
</head><body><main><h1>請求一覧</h1><div class="wide">横はみ出し要素</div></main></body></html>
EOF
  overflow_out="$("$NODE_BIN" "$RENDER" "$TMP_DIR/overflow.html" 2>&1)"
  if [ $? -eq 1 ] && printf '%s\n' "$overflow_out" | grep -q 'horizontal-overflow'; then
    pass "render-check.mjs catches horizontal-overflow outside .table-wrap with exit 1"
  else
    fail "render-check.mjs catches horizontal-overflow outside .table-wrap with exit 1" "$overflow_out"
  fi

  # Verify render-check.mjs + dashboard-humanizer-check.mjs --settle-ms report exact failing 404 resource URLs
  cat > "$TMP_DIR/delayed-404.html" <<'EOF'
<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>404check</title>
<style>body { margin: 0; background: #F7F8FA; color: #1E2329; }</style>
</head><body><main><h1>請求一覧</h1>
<script>
  setTimeout(() => { fetch('/api/unbuilt-prefetch-endpoint'); }, 180);
</script>
</main></body></html>
EOF
  err404_out="$("$NODE_BIN" "$CHECKER" --render --settle-ms 420 "$TMP_DIR/delayed-404.html" 2>&1)"
  if [ $? -eq 1 ] \
    && printf '%s\n' "$err404_out" | grep -q 'runtime-error' \
    && printf '%s\n' "$err404_out" | grep -q '404' \
    && printf '%s\n' "$err404_out" | grep -q '/api/unbuilt-prefetch-endpoint'; then
    pass "dashboard-humanizer-check.mjs --render --settle-ms forwards settle delay and reports exact failing 404 URL"
  else
    fail "dashboard-humanizer-check.mjs --render --settle-ms forwards settle delay and reports exact failing 404 URL" "$err404_out"
  fi
  # Verify render-check.mjs catches wrapped numeric count ("100 件") inside a narrow <td>
  cat > "$TMP_DIR/wrapped-td-count.html" <<'EOF'
<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>wrapcheck</title>
<style>
  body { margin: 0; background: #F7F8FA; color: #1E2329; font: 400 14px/1.5 sans-serif; }
  table { border-collapse: collapse; table-layout: fixed; width: 320px; }
  td { border: 1px solid #D5DAE1; padding: 6px 4px; }
  td.narrow-count { width: 34px; text-align: right; }
</style>
</head><body><main><h1>請求一覧</h1>
<table><tbody><tr><td>株式会社青葉ロジスティクス</td><td class="narrow-count"><span>100 件</span></td></tr></tbody></table>
</main></body></html>
EOF
  wrap_td_out="$("$NODE_BIN" "$RENDER" "$TMP_DIR/wrapped-td-count.html" 2>&1)"
  if [ $? -eq 1 ] && printf '%s\n' "$wrap_td_out" | grep -q 'two-line-table-cell'; then
    pass "render-check.mjs catches wrapped numeric count (\"100 件\") inside narrow <td> with exit 1"
  else
    fail "render-check.mjs catches wrapped numeric count (\"100 件\") inside narrow <td> with exit 1" "$wrap_td_out"
  fi
fi

printf '\nRESULT  passed=%s failed=%s skipped=%s\n' "$passed" "$failed" "$skipped"
[ "$failed" -eq 0 ]
