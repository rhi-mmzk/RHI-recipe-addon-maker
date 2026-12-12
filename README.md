# レシピアドオンメーカー

Minecraft 統合版（Bedrock Edition）の**レシピアドオン（ビヘイビアパック）をブラウザだけで作れる**Web アプリです。
インストール不要・サーバー不要の静的サイトなので、GitHub Pages にそのまま置けます。

## できること

- **7 種類のレシピ**：定形クラフト / 不定形クラフト / 石切台 / かまど・溶鉱炉・燻製器・焚き火 / 鍛冶台（アップグレード） / 醸造（ミックス・容器）
- **作業台そっくりの画面**でスロットをクリック → アイテムを選ぶだけ。ドラッグ＆ドロップ、右クリックで削除、「連続配置」モードあり
- **バニラのアイテム約 1,650 件**を日本語名・英語名・ID で検索（統合版 1.26.60 時点）
- **他のアドオンのカスタムアイテムに対応**
  - `.mcaddon` / `.mcpack` / `.zip` / フォルダを読み込むと、カスタムアイテム・ブロック・スポーンエッグを一覧に追加
  - リソースパックも入っていれば**アイコンと日本語名**も取り込みます
  - `minecraft:crafting_table` コンポーネントを持つ**カスタム作業台のタグ**を自動検出
  - 読み込んだアドオンを `manifest.json` の**依存関係**に自動で追加
  - そのアドオンに入っている既存レシピを取り込んで編集することも可能
  - ID を手入力して追加することもできます
- **アイテムタグ**（`minecraft:planks` など）を材料に使用
- 解放条件（unlock）を自動生成（材料を手に入れたら解放 / 最初から解放 / 指定アイテム）
- データ値、完成品の個数、追加の完成品、priority、左右反転（assume_symmetry）、配置位置の固定
- 入力チェック（スタック上限超え、ID の形式、存在しない ID、レシピ名の重複など）
- 生成される JSON をその場でプレビュー・コピー
- **`.mcpack` で書き出し**（ダブルクリックでマイクラに読み込み可）／フォルダ形式の `.zip` でも書き出し可
- 作業内容はブラウザに自動保存。プロジェクトを `.json` で保存・読み込みもできます

アドオンのファイルはブラウザ内だけで処理され、どこにも送信されません。

## Education Edition など古い版で動かないとき

パック設定の「互換プリセット」で **互換モード** を選んでから書き出し直してください（最低エンジンバージョン 1.14.0 / レシピ format_version 1.12 / unlock なし）。
新しい形式（format_version 1.20.80 など）に対応していない版では、レシピが無視されることがあります。

## 使い方

1. 「パック設定」でパック名と名前空間（例：`myrecipes`）を決める
2. カスタムアイテムを使うときは「アドオン読込」で元のアドオンを読み込む
3. 左の「＋ 追加」でレシピの種類を選び、スロットにアイテムを置く
4. 「.mcpack を書き出す」でダウンロード → ダブルクリックでインポート
5. ワールドの設定でビヘイビアパックを有効化（カスタムアイテムを使う場合は元のアドオンも一緒に）

## GitHub Pages で公開する

1. GitHub で新しいリポジトリを作る（例：`recipe-addon-maker`）
2. このフォルダの中身をすべてプッシュする
   ```sh
   git remote add origin https://github.com/<ユーザー名>/recipe-addon-maker.git
   git push -u origin main
   ```
3. リポジトリの **Settings → Pages** で、Source を「Deploy from a branch」、Branch を `main` / `/ (root)` にして保存
4. 数分後に `https://<ユーザー名>.github.io/recipe-addon-maker/` で使えるようになります

ローカルで試すときは `index.html` をブラウザで直接開くだけでも動きます。

## ファイル構成

```
index.html               画面
css/style.css            スタイル
js/app.js                UI とイベント処理
js/generator.js          レシピ JSON・manifest の生成、検証、書き出し
js/importer.js           他アドオンの解析（アイテム・ブロック・テクスチャ・言語ファイル）
js/data/vanilla-items.js バニラのアイテム一覧（ID, 英語名, 日本語名, 最大スタック数）
js/data/vanilla-tags.js  アイテムタグ・ポーション種・作業場所タグ
lib/jszip.min.js         ZIP 処理（JSZip 3.10.1）
```

## バニラアイテム一覧の更新

`js/data/vanilla-items.js` は [PrismarineJS/minecraft-data](https://github.com/PrismarineJS/minecraft-data) の統合版アイテム一覧と、
[Mojang/bedrock-samples](https://github.com/Mojang/bedrock-samples) の言語ファイルから生成しています。
新しいバージョンのアイテムが一覧に無い場合も、ID を直接入力すれば使えます。

## 参考資料

- [Bedrock Wiki - Recipes](https://wiki.bedrock.dev/loot/recipes)
- [Microsoft Learn - Recipe reference](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/recipereference/)

## ライセンス

MIT License（`LICENSE` を参照）。同梱の JSZip は MIT / GPLv3 のデュアルライセンスです。
Minecraft は Mojang Studios の商標です。このツールは Mojang・Microsoft とは関係ありません。
