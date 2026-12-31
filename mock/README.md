# 外部設計確認モック
外部設計JSONが正本。SVG・Markdown・動的モックは確認用派生成果物。承認後、再利用可能なUIのみ内部設計で採用判断する。
実ゲームのAPI、データ、保存処理、公開環境に接続しない。架空データのみ使用。変更はメモリ内、再読み込みで初期化。
|外部設計ID|モック|状態|
|---|---|---|
|EX-01-WORLD-LIST|index.html / engine/worlds.js|作成済・未検証|
|EX-01-WORLD-DETAIL|engine/worlds.js|部分作成・未検証|
|EX-01-WORLD-EDIT|engine/worlds.js|疑似操作のみ・設計未承認|
確認手順：HTTP静的配信でindex.htmlを開く。検索一致・不一致、詳細往復、新規・編集・空欄・取消・初期化を確認。スマホ幅でも確認する。
公開は専用成果物に限定し、実ゲーム公開とは独立させる。公開先は未確定。

## 公開前確認
公開対象は mock/ の静的ファイルのみ。実ゲーム資産・設定・認証情報を含めない。

## ステージ3Dテスト（外部設計レビュー用・未承認）
- URL: https://yamadayoshitaka.github.io/silver-reign-dev/stage-3d.html
- データ: mock/data/stage-3d.json（架空の世界・大陸・ステージIDと10個の仮オブジェクト）
- 表示: mock/stage-3d.html + mock/engine/stage-3d.js。Three.js 0.160.1をCDNから読み込み、WebGLで手続き地形・街道・樹木・岩・家・塔を描画。
- 操作: ドラッグ回転、ホイール/ピンチ拡大縮小、視点リセット。
- 実ゲーム・マスタ・2D保存・3D生成・公開ラインとは非接続。実GLB・PBR・衝突・音源の品質を証明しない。ネットワーク/WebGL必須。
- 公開後の実機操作・描画レビュー・承認は未検証。
