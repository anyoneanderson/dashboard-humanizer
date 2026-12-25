# 既存管理画面の検査と手直し規約

`dashboard-humanizer` は新規モックの作成だけでなく、稼働中の React、Next.js、Astro、Vue、Tailwind CSS 製管理画面や公開 URL の検査、現地手直し、トークン確定済みアプリへの配下画面の追加にも使える。既存の管理画面から AI スロップを検出したいとき、既存の画面遷移やフォーム配線を保ったまま手直ししたいとき、既存の `--ui-*` トークンと共通シェルを引き継いで配下画面を追加・再構築したいとき、あるいは単一 HTML 仕様から組み直すべきかを判断するときはこの手順に従う。

## 1. 検査のみ、現地手直し、配下画面追加、新規構築の選び分け

コードに触れる前に、依頼内容とリポジトリの状態から次の 4 モードのどれで進めるかを決める。

| モード | 選ぶ条件 | 変更する範囲 | 必須の検証 |
| --- | --- | --- | --- |
| `audit` | 既存の `.tsx` / `.astro` / `.vue` ルートや稼働 URL のスロップ診断・採点だけを求められたとき | リポジトリ内のファイルは書き換えず、取得したスナップショットは作業用ディレクトリに保存する | `dashboard-humanizer-check.mjs`（URL がある場合は `snapshot-url.mjs` と `render-check.mjs --contact-sheet` も実行） |
| `polish` | 既存画面の 70% 主領域が業務目的に合っており、現地でスロップを除去したいとき | 第2役 `.dh-work/VOCAB-<slug>.md` を確定し（複数領域の組み替えを伴う場合は第3役 `.dh-work/<slug>-spec.html` と `Gate 1` を先に通す）、リンク・フォーム項目名・イベント配線を保ったまま部品と `.module.css` / `.css` を編集する | `wiring-check.mjs`（編集前の `extract` と編集後の `compare`）、`dashboard-humanizer-check.mjs --follow-imports`（`FAIL 0`）、`render-check.mjs --slices-dir .dh-work/after-slices`、および第4役 `Gate 2`（`references/adversarial-evaluator.ja.md`） |
| `subpage` | すでに `:root` の `--ui-*` / `--brand-*` トークンと共通管理シェルが確定しているアプリ内で、配下ルートを新規追加または再構築するとき | 4役分離パイプライン（第1役ディレクター、第2役 `.dh-work/VOCAB-<slug>.md`、第3役 `.dh-work/<slug>-spec.html`、第4役 `Gate 1`）を通過させてから、共通シェル内の部品と `*.module.css` へ配線し `Gate 2` を通す | `dashboard-humanizer-check.mjs`（`.dh-work/<slug>-spec.html` の `--render` と移植後の `--follow-imports` `FAIL 0`）、既存置換や共有ナビ変更時の `wiring-check.mjs`、`render-check.mjs --slices-dir`、および第4役 `Gate 1`・`Gate 2`（`VERDICT: PASS`） |
| `full` | `--ui-*` トークン未導入の新規画面を作るとき、または共通シェルと情報階層を含めて全面的に組み直すとき | 先に第2役 `.dh-work/VOCAB-<slug>.md` と第3役 `mocks/<screen>.html`（`FAIL 0` と第4役 `Gate 1`）を確定させ、承認後に `framework-porting.ja.md` の手順で移植して `Gate 2` を通す | HTML 仕様に対する `dashboard-humanizer-check.mjs --render --contact-sheet` と第4役 `Gate 1`、および移植後コードへの `dashboard-humanizer-check.mjs --follow-imports`・`wiring-check.mjs`・第4役 `Gate 2` |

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
| `Light–Medium polish` | 主領域が 12 種の画面骨格（`01`〜`12`）のどれかと合致しており、指摘箇所が表上部の KPI カード列、バッジ過密（`badge-flood`）、`title` 属性隠しの無効理由（`hidden-disabled-reason`）、操作列見出しの右寄せずれ（`misaligned-table-action`）、左アクセント線、二重カード、太すぎる日本語見出し、12px 未満の文字、グラデーション、色付き発光、絵文字、末尾の右矢印文字（`->`）、枠線なし文字ボタン、直書き 16 進カラー、過剰なアニメーション、コントラスト不足に限られる状態 | 既存の配線を保ったまま、`.dh-work/VOCAB-<slug>.md` と第4役 `Gate 2` を伴う第 4 節の手順で現地手直し（`polish`）を進める |
| `Heavy archetype rebuild` | 画面の 70% を占める主領域が存在せず、多列テーブルにすべきデータが小カードのグリッドや 12 セル集計帯やバッジ過密の 2 行リストに散らばっている場合、あるいは裏側の設定値・列挙値・UUID が画面構造全体に露出している状態 | アプリ側に `--ui-*` トークンと共通シェルが確定済みなら 4 役分離の `subpage`（`.dh-work/VOCAB-<slug>.md` と `.dh-work/<slug>-spec.html` の `Gate 1` 必須）で組み直し、未導入なら `full` モードへ昇格させる |

