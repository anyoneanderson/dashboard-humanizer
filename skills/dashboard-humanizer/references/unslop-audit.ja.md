# 既存管理画面の検査と手直し規約

`dashboard-humanizer` は新規モックの作成だけでなく、稼働中の React、Next.js、Astro、Vue、Tailwind CSS 製管理画面や公開 URL の検査、現地手直し、トークン確定済みアプリへの配下画面の追加にも使える。既存の管理画面から AI スロップを検出したいとき、既存の画面遷移やフォーム配線を保ったまま手直ししたいとき、既存の `--ui-*` トークンと共通シェルを引き継いで配下画面を追加・再構築したいとき、あるいは単一 HTML 仕様から組み直すべきかを判断するときはこの手順に従う。

## 1. 検査のみ、現地手直し、配下画面追加、新規構築の選び分け

コードに触れる前に、依頼内容とリポジトリの状態から次の 4 モードのどれで進めるかを決める。

| モード | 選ぶ条件 | 変更する範囲 | 必須の検証 |
| --- | --- | --- | --- |
| `audit` | 既存の `.tsx` / `.astro` / `.vue` ルートや稼働 URL のスロップ診断・採点だけを求められたとき | リポジトリ内のファイルは書き換えず、取得したスナップショットは作業用ディレクトリに保存する | `dashboard-humanizer-check.mjs`（URL がある場合は `snapshot-url.mjs` と `render-check.mjs --contact-sheet` も実行） |
| `polish` | 既存画面の 70% 主領域が業務目的に合っており、現地でスロップを除去したいとき | コンポーネントと `.module.css` / `.css` を現地で編集し、リンク・フォーム項目名・イベント配線は維持する | `wiring-check.mjs`（編集前の `extract` と編集後の `compare`）、`dashboard-humanizer-check.mjs --follow-imports`（`FAIL 0`）、起動可能なら `render-check.mjs --slices-dir` と独立した敵対的検収サブエージェント |
| `subpage` | すでに `:root` の `--ui-*` / `--brand-*` トークンと共通管理シェルが確定しているアプリ内で、配下ルートを新規追加または再構築するとき | 複雑な画面は先に `.dh-work/<slug>-spec.html`（既存の `--ui-*` トークンを読み込む単一 HTML）で引き算を固め、続いて共通シェル内のコンポーネントと `*.module.css` へ配線する | `dashboard-humanizer-check.mjs`（`.dh-work/<slug>-spec.html` の `--render` と移植後の `--follow-imports` `FAIL 0`）、既存置換や共有ナビ変更時は `wiring-check.mjs`（`extract` と `compare`）、起動可能なら `render-check.mjs --slices-dir` と独立した敵対的検収サブエージェント |
| `full` | `--ui-*` トークン未導入の新規画面を作るとき、または共通シェルと情報階層を含めて全面的に組み直すとき | 先に `mocks/<screen>.html` を作成して `FAIL 0` を通し、承認後に `framework-porting.ja.md` の手順で移植する | HTML 仕様に対する `dashboard-humanizer-check.mjs --render --contact-sheet` と、移植後コードへの `dashboard-humanizer-check.mjs --follow-imports` および `wiring-check.mjs` |

## 2. ソースコードおよび稼働 URL からの証跡取得

1. リポジトリ内のコンポーネントやルートディレクトリを対象にする場合は、編集を始める前に `wiring-check.mjs extract`（複数パスの同時指定と `--out` に対応）でルート本体と共有ナビゲーション部品の配線一覧を JSON に保存し、続いて `--follow-imports` を付けた `dashboard-humanizer-check.mjs` を実行する。`wiring-check.mjs` は `{ href: '/...' }` のナビゲーション配列や `fetch('/api/...')` の送信先も収集し、`<a>` と `<Link>` の `${id}` テンプレート URL を同一形式に正規化し、見出し内の `{...map(...)}` 式は除外する。`--follow-imports` は `./`、`../`、`@/`、`~/` で読み込まれるローカル部品と `.module.css` / `.css` スタイルシートを、`:root` のトークン定義ブロック、`node_modules`、`.next` を除いてたどる。
   ```bash
   node <skill-dir>/references/scripts/wiring-check.mjs extract \
     <route-dir> [shared-components-dir ...] \
     --out <scratch>/wiring-before.json
   node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs --follow-imports <route-dir>
   ```
2. ローカル開発サーバー（`http://localhost:3000/...`）やステージング環境の URL を対象にする場合は、`snapshot-url.mjs` で描画後の DOM と適用済み CSS ルールを静的 HTML として保存してから検査にかける。`snapshot-url.mjs` は SSRF 防止のため `file:`、`data:`、`169.254.*`、クラウドのメタデータホストを終了コード `2` で拒否し、実行時スクリプトを除去した HTML を出力する。`render-check.mjs` は HTTP `400` 以上（`404` の API や先読み URL を含む）の失敗 URL を `runtime-error` にそのまま記録し、非同期描画の待機時間を `--settle-ms <ms>` で調整できる。
   ```bash
   node <skill-dir>/references/scripts/snapshot-url.mjs <url> <scratch>/live.html --screenshot <scratch>/before.png
   node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs <scratch>/live.html
   node <skill-dir>/references/scripts/render-check.mjs <url> --settle-ms 300 --contact-sheet <scratch>/states-before.png
   ```

