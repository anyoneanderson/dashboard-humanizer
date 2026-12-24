# 承認済み HTML モックから React、Next.js、Astro、Tailwind CSS への本番移植規約

`dashboard-humanizer` で管理画面を新規作成または全面再構築するときは、対象リポジトリが React、Next.js、Astro、Vue、Tailwind CSS であっても、先に依存ゼロの単一 HTML モックを作って静的チェッカー（`dashboard-humanizer-check.mjs`）を `FAIL 0` で通過させる。HTML 仕様の検査通過と利用者承認（または確認省略の指定）が済んだあとに、トークンの採寸値や 1px 罫線を崩さず、shadcn の初期スタイル衝突や AI スロップの再発を防ぎながら本番コンポーネントへ移植する手順を定める。既存の主領域を活かして現地で手直しする場合は `references/unslop-audit.ja.md` に従う。

## 1. 新規構築で単一 HTML 仕様を先に通す理由

1. Tailwind や UI ライブラリの標準クラスから直接 JSX を書き起こすと、学習データに多い SaaS テンプレート（`grid-cols-4 rounded-xl shadow-md border-l-4 p-6 text-gray-500`）へ引き戻され、情報密度と引き算の設計が崩れやすい。
2. 単一 HTML であれば、`dashboard-humanizer-check.mjs --render --contact-sheet` がバンドラなしで 55 個の CSS カスタムプロパティ、行高、ボタン枠線、文字コントラスト、フォーカスリング、`#demo-controls` の全状態を約 2 秒で検査できる。
3. アプリのリポジトリ内であっても、先に `mocks/<screen>.html`（またはルーター外の作業用ディレクトリ）へ Step 3〜4 の HTML 仕様を保存して `FAIL 0` を通し、そのファイルを移植時の比較基準にする。

## 2. トークン接続と `next/font` の配置位置

承認済み HTML の `:root { ... }` ブロック（`TOKENS:BEGIN` から `TOKENS:END` まで。Step 1 で上書きした `--brand-*`、`--radius-base`、`--density-row-h` を含む）を、そのまま `app/globals.css` または `src/styles/tokens.css` へ転記する。`--ui-*` の採寸値を Tailwind 標準の `gray` / `slate` パレットや標準余白へ丸めて置き換えない。

### Tailwind CSS v4（`@theme`）

```css
/* globals.css — ここには :root のカスタムプロパティと @theme の対応付けだけを置く */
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

### Tailwind CSS v3（`tailwind.config.ts`）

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

### `next/font` のフォント変数は `<body>` ではなく `<html>` に付与する

Next.js App Router（`app/layout.tsx`）で `next/font` の変数クラス（`notoSansJp.variable`、`jetBrainsMono.variable`）を渡す先は、`<body>` ではなく `<html>` にする。

```tsx
<html lang="ja" className={`${notoSansJp.variable} ${jetBrainsMono.variable}`}>
```

`:root` のカスタムプロパティは `<html>` 上で解決されるため、`--font-noto-sans-jp` を `<body>` にだけ付与すると、`:root` 内の `--ui-font-sans: var(--font-noto-sans-jp), ...` が空のまま評価され、ポータル内のダイアログや `:root` を継承する要素で意図しない代替フォントへ落ちてしまう。

## 3. 段階移行時の CSS 分離と shadcn 共存ガード

既存の Next.js、Tailwind、shadcn リポジトリへ管理画面ルートを追加または段階移行するときは、次の 3 点でスタイルの衝突を防ぐ。

1. `globals.css` には `:root` の `--ui-*` / `--brand-*` 定義と `@theme inline` だけを置き、`body`、`table`、`th`、`td`、`button`、`input` のような要素セレクタを直接書かない。背景色、文字色、`line-break: strict`、テーブル行高などの要素スタイルは CSS Modules のラッパークラス（`admin-shell.module.css` の `.adminRoot` など）に閉じ込め、公開ページや未移行ルートへ波及させない。
2. shadcn 導入済みの `globals.css` には `@layer base { * { @apply border-border; } }` が入っていることが多く、色クラスを伴わない `border` や `border-t` は自動的に shadcn 側の `--border` 色を参照する。`.adminRoot` 配下および CSS Modules では、表や区切り線に `border-color: var(--ui-border)`（ボタンや入力枠には `var(--ui-border-strong)`）を明示して 1px 罫線のコントラストを守る。
3. コンポーネントは画面骨格と `BLOCK:Bxx` の単位で分割し、高密度テーブル、詳細ペイン、下部固定保存バー、権限マトリクスの構造 CSS は `*.module.css`（Astro では `<style>`）に保つ。Grid や Flex の子要素に入力欄や省略表示テキストを置く箇所には `min-width: 0`（`min-w-0`）を付け、`1024px` 幅での入力枠のはみ出しを防ぐ。

## 4. Radix プリミティブ直接接続、アイコン、未接続フォームの扱い

1. 確認モーダル（`B04`、`B13`）、右ドロワー（`04`、`09`）、絞り込みポップオーバー（`B09`）、タブ（`01`、`06`）、`?` 補足ツールチップは、`p-6` や `rounded-xl` や `shadow-lg` を抱えた shadcn ラッパー（`components/ui/card.tsx` や `dialog.tsx`）をそのまま使わず、`@radix-ui/react-dialog`、`@radix-ui/react-popover`、`@radix-ui/react-tabs`、`@radix-ui/react-tooltip` のヘッドレス部品へ直接 `--ui-*` の面・角丸・影クラスを当てて接続する。
2. CDN 版 Lucide の `<script>` は除去し、`lucide-react`、`lucide-vue-next`、`@lucide/astro` から同じアイコン名を `strokeWidth={1.75}` と `aria-hidden="true"` で描画する。SSO ログインボタンの `<svg data-brand-logo="...">` とグラフの `<svg data-chart>` は維持する。
3. 右下の `#demo-controls`（`B19`）や `setTimeout` による擬似保存トーストは本番コードへ残さない。空状態（`B01`、`B02`）、スケルトン（`B05`）、再試行バナー（`B06`）、一括操作バー（`B08`）は実データの取得・選択状態で分岐させ、今回の PR 範囲外でバックエンド API が未実装の操作ボタンは、ダミーの成功処理をつながず `disabled` と業務上の状態を示す `title` で正直に表示する。Next.js App Router（`next-intl` の `<Link>` を含む）は画面内に入った `<Link>` の遷移先を自動で先読み（`?_rsc=...`）するため、今回の作業範囲ではまだ作成していない遷移先へのサイドバーリンクやパンくずリンクには `prefetch={false}` を付け、未実装ルートへの `404 (Not Found)` 応答でコンソールや `render-check.mjs` が失敗するのを防ぐ。
4. フォーム各項目のインラインエラー表示枠には `min-height: 1lh`（`font-size: var(--ui-text-xs); color: var(--ui-danger-ink)`）を確保するか、画面上部の `B03` バナーに集約し、送信やフォーカス移動のたびに入力欄の縦位置がガタつかないようにする。

