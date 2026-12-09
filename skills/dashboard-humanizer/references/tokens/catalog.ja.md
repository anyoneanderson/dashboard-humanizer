# トークン辞書の選び方

この文書は、モックを作るエージェントが 11 系統のトークン辞書から 1 つを選び、案件のブランド指定を 3 ノブの上書きに置き換えるための手順書です。
11 ファイルはどれも同じ 55 個の CSS カスタムプロパティ（`--brand-*` と `--ui-*`）を過不足なく定義しています。骨格 HTML の `/* TOKENS:BEGIN … */` から `/* TOKENS:END */` までを、選んだファイルの `:root { … }` で丸ごと置き換えると、その系統の見た目になります。

## 1. 系統の選定表

| 系統 | ファイル | 向く画面 | 採寸元 | 行高 | 角丸 | サイドバー | アクセント | フォント |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 国内標準 B2B | `jp-b2b-standard.css` | 人事、労務、経費、申請と承認、社内向け業務 | SmartHR UI | 42px | 6px | 白 | `#0077C7` | Noto Sans JP、JetBrains Mono |
| 高密度ツール | `dev-dense-tool.css` | 開発者向け、AI 基盤、ジョブ実行、ログ、運用コンソール | GitHub Primer | 34px | 4px | 濃色 `#151B23` | `#0969DA` | Inter、Noto Sans JP、JetBrains Mono |
| Linear ライト | `linear-light.css` | 課題管理、プロダクト・プロジェクト管理、モダンな SaaS の設定画面 | Linear（実測） | 36px | 4px | 淡い灰 `#F4F5F8` | ラベンダー寄りのインディゴ `#525EC4` | Inter、Noto Sans JP |
| Linear ダーク | `linear-dark.css` | 全面ダークモードのコンソール、監視画面、コマンド中心のツール | Linear と Raycast（実測） | 36px | 6px | `#0B0C0E`（地は `#0F1012`、面は `#141518`） | ラベンダー `#828FFF` | Inter、Noto Sans JP |
| 決済 | `stripe-fintech.css` | 決済、請求、サブスクリプション、SaaS の売上 | Stripe（実測） | 38px | 6px | 青みの灰 `#F7F9FC` | 青紫 `#533AFD` | Inter、JetBrains Mono |
| モノクロ SaaS | `cal-monochrome.css` | 色数を抑えた SaaS、日程調整、予約、アカウント設定 | Cal.com と Geist（実測） | 38px | 6px | 無彩色に近い灰 `#F4F4F5` | 炭色 `#111827`（主ボタン） | Plus Jakarta Sans、Noto Sans JP |
| 基幹業務 | `ibm-carbon.css` | 基幹システム、大企業の業務運用、契約、資産管理 | IBM Carbon（Gray 10） | 40px | 0px | 濃色シェル `#161616` | `#0F62FE` | IBM Plex Sans JP、IBM Plex Mono |
| データ・クラウド | `supabase-emerald.css` | データベース、AI パイプライン、クラウド基盤、使用量と上限 | Supabase（実測） | 36px | 6px | 濃いスレート `#11171D` | エメラルド `#047857` | Inter、JetBrains Mono |
| 温かみのある現場業務 | `terracotta-warm.css` | 宿泊、小売、飲食、シフト、人事の運用 | 独自（クールグレーの地にテラコッタのアクセント） | 42px | 8px | 白地の横にクールグレー `#F6F7F9` | テラコッタ `#C2410C` | Plus Jakarta Sans、Noto Sans JP |
| 数値・コマース | `analytics-financial.css` | コマース、在庫、売上レポート、数値の監査 | Shopify Polaris | 40px | 8px | 無彩色の灰 `#EBEBEB` | `#005BD3` | Inter、Noto Sans JP、JetBrains Mono |
| 現場・高コントラスト | `field-high-contrast.css` | 店舗、タブレット操作、医療・介護、窓口、高齢の利用者 | デジタル庁 DADS | 48px | 8px | 薄灰 `#F2F2F2`＋青の選択表示 | `#0017C1` | BIZ UDPゴシック、Noto Sans JP（本文 16px） |

迷ったときは次の順で決めます。