## 3. 状態に応じた 3 段階の判定基準

静的検査とブラウザ描画検査の結果を集めたら、対象画面を次の 3 段階のいずれかに分類し、編集に入る前に判定結果を 1 行で記録する。

| 判定段階 | 診断の基準 | 取る処置 |
| --- | --- | --- |
| `No slop` | 静的検査と描画検査がともに `FAIL 0` で、70% 主領域、`--density-row-h` の 1 行表示、`3.5:1` 以上の文字コントラスト、`:focus-visible` リングがそろっている状態 | `audit` でも `polish` でも編集を行わず、検査結果だけを報告して終える |
| `Light–Medium polish` | 主領域が 12 種の画面骨格（`01`〜`12`）のどれかと合致しており、指摘箇所が表上部の KPI カード列、左アクセント線、二重カード、太すぎる日本語見出し、12px 未満の文字、グラデーション、色付き発光、絵文字、末尾の右矢印文字（`->`）、枠線なし文字ボタン、直書き 16 進カラー、過剰なアニメーション、コントラスト不足に限られる状態 | 既存の配線を保ったまま、第 4 節の手順で現地手直し（`polish`）を進める |
| `Heavy archetype rebuild` | 画面の 70% を占める主領域が存在せず、多列テーブルにすべきデータが小カードのグリッドや 2 行積みのリストに散らばっている場合、あるいは裏側の API パスや内部状態値が画面構造全体に露出している状態 | アプリ側に `--ui-*` トークンと共通シェルが確定済みなら `subpage` で組み直し、未導入なら `full` モードで `mocks/<screen>.html` の `FAIL 0` を通してから移植する |

## 4. トークン固定と現地手直しの手順

判定が `Light–Medium polish` になった場合は、次の順序でコンポーネントを手直しする。

1. `references/tokens/*.css` の 11 系統から 1 つを選んでトークンを固定する（既存プロダクトの色を引き継ぐ場合は `extract-url-tokens.mjs` で採取し、`--brand-*`、`--radius-base`、`--density-row-h` の 3 ノブだけを上書きする）。既存アプリへ段階導入するときは `framework-porting.ja.md` 第 3 節に従い、`globals.css` には `:root` のカスタムプロパティと `@theme inline` の対応付けだけを置き、要素セレクタは `.adminRoot` や CSS Modules に閉じ込め、shadcn の `* { @apply border-border; }` に上書きされないよう `border-color: var(--ui-border)` を明示する。
2. 画面上部の 3〜4 枚並んだ KPI カード（`kpi-card-grid`）は件数付きタブまたは 1px 縦罫線の集計帯（`B10`）へ畳み、枠線カードの中に枠線カードを入れた構造（`nested-boxed-cards`）は内側の枠線を外して `1px` の `border-t` と余白で区切る。角丸を入れ子にする箇所では内側の角丸が `max(4px, 外側角丸 - 外側余白)` を超えないようにそろえる。
3. `.module.css` や `.css` の `2px` 以上の `border-left` / `border-inline-start` と Tailwind の `border-l-2` / `4` などのサイド線（`side-stripe-border`）、`bg-clip-text` のグラデーション文字、グラフ以外のグラデーション背景、色付き発光シャドウ（`shadow-indigo-500/...`）、絵文字、`hover:scale-*` やスケルトン以外の `animate-pulse`（`excessive-motion`）を除去する。文字付きリンクやボタン内の右矢印文字（`->` や `U+2192`）と `<ArrowRight />` / `<ArrowUpRight />` / `<MoveRight />` アイコン（`arrow-suffix`）、集計帯や `<dl>` や `<table>` の直上で同じ数値・比率を 2 個以上繰り返す要約段落（`inline-metric-dump`）、「さらに表示（残り 64 件）」のような残件数入りボタン文言（`verbose-action-button`）も削る。
4. 日本語見出し（`h1`〜`h3`）の `font-bold`（`700` 以上）は `font-semibold`（`600`）へ下げ、`text-[10px]` や `text-[11px]` の日本語ラベルは `12px`（`--ui-text-xs`）以上へ引き上げる。`bg-[#...]` のような直書き色や `mt-[13px]` のような奇数ピクセル指定（`hardcoded-hex-outside-tokens`）はトークン変数へ置き換え、文字を持つ `variant="ghost"` ボタンには `1px` の枠線を付ける。

## 5. トークン確定済みアプリでの配下画面の追加と再構築

`globals.css`（または `tokens.css`）に `:root` の `--ui-*` / `--brand-*` カスタムプロパティが入っており、共通管理シェル（`.adminRoot`、サイドバー、ヘッダー、`<html>` のフォント変数）が稼働しているリポジトリでは、`subpage` モードで配下画面を追加・再構築する。