## 4. トークン固定と現地手直しの手順

判定が `Light–Medium polish` になった場合は、次の順序でコンポーネントを手直しする。

1. 編集を始める前に第2役（業務語彙・文言引き算監査）として `.dh-work/VOCAB-<slug>.md` を作成し、画面に露出した設定キー（`consumer: sandbox`）、括弧付き小文字列挙値（`アプリ全体（app）`）、内部エンジン版数、36文字 UUID、見出し直下の言い換え副題、AI の長文散文要約、`title="..."` だけに理由を隠した `disabled` ボタンを洗い出して日本語業務語と画面内の短い無効理由へ置き換える。複数領域の配置を組み替える手直しでは、`.tsx` を触る前に第3役の `.dh-work/<slug>-spec.html` と第4役 `Gate 1`（`references/adversarial-evaluator.ja.md`）を通す。
2. `references/tokens/*.css` の 11 系統から 1 つを選んでトークンを固定する（既存プロダクトの色を引き継ぐ場合は `extract-url-tokens.mjs` で採取し、`--brand-*`、`--radius-base`、`--density-row-h` の 3 ノブだけを上書きする）。既存アプリへ段階導入するときは `framework-porting.ja.md` 第 3 節に従い、`globals.css` には `:root` のカスタムプロパティと `@theme inline` の対応付けだけを置き、要素セレクタは `.adminRoot` や CSS Modules に閉じ込め、shadcn の `* { @apply border-border; }` に上書きされないよう `border-color: var(--ui-border)` を明示する。
3. 画面上部の 3〜4 枚並んだ KPI カード（`kpi-card-grid`）は件数付きタブまたは 1 段・数値 5 セル以下の `B10` 集計帯へ畳み（`2×6=12` セルの多段積みやエンジン名文字列の混入は不可）、枠線カードの中に枠線カードを入れた構造（`nested-boxed-cards`）は内側の枠線を外して `1px` の `border-t` と余白で区切る。あわせて 1 行・1 セル・1 見出しあたりのバッジ数を 3 個以下に絞り（`badge-flood`）、`C 1` のような 1 文字略称は `重大 1` 等の日本語または独立列に開き、通常の完了・網羅状態に付けた緑塗りピルや状態ドットを外す。
4. `disabled` 操作ボタンの理由を `title="..."` 属性だけに隠す実装（`hidden-disabled-reason`）を改め、主操作ボタンの横に短い理由文を添える。表では `操作`・`詳細` 列見出しに付けた `.num` 右寄せを外し（`misaligned-table-action`）、無装飾の総数と色付き内訳ピルを 1 セルに混ぜた表現（`56 件 [未確認 46]`）は別々の `tabular-nums` 列（件数セルは `white-space: nowrap`）へ分ける。
5. `.module.css` や `.css` の `2px` 以上の `border-left` / `border-inline-start` と Tailwind の `border-l-2` / `4` などのサイド線（`side-stripe-border`、マスター一覧の選択行に引いた太い左線を含む）、`bg-clip-text` のグラデーション文字、グラフ以外のグラデーション背景、色付き発光シャドウ（`shadow-indigo-500/...`）、絵文字、`hover:scale-*` やスケルトン以外の `animate-pulse`（`excessive-motion`）を除去する。文字付きリンクやボタン内の右矢印文字（`->` や `U+2192`）と `<ArrowRight />` / `<ArrowUpRight />` / `<MoveRight />` アイコン（`arrow-suffix`）、集計帯や `<dl>` や `<table>` の直上で同じ数値・比率を 2 個以上繰り返す要約段落（`inline-metric-dump`）、「さらに表示（残り 64 件）」のような残件数入りボタン文言（`verbose-action-button`）も削る。
6. 日本語見出し（`h1`〜`h3`）の `font-bold`（`700` 以上）は `font-semibold`（`600`）へ下げ、`text-[10px]` や `text-[11px]` の日本語ラベルおよびサイドバー件数ピルは `12px`（`--ui-text-xs`）以上へ引き上げる。`bg-[#...]` のような直書き色や `mt-[13px]` のような奇数ピクセル指定（`hardcoded-hex-outside-tokens`）はトークン変数へ置き換え、文字を持つ `variant="ghost"` ボタンには `1px` の枠線を付ける（8 文字短縮 ID 横のコピーアイコンなど `aria-label` 付きアイコン単独ボタンだけを枠なしにする）。