1. 利用者が手袋やタブレットで操作する、または IT に不慣れな人が使うなら `field-high-contrast`。
2. ダークモードを求められた、または壁掛けモニターや暗い運用室で使う画面なら `linear-dark`。
3. 主役がログ、ジョブ、コード、API キーなど開発者向けの情報なら、GitHub に近い見た目の `dev-dense-tool`、データベース・AI・クラウド製品なら `supabase-emerald`。
4. 主役が決済、請求書、サブスクリプションなら `stripe-fintech`。コマース、在庫などの数値の表なら `analytics-financial`。
5. 入力項目が多く、格子を厳密にそろえる大企業の基幹システムなら `ibm-carbon`。
6. モダンな SaaS の課題・タスク・プロダクト管理なら `linear-light`。色をほとんど使わない簡素な製品なら `cal-monochrome`。
7. 宿泊、小売、シフト業務などで温かみを出したいが、クリーム色の地にはしたくないなら `terracotta-warm`。
8. それ以外の国内向け業務画面は `jp-b2b-standard`。

利用者が参考サイトの URL や、11 系統に当てはまらない製品名を挙げた場合は、`SKILL.md` の Step 1 に従います。参考先のアクセント色、明暗（地が明るいか暗いか）、角丸、フォントの性格を調べ、上の表から最も近い系統を選び、3 ノブだけを上書きします。採取した背景色が暖色の場合の扱いは 3 節に従います。

## 2. 系統ごとの差

色違いではなく、質感の差で作り分けています。

- jp-b2b-standard: 白い面を淡いクールグレーの地に置き、影は 1〜2px の短いものにとどめます。SmartHR の文字サイズ S（13.7px）と L（19.2px）をそのまま使っています。
- dev-dense-tool: 地も面も白で、区切りは `#D1D9E0` の罫線で示します。浮く要素（ドロワー、メニュー）だけがはっきり浮きます。サイドバーは Primer のダークテーマの値です。
- linear-light: 淡い灰色のナビゲーションと白い作業面を、影ではなく 1px の細線で区切ります。アクセント色は選択状態と主ボタンにだけ控えめに使います。
- linear-dark: ほぼ黒の地に少しだけ明るい面を置き、コントラストの低い細線で区切ります。発光、グラデーション、ネオンの縁取りは使わず、アクセントは落ち着いたラベンダー寄りのインディゴにとどめます。
- stripe-fintech: 青みのある灰色の地に、輪郭のはっきりした多層の影で白いカードを浮かせます。金額と ID は等幅フォントと `tabular-nums` で表示します。
- cal-monochrome: 黒、白、灰色だけで組みます。主ボタンは炭色で、色が出るのは状態バッジだけです。
- ibm-carbon: すべての角が直角で、上部のシェルとサイドバーが濃色、作業面は Gray 10 です。入力欄は Carbon と同じく下線で示します。
- supabase-emerald: 濃いスレートのサイドバーと明るい作業面に、エメラルドのアクセントを置きます。リソース、使用量、ログの表に向きます。
- terracotta-warm: 白とクールグレーの面に、温かいテラコッタのアクセントと大きめの角丸を合わせます。温かみはアクセント色だけで出し、地をクリーム色にはしません。
- analytics-financial: Polaris の無彩色グレー（R=G=B）を地に、白いカードを `shadow-100` と内側 1px の線で縁取ります。数値列は `font-variant-numeric: tabular-nums` を前提にしています。
- field-high-contrast: 影を弱め、罫線と色の差で区切ります。入力枠は白地に対して 4.5:1 の `#767676`、本文は 16px、行高 48px で指先でも押せる大きさにしています。

各ファイルの先頭コメントに、採寸元と採った値を書いています。

## 3. 案件のブランド指定を 3 ノブへ置き換える規則

要件側でブランド色が指定されたときは、指定された色を次の 6 変数だけに入れます。背景、境界線、文字階層、状態色は系統の値を使い続けます。

| 指定の種類 | 上書きする変数 |
| --- | --- |
| アクセント色（ボタン、リンク、選択状態の色） | `--brand-accent`、`--brand-accent-hover`、`--brand-accent-subtle` |
| 見出しの色 | `--brand-heading` |
| 角の丸さ | `--radius-base` |
| 情報の詰まり具合 | `--density-row-h` |

`--brand-accent-hover` はアクセント色を明度で 8〜10% 暗くした色、`--brand-accent-subtle` はアクセント色を白（`linear-dark` では面の色）に 6〜8% 混ぜた色にします。上書き後、系統の `--ui-surface` に対する `--brand-accent` のコントラスト比を計算し、4.5:1 に届かなければ明度を調整します。

### 「オフホワイト背景」の指定は暖色クリームにしない