1. 最初に既存のトークン定義ファイルと共通シェルの CSS Module を読み、`--ui-*` と `--brand-*` の変数をそのまま引き継ぐ。別系統のトークン選び直しや二重の `:root` パレット定義、`bg-[#...]` のような直書き色クラスは持ち込まない。
2. UI の引き算設計とフレームワーク配線は工程を分ける。複数の領域を持つ詳細・分析画面や `Heavy archetype rebuild` に該当する配下画面では、React や Next.js の状態管理、テーブル配線、API 呼び出しを組む前に、既存の `:root` `--ui-*` トークンを読み込んだ単一ファイル `.dh-work/<slug>-spec.html` を `1440×900` で作成して引き算を済ませ、`dashboard-humanizer-check.mjs --render`（`FAIL 0`）を通す。TypeScript の型やデータ取得フックと同時に JSX を書き始めると実装の都合に注意を奪われて装飾や説明文の削減が甘くなるため、すでに移植済みの単一テーブル兄弟画面を同じブロック構成で複製する軽微な追加を除き、先に `.dh-work/<slug>-spec.html` で画面密度を確定させる。
3. 対象画面の主領域（画面の約 70%）を 12 種の骨格（`01`〜`12`）と必要なブロック（`B01`〜`B21`）に対応付け、構造スタイルは `border-color: var(--ui-border)`（操作部品は `var(--ui-border-strong)`）を明示した `*.module.css` に置く。モーダルやポップオーバーは `@radix-ui/*` へ直接つなぎ、未実装ルートを指す `<Link>` には `prefetch={false}` を付ける。
4. 配下画面の追加時に混入しやすい `.module.css` の `border-left: 3px solid` 強調線や、文字付き `<Link>`・`<Button>` 内の `<ArrowRight />` / `<ArrowUpRight />` アイコンを入れない。集計帯・`<dl>`・`<table>` の直上で下段の数値や比率を 2 個以上繰り返す要約文も置かず、追加読み込みボタンは「さらに表示（残り 64 件）」ではなく「さらに表示」だけにして全件数はページ送りやタブ件数に任せる。

## 6. 配線保持、複数状態検証、独立した敵対的検収ロール

1. 手直し後のルートディレクトリに対して `--follow-imports` 付きで静的チェッカーを再実行し、共有コンポーネントまで含めて `FAIL 0` になるまで修正する。
   ```bash
   node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs --follow-imports <route-dir>
   ```
2. 編集前に保存した配線 JSON と編集後のコードを `wiring-check.mjs compare` で比較し、リンク先や `{ href }` 配列、`form action` や `fetch('/api/...')` の送信先、`input` や `register(...)` の項目名、`data-testid`、見出しと表の列名が欠落していないことを確認する。コンポーネントを複数ディレクトリに分けた場合は、`--after` の後ろに複数パスを並べるか `--after` を繰り返して指定する。KPI カード撤去などに伴って意図的に削った識別子がある場合に限り、`--allow-drop testIds:kpi-summary-card` のように対象を指定して除外する。
   ```bash
   node <skill-dir>/references/scripts/wiring-check.mjs compare \
     --before <scratch>/wiring-before.json \
     --after <route-dir> [shared-components-dir ...]
   ```
3. 開発サーバーまたは HTML 仕様を描画できる環境では、`render-check.mjs` に状態一覧、`--slices-dir`（`1440×900` と `1024×768` の等倍 PNG スライス出力）、`--contact-sheet`（非同期データ取得がある場合は `--settle-ms <ms>` も併用）を渡して実行する。`1440×900` と `1024×768` での横はみ出しゼロ、`3.5:1` 以上のコントラスト、Tab 12 回分の `:focus-visible` リング表示、HTTP `400` 以上の失敗 URL を含むコンソールエラーゼロを確認し、縮小された一覧シートだけで検収を済ませない。
   ```bash
   node <skill-dir>/references/scripts/render-check.mjs <url-or-html> \
     --states default,empty,filtered,loading,error,dialog \
     --slices-dir <scratch>/slices \
     --contact-sheet <scratch>/states-after.png
   ```
4. 第 4 の役割として、読み取り専用でコードを一切触らない独立した敵対的検収サブエージェント（Independent Adversarial Evaluator）を起動する。実装時の差分やフレームワーク上の事情、ここまでの会話履歴は一切渡さず、`--slices-dir` に出力された等倍 PNG スライス（各状態の `1440×900` 画像と `1024×768` の `narrow-1024-01-fold.png`）、アプリの代表画面（基準となる主画面）の等倍スライス画像、判定基準となる `references/dashboard-rules.ja.md`（または `references/dashboard-rules.md`）の 3 点だけを入力として渡す。検収担当は原則差し戻しの姿勢を取り、トークンや共通シェルの不一致、見出し直下の重複説明文、上部 KPI カード列や `2px` 以上のサイド線、二重枠カード、表の 2 行セル、残件数入りボタン文言、末尾の矢印記号、`1440×900` や `1024×768` での部品切れが 1 箇所でも見つかったら `VERDICT: REJECT` を返す。指摘箇所をすべて直して `--slices-dir` の画像を撮り直し、`VERDICT: PASS` が返るまで検収を繰り返す。
