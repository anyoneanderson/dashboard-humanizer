# dashboard-humanizer

[English](README.md) | 日本語 | [ライブカタログ（GitHub Pages）](https://anyoneanderson.github.io/dashboard-humanizer/)

仕様書やプロンプトから日本語の業務管理画面やダッシュボードを単体 HTML モックとして組み立て、生成 AI 特有の装飾と説明過多を静的検査で落としてから提示するエージェントスキルであり、Claude Code、Codex CLI、Google Antigravity（`agy`）、Cursor など `SKILL.md` 形式を読むエージェントであれば追加設定なしでそのまま動きます。

コーディングエージェントに管理画面を任せると、暖色のクリーム背景、挨拶混じりの見出しと毎回その直下に付く説明文、左端に太い色線の入った 4 枚の KPI カード、箱の中に箱を入れる多重カード、1 セルに 2 行を詰め込んだ表、バックエンドの変数名や API パスの露出が繰り返し現れがちです。公開されている既存の UI デザインスキルの多くはランディングページやブランドサイトを主対象にしており、「見出しの下に 1〜2 文の補足を書く」「記憶に残る演出を 1 か所入れる」といった足し算の指示を持っているため、業務管理画面に当てると情報密度と視認性がかえって崩れてしまいます。

`dashboard-humanizer` はこうした足し算ではなく、実務画面に不要な説明文と箱を引き算で削る方針をとっており、公開デザインシステムと実サイトから採寸した 11 系統の CSS 変数辞書に画面骨格 12 種と差し込み部品 21 種を組み合わせたうえで、Node.js 標準モジュールだけで動く `dashboard-humanizer-check.mjs` が違反 0 件を返すまで手直ししてから出力します。

![生成 AI の典型的な管理画面と dashboard-humanizer の比較](docs/images/hero-before-after.png)

## 導入方法

`skills` CLI を使っている環境であれば、次の 1 コマンドでグローバルに導入できます。

```bash
npx skills add anyoneanderson/dashboard-humanizer -g -y
```

Claude Code のプラグインとして使う場合は、マーケットプレイスを指定すれば単体で導入が完了します。

```bash
claude plugin install dashboard-humanizer --marketplace anyoneanderson/dashboard-humanizer
```

Codex CLI で使う場合は、同梱のスキルインストーラにこのリポジトリのパスを渡すだけで登録されます。

```text
$skill-installer install https://github.com/anyoneanderson/dashboard-humanizer/tree/main/skills/dashboard-humanizer
```

## 採寸済みの 11 トークン系統

すべての骨格と部品は、55 個の共通 CSS カスタムプロパティ（`--ui-*` と `--brand-*`）だけを参照して組まれているので、トークン区間の外に色コードが直書きされていません。案件固有のブランド色が指定された場合も、アクセント色、見出しやサイドバーの色、角丸、行高のノブだけを上書きするため、プレゼン資料や印刷物由来のクリーム色（`#F5F3EE` など）が渡されても作業面はクールオフホワイトやダーク面に保たれます。

![同一の売上レポート骨格に 4 系統のトークンを当てた比較](docs/images/tokens-showcase.png)

| トークンファイル | 想定する画面領域 | 採寸元と特徴 |
| --- | --- | --- |
| `jp-b2b-standard.css` | 国内の業務管理、バックオフィス全般 | SmartHR UI 採寸。白ナビ、`#0077C7`、角丸 6px、行高 42px |
| `dev-dense-tool.css` | 開発者・運用者コンソール、ログ監視 | GitHub Primer 採寸。`#151B23` 濃色ナビ、`#0969DA`、角丸 4px、行高 34px |
| `linear-light.css` | 課題管理、モダン SaaS の設定・一覧 | Linear ライト系採寸。極薄灰 `#F4F5F8` ナビ、1px 細線、`#525EC4`、行高 36px |
| `linear-dark.css` | 常時監視画面、開発ツールのフルダーク | Linear ダーク系採寸。`#0F1012` 背景に 1px 細線、発光なしの `#828FFF` |
| `stripe-fintech.css` | 決済、請求、サブスクリプション収益管理 | Stripe 系採寸。`#F7F9FC` スレート面、控えめな多層影、`#533AFD`、行高 38px |
| `cal-monochrome.css` | 予約、ワークフロー、ミニマル業務 SaaS | Cal.com 系採寸。主ボタン `#111827`、有彩色を状態バッジだけに限定 |
| `ibm-carbon.css` | 基幹業務、エンタープライズ管理画面 | IBM Carbon Gray 10 採寸。角丸 `0px`、`#161616` シェル、`#0F62FE` |
| `supabase-emerald.css` | データ基盤、AI 基盤、クラウド管理 | Supabase 系採寸。濃色スレート `#11171D` ナビ、エメラルド `#047857` |
| `terracotta-warm.css` | 店舗運営、人事・採用、ホスピタリティ | 作業面は白とクールグレーを維持し、操作色のみテラコッタ `#C2410C` |
| `analytics-financial.css` | EC 運営、在庫・受注、数値監査レポート | Shopify Polaris 採寸。`#EBEBEB` ナビ、`#005BD3`、角丸 8px、行高 40px |
| `field-high-contrast.css` | 倉庫・店舗タブレット、医療・窓口端末 | デジタル庁 DADS 採寸。本文 16px、行高 48px、高コントラスト `#0017C1` |

## 2 階層の 33 パターン（画面骨格 12 種と部品 21 種）

フル画面の見本を 30 枚以上並べるとエージェントの選択精度が落ちるため、画面の 7 割を占める主領域を決める第 1 階層（画面骨格 12 種）と、空状態や確認ダイアログなどを必要な分だけ差し込む第 2 階層（部分ブロック 21 種）に分けており、実物の HTML と 11 トークンの切り替えは [GitHub Pages のライブカタログ](https://anyoneanderson.github.io/dashboard-humanizer/) でそのまま操作できます。

![4 種の画面骨格：一覧表、段階取り込み、かんばん、AI データ照会チャット](docs/images/archetypes-showcase.png)

### 第 1 階層：画面骨格（`references/archetypes/`）

| 番号 | ファイル | 主領域の設計 |
| --- | --- | --- |
| `01` | `01-table-list.html` | 件数タブ、検索・絞り込みバー、1 行 1 レコードを守った高密度テーブル |
| `02` | `02-master-detail.html` | 左の一覧と、細い罫線で区切った右の詳細インスペクタ（多重カードなし） |
| `03` | `03-stream-progress.html` | ジョブ進捗と黒地等幅のストリームログ（開発・運用ツール専用） |
| `04` | `04-single-form-drawer.html` | 下部固定の保存バーを持つ 1 列設定フォームと `?` ツールチップ、右ドロワー |
| `05` | `05-minimal-auth.html` | 幅 380px の B2B ログイン（36px ロゴ＋22px サービス名、公式 SSO ロゴ、規約フッターなし） |
| `06` | `06-entity-detail.html` | パンくず、操作ヘッダ、タブ、`<dl>` 定義グリッド、右端金額列の関連子テーブル |
| `07` | `07-analytics-report.html` | 期間切替、1px 縦罫線の 2 段数値ヘッダ、推移グラフ、内訳テーブル |
| `08` | `08-batch-import-wizard.html` | 非エンジニア業務向けの明るい 3 段階 CSV 取り込み（行単位の採否ボタンとページ送り） |
| `09` | `09-kanban-board.html` | 1px の縦罫線で区切った 4 ステータス列と詳細ドロワー（列ごとの外箱なし） |
| `10` | `10-permission-matrix.html` | 1 行ラベルと `?` ツールチップで整理した機能×ロール権限表と未保存バー |
| `11` | `11-calendar-schedule.html` | 日付移動と担当者・設備別の時間帯スケジュール表 |
| `12` | `12-ai-assistant-chat.html` | 業務データ照会チャット（対話履歴、参照元バッジと 1px 明細表つきの回答、ファイル添付対応の入力欄） |

### 第 2 階層：差し込み部品（`references/blocks/`）

| カタログファイル | 収録ブロック |
| --- | --- |
| `states-and-feedback.html` | `B01` 初回 0 件の空状態、`B02` 絞り込み一致 0 件（条件の再掲なし）、`B03` 1px 枠の注意バナー、`B04` 破壊的操作の確認 `<dialog>`、`B05` 表スケルトン 5 行、`B06` 部分取得失敗と再試行、`B07` 枠線付き「元に戻す」トースト |
| `data-and-actions.html` | `B08` 複数選択の一括操作バー、`B09` 複合絞り込みポップオーバー、`B10` 画面上部の 1px 縦罫線サマリー帯（主役指標用）、`B11` 縦線の監査タイムライン、`B12` コード・Markdown 表示枠、`B13` キーボード検索モーダル、`B21` 右端金額列＋直前右寄せラベルの `<tfoot>` 合計行（個別表の小計・合計用） |
| `forms-and-settings.html` | `B14` ファイル投入枠、`B15` API キー・Webhook 管理テーブル（7 列）、`B16` 1 行ステップ進行ヘッダ、`B17` メンバー招待・ロール割当行、`B18` 上罫線分離の危険操作セクション、`B19` 右下固定の折りたたみモック操作パネル（`#demo-controls`）、`B20` ファイル添付対応の右ドック型 AI 照会パネル |

## 4役分離と敵対的検収ゲート（`D01`–`D16`）、実ブラウザ多状態検査（`FAIL 0`）

`SKILL.md` は 4 つの実行モード（HTML 仕様確定から React / Next.js / Astro / Vue 本番移植まで通す `full`、既存 `--ui-*` トークン下で配下画面を組む `subpage`、稼働中 URL や `.tsx`・`.module.css` のスロップを配線維持のまま手直しする `polish`、読み取り専用の `audit`）を備えています。TypeScript の配線作業やバックエンド担当レビュワーの兼任によって設定キー露出やバッジ過密が見逃されるのを防ぐため、制作工程を第1役（トークン・70% 主骨格・配線基準を固めるディレクター）、第2役（`.dh-work/VOCAB-<slug>.md` で列挙値・UUID の業務語翻訳と `disabled` ボタンの画面内理由を確定する語彙引き算担当）、第3役（`.tsx` 配線前に単一 HTML `.dh-work/<slug>-spec.html` を `1440×900`・`1024×768` で引き算するデザイナー）、第4役（バックエンド非関与のクリーンなセッションから等倍 `--slices-dir` 画像を 16 項目減点基準 `D01`–`D16` で採点する独立した敵対的検収官、`references/adversarial-evaluator.ja.md`）の 4 役に分離し、移植前の `Gate 1` と移植後多状態の `Gate 2` の両方を通過させてから提示します。

```bash
# 単体 HTML 仕様、または React / Next.js / Astro / CSS Modules ルートの静的検査
node skills/dashboard-humanizer/references/scripts/dashboard-humanizer-check.mjs path/to/mock.html
node skills/dashboard-humanizer/references/scripts/dashboard-humanizer-check.mjs --follow-imports app/(admin)/invoices/page.tsx

# 実ブラウザ多状態検査（Gate 1 / Gate 2 用の等倍 --slices-dir 画像出力と一覧シート）およびリンク・フォーム配線照合
node skills/dashboard-humanizer/references/scripts/render-check.mjs http://127.0.0.1:3000/admin/invoices \
  --states default,empty,filtered,loading,error,dialog \
  --slices-dir .dh-work/after-slices --contact-sheet ./sheet.png
node skills/dashboard-humanizer/references/scripts/wiring-check.mjs compare --before ./before.json --after app/(admin)/invoices

# 依頼者自身が KPI カード等を明示指定した場合のみ、規則 ID を指定して除外（WAIV）
node skills/dashboard-humanizer/references/scripts/dashboard-humanizer-check.mjs --allow kpi-card-grid path/to/mock.html
```

| 分類 | 機械検出する主な違反規則 |
| --- | --- |
| 配色と装飾の抑制 | `cream-background`（暖色クリーム背景）、`side-stripe-border`（カードや選択行の左右 2px 以上の色線）、`gradient-text`（グラデーション文字）、`decorative-gradient`（グラフ外の多色グラデーション）、`glow-shadow`（有彩色の発光影）、`hand-drawn-svg-icon`（`data-brand-logo` と `data-chart` 以外の手描き SVG） |
| 構造と情報密度 | `kpi-card-grid`（冒頭の KPI カード並びや 5 セル超の多段集計帯）、`badge-flood`（1 行・1 セル・1 見出しへの 4 個以上のバッジ詰め込み、`C 1` 等の 1 文字略称、通常完了への緑塗りピル）、`nested-boxed-cards`（枠線ボックスの多重入れ子）、`two-line-table-cell`（表セル内の `.cell-sub` 2 行積みや総数＋内訳ピルの同居）、`misaligned-table-action`（`操作`・`詳細` 列見出しへの `.num` 右寄せ）、`overloaded-meta-bar`（横一列への 5 項目以上のメタ情報詰め込み）、`inline-metric-dump`（1 文への 3 指標詰め込みや見出し横・ツールバー端の件数注記） |
| 文字・ボタン・文言 | `tiny-jp-text`（12px 未満の文字やサイドバー件数ピル）、`heavy-jp-heading`（太さ 700 以上の多用）、`invisible-ghost-button`（文字ラベルを持つ枠なし透明ボタン）、`hidden-disabled-reason`（無効理由を `title="..."` だけに隠した `disabled` ボタン）、`verbose-action-button`（全角 18 字幅超や括弧付き残件数入りのボタン）、`arrow-suffix`（文字付きボタン・リンクの矢印記号や矢印アイコン）、`emoji-in-ui`（製品画面内の絵文字） |
| 説明過多と内部語露出 | `redundant-heading-caption`（見出しの言い換え説明文）、`heading-caption-habit`（複数の見出し直下に説明段落をぶら下げる癖）、`ui-tutorial-copy`（クリック操作説明や AI 診断の散文要約壁）、`leaked-backend-jargon`（`#demo-controls` 外の環境変数・設定キー・括弧付き列挙値・エンジン版数・36 文字 UUID・デモ切替露出） |

## リポジトリ自身のテスト

トークン、骨格、部品、チェッカーを編集したときは、次のスクリプトで全 12 骨格×11 トークン系統、`.tsx`・`.module.css` 検査、実ブラウザ検査、配線照合、日英ドキュメント整合を一括検証できます。

```bash
bash skills/dashboard-humanizer/references/scripts/tests/run_tests.sh
```

## 関連スキル（`humanizer` シリーズ）とライセンス

- [landing-humanizer](https://github.com/anyoneanderson/landing-humanizer)（[ライブカタログ](https://anyoneanderson.github.io/landing-humanizer/)）: 日本語のランディングページ・コーポレートサイト・採用ページ向け 101 パーツ＋10 トークン系統
- [video-humanizer](https://github.com/anyoneanderson/video-humanizer)（[ライブカタログ](https://anyoneanderson.github.io/video-humanizer/)）: ヒーロー映像 10 種＋下層「静中動」4 種の Web 映像カタログ、0 クレジット動く絵コンテ合意ゲート、Kling / Veo 連携
- `copywriting-humanizer`・`ja-humanizer`（[anyoneanderson/agent-skills](https://github.com/anyoneanderson/agent-skills)）: LP・Web サイトの章別コピー執筆・添削と、日本語の技術文書・PR/Issue 本文の AI 臭除去

ライセンスはいずれも [MIT License](LICENSE) です。