要件に「オフホワイト」「生成り」「アイボリー」と書かれていても、`--ui-bg` を `#F5F3EE`、`#FAF8F5`、`#EBE7DF` のような暖色クリーム（赤みが強く青みが弱い高明度色）にしません。`#F7F8FA` のような低彩度のクールオフホワイトに置き換えます。暖色クリームの地は、管理画面では生成 AI が作った画面の典型的な特徴として目につき、`dashboard-humanizer-check.mjs` の `cream-background` で FAIL になります。

例: 「オフホワイト背景、濃紺の見出し、コバルトブルーのアクセント」と指定された場合

```css
:root {
  /* 系統（例: jp-b2b-standard）の値はそのまま。以下の 4 変数だけを上書きする */
  --brand-accent: #0047AB;          /* コバルトブルー */
  --brand-accent-hover: #003A8C;
  --brand-accent-subtle: #EBF1FA;
  --brand-heading: #14213D;         /* 濃紺 */
  /* --ui-bg は #F7F8FA のまま。「オフホワイト」はこの色で満たす */
}
```

### スライド・印刷・LP 用のブランド背景色（`#F5F3EE` 等）が指定された場合

プレゼン資料（`brand.json` 等）や印刷物、コーポレート LP 用の配色指針がそのまま管理画面の要件に貼られていることがあります（例: `背景 #F5F3EE、補助サーフェス #EBE7DF、見出し・サイドバー濃紺 #0A1430、アクセント #2A4CD9`）。
スライドの紙面色である暖色クリーム（`#F5F3EE`、`#EBE7DF`、`#FAF7F0` 等）をそのまま Web 管理画面の `--ui-bg` に転用すると、一気に生成 AI 特有のクリーム色の画面になります。LP のヒーロー部分のグラデーションも管理画面には持ち込みません。

この場合は次のように Web 管理画面用の配色へ翻訳します。
- ブランドの核であるアクセント色（例: `#2A4CD9`）と見出し濃色（例: `#0A1430`）だけを 3 ノブ（およびダークサイドバー系統を選んだ場合は `--ui-sidebar-bg`）に反映する。
- 作業面の `--ui-bg` と `--ui-bg-subtle` は、選んだ系統のクールオフホワイト（`#F7F8FA` 等）または白のまま維持する。温かみのあるブランドなら、クリーム色の地ではなく `terracotta-warm` を選ぶ。
- 翻訳したことを最終報告に 1 行添える（例: 「スライド用の紙面色 `#F5F3EE` は Web 管理画面向けにクールオフホワイト `#F7F8FA` へ置き換え、濃紺 `#0A1430` とアクセント `#2A4CD9` を反映しました」）。利用者がそれを見たうえで「管理画面も `#F5F3EE` にしたい」と再指定したときだけ上書きします。

## 4. Web フォント

どの骨格とブロックも、`<head>` の 1 本の Google Fonts リンクで 11 系統すべてのフォントを読み込みます。骨格を写すときはそのまま残します。

```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=BIZ+UDPGothic:wght@400;700&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+JP:wght@400;500;600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Noto+Sans+JP:wght@400;500;600&family=Plus+Jakarta+Sans:wght@500;600&display=swap" rel="stylesheet" />
```

- 各系統の `--ui-font-sans` と `--ui-font-mono` は、先頭に Web フォント、その後ろに OS のフォント（ヒラギノ角ゴシック、游ゴシック UI、Segoe UI、SF Mono など）を並べています。オフラインや CDN が遮断された環境では、OS のフォントに切り替わり、レイアウトは崩れません。
- 欧文が先頭のフォント指定（`Inter`、`Plus Jakarta Sans`）の後ろには日本語フォントを置いているので、かなと漢字は必ず日本語の書体で表示されます。
- 選んだ系統で使わないファミリーはリンクから削ってかまいません。系統にないフォントは足しません。系統の性格が変わるためです。

## 5. 採寸についての注記

- SmartHR のグレーは色相 31〜52 度のわずかに暖かい灰色です。`jp-b2b-standard` では同じ明度のまま色相をクール側（215 度前後）へ移しました。
- Polaris の主ボタンは黒（`#303030`）で、青（`#005BD3`）は強調とリンクの色です。`analytics-financial` では主ボタンにも青を当てています。主ボタンを黒にしたい案件は `cal-monochrome` を選ぶか、3 ノブを上書きします。
- Linear、Raycast、Stripe、Cal.com、Geist、Supabase の値は、トークンのパッケージではなく、公開されている製品画面とドキュメントから実測しました。各製品の性格に合わせたもので、ブランド資産を厳密に写したものではありません。
- `ibm-carbon` は Carbon の 0px の角丸を保っています。直角は系統の性格の一部なので、利用者から求められない限り `--radius-base` を上書きしません。