## 5. 移植時のスロップ再発防止チェック

移植後の `.tsx`、`.jsx`、`.astro`、`.vue` ディレクトリには `dashboard-humanizer-check.mjs --follow-imports` を実行し、ルート配下だけでなく `./`、`../`、`@/`、`~/` で読み込まれる共有コンポーネントと `.module.css` / `.css` スタイルシート（`:root` のトークン定義ブロック、`node_modules`、`.next` は除外）も含めて次の違反を機械的に止める。

- `grid-cols-3` / `grid-cols-4` による上部 KPI カード列（`kpi-card-grid`）、`border rounded-*` カードの入れ子や `内側角丸 > max(4px, 外側角丸 - 外側余白)` の不整合（`nested-boxed-cards`）、`.module.css` の `2px` 以上の `border-left` / `border-inline-start` や Tailwind の `border-l-2` / `4` / `[2..8px]` サイド線（`side-stripe-border`）、集計帯・`<dl>`・`<table>` の直上で同じ数値を 2 個以上繰り返す要約枠（`inline-metric-dump`）を入れない。
- 日本語の `h1`〜`h3` に `font-bold`（`700` 以上）を当てず（`heavy-jp-heading`）、日本語ラベルに `text-[10px]` や `text-[11px]` を使わず（`tiny-jp-text`）、「さらに表示（残り 64 件）」のような残件数入りボタン文言（`verbose-action-button`）や `bg-[#...]` の直書き色、`mt-[13px]` のような奇数ピクセル指定（`hardcoded-hex-outside-tokens`）を残さない。
- `bg-clip-text text-transparent`、グラフ外の `bg-gradient-to-*`（`from-[#2563EB] to-[#7D4AEA]` のような 16 進指定を含む）、色付き発光（`shadow-indigo-500/...` や `shadow-[0_0_20px_#7D4AEA]`）、絵文字、文字付きリンクやボタン内の `→`・`↗` および `<ArrowRight />` / `<ArrowUpRight />` / `<MoveRight />` アイコン（`arrow-suffix`）、文字付きの `variant="ghost"` ボタン、`hover:scale-*` や親の `group transition-all` と子の `group-hover:scale-*` の組み合わせやスケルトン外の `animate-pulse`（`excessive-motion`）を足さない。

## 6. 配線保持と複数状態ブラウザ同等性の自動検収

移植完了前に次の 3 コマンドを実行し、静的規則、配線保持、実ブラウザ全状態描画のすべてで問題がないことを確認する。

```bash
# 1. ルート本体と ./, ../, @/, ~/ の読み込み先コンポーネントに対する静的スキャン（FAIL 0 必須）
node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs --follow-imports <app-route-dir>

# 2. 承認済み HTML 仕様との見出し、表列名、フォーム項目名、リンク比較（共有部品を分けた場合は --after に続けて並べる）
node <skill-dir>/references/scripts/wiring-check.mjs compare \
  --compare-html mocks/<screen>.html \
  --after <app-route-dir> [shared-components-dir ...]

# 3. 1440x900 と 1024x768 の実ブラウザ検査および複数状態コンタクトシート出力（非同期描画待ちは --settle-ms 400 を追加）
node <skill-dir>/references/scripts/render-check.mjs <dev-server-url> \
  --states default,empty,filtered,loading,error,dialog \
  --contact-sheet <scratch>/port-states.png
```