## 5. トークン確定済みアプリでの配下画面の追加と再構築

`globals.css`（または `tokens.css`）に `:root` の `--ui-*` / `--brand-*` カスタムプロパティが入っており、共通管理シェル（`.adminRoot`、サイドバー、ヘッダー、`<html>` のフォント変数）が稼働しているリポジトリでは、`references/adversarial-evaluator.ja.md` の 4 役分離パイプラインに沿って `subpage` モードを進める。

1. 第1役（管理 UI・業務ドメインディレクター）は既存のトークン定義と共通シェルの CSS Module を読み、`--ui-*` と `--brand-*` の変数をそのまま引き継ぐ（別系統のトークン選び直しや二重の `:root` パレット定義、`bg-[#...]` の直書きは行わない）。あわせてサイドバーの衛生状態（項目間隔 `gap: 4〜6px; min-height: 36px`、`12px` 以上の件数ピル、件数 `0` 時に `/` へ戻る死んだリンクの排除、内部版数バナーの撤去）を確かめ、既存置換や共有ナビ編集時は `wiring-check.mjs extract` を記録する。
2. 第2役（業務語彙・文言引き算監査）は HTML を書く前に `.dh-work/VOCAB-<slug>.md` を確定させ、裏側の設定キー・列挙値・エンジン版数・36文字 UUID（先頭 8 文字表示＋アイコンコピーボタンへ変換）を日本語の業務語へ翻訳し、言い換え副題と見出し横の件数注記を削り、`disabled` ボタンの画面内理由と AI 要約の 1 行事実結論（全角 60 文字以内または構造化項目）を定義する。
3. 第3役（管理画面引き算デザイナー）は React や Next.js の状態管理、テーブル配線、API フックを組む前に、既存の `:root` `--ui-*` トークンを読み込んだ単一ファイル `.dh-work/<slug>-spec.html` を `1440×900` と `1024×768` で作成して引き算を済ませ、`dashboard-humanizer-check.mjs --render`（`FAIL 0`）と等倍スライス出力（`--slices-dir .dh-work/spec-slices`）を実行したうえで、**第4役（敵対的検収官）の `Gate 1`**（`references/adversarial-evaluator.ja.md`、`VERDICT: PASS`）を通過させる。すでに検収を通過した単一テーブル兄弟画面を新しいブロック階層や語彙追加なしで複製する軽微なケースに限り、直接 `.tsx` と `*.module.css` で組んでよい。
4. フレームワーク移植担当は `Gate 1` 通過済みの HTML 仕様を 12 種の骨格（`01`〜`12`、主領域約 70%）と必要ブロック（`B01`〜`B21`）のまま `*.module.css`（`border-color: var(--ui-border)`、操作部品は `var(--ui-border-strong)` を明示）と `@radix-ui/*` へ 1 対 1 で移植し、未実装ルートを指す `<Link>` に `prefetch={false}` を付ける。配下画面で再発しやすいバッジ過密（`badge-flood`）、`title` 隠しの無効理由（`hidden-disabled-reason`）、操作列見出しの `.num` 右寄せ（`misaligned-table-action`）、`2×6` 多段 `B10` 集計帯、`border-left: 3px solid` 強調線、文字付きリンク内の `<ArrowUpRight />`、残件数入りボタンを排除し、第 6 節の検証と **第4役 `Gate 2`** を通す。

## 6. 配線保持、複数状態検証、独立した敵対的検収ロール

1. 手直しや移植を終えたルートディレクトリに対して `--follow-imports` 付きで静的チェッカーを再実行し、共有コンポーネントまで含めて `FAIL 0` になるまで修正する。
   ```bash
   node <skill-dir>/references/scripts/dashboard-humanizer-check.mjs --follow-imports <route-dir>
   ```
2. 編集前に保存した配線 JSON と編集後のコードを `wiring-check.mjs compare` で比較し、リンク先や `{ href }` 配列、`form action` や `fetch('/api/...')` の送信先、`input` や `register(...)` の項目名、`data-testid`、見出しと表の列名が欠落していないことを確認する。コンポーネントを複数ディレクトリに分けた場合は、`--after` の後ろに複数パスを並べるか `--after` を繰り返して指定する。KPI カード撤去などに伴って意図的に削った識別子がある場合に限り、`--allow-drop testIds:kpi-summary-card` のように対象を指定して除外する。
   ```bash
   node <skill-dir>/references/scripts/wiring-check.mjs compare \
     --before <scratch>/wiring-before.json \
     --after <route-dir> [shared-components-dir ...]
   ```
3. 開発サーバーまたは HTML 仕様を描画できる環境では、`render-check.mjs` に状態一覧、`--slices-dir .dh-work/after-slices`（`1440×900` と `1024×768` の等倍 PNG スライス出力）、`--contact-sheet`（非同期データ取得がある場合は `--settle-ms <ms>` も併用）を渡して実行する。`1440×900` と `1024×768` での横はみ出しゼロ、`3.5:1` 以上のコントラスト、Tab 12 回分の `:focus-visible` リング表示、HTTP `400` 以上の失敗 URL を含むコンソールエラーゼロを確認し、縮小された一覧シートだけで検収を済ませない。
   ```bash
   node <skill-dir>/references/scripts/render-check.mjs <url-or-html> \
     --states default,empty,filtered,loading,error,dialog \
     --slices-dir .dh-work/after-slices \
     --contact-sheet <scratch>/states-after.png
   ```
4. 第 4 役として、読み取り専用でコードを一切触らない独立した敵対的検収サブエージェント（`references/adversarial-evaluator.ja.md` の `Gate 2`）を新規セッションで起動する。バックエンド API、BFF 契約、認証・権限、スキャナ内部コードを実装またはレビューしたセッションは絶対に流用せず（別 CLI・別ベンダーのクリーンなセッションを優先）、制作時の差分や言い訳を遮断したうえで、`references/adversarial-evaluator.ja.md` 第 2 節が定める 4 種の入力（各状態の `1440×900` および `1024×768` 等倍 `--slices-dir` PNG、代表主画面の等倍参照スライスまたはトークン仕様、`.dh-work/VOCAB-<slug>.md` 語彙・無効理由台帳、`D01`〜`D16` の 16 項目減点基準）だけを渡す。第2役の語彙台帳や必須の `Gate 1` 単一 HTML 仕様が省略されている場合、または `D01`〜`D16` に 1 件でも該当がある場合は `VERDICT: REJECT` が返るため、指摘箇所をすべて直して `--slices-dir` の画像を撮り直し、`VERDICT: PASS` が返るまで検収を繰り返す。
