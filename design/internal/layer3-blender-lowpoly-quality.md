# L3-AST-2027-01-02 — 第3層低負荷GLB設計
## 設計主体と適用範囲
ChatGPTが候補モデルの形状、材質、LOD、受入基準を定義する。対象は新DEV `dev-walk3d` のみ。旧DEV/DEV2/OW、マネキン、main、本番公開を変更しない。
## マスタとモデル
候補IDは `ERD_{BROADLEAF|CONIFER|PALM|CACTUS|ROCK|SHRUB|GRASS|FLOWER}_LOD{0|1}_CANDIDATE`。計8種×2段階=16 GLB。Blenderヘッドレスで同一スクリプトから再現生成し、GLB内に64×64のアルベド画像をパックする。モデルは低ポリゴン形状とテクスチャの併用で作る。画像はGLBに埋め込み、個別オブジェクト専用ランタイムを追加しない。
## 品質・LOD
LOD0は近距離、LOD1は中遠距離の候補。三角形数・GLB容量・マテリアル数・GLB 2.0構造・テクスチャ埋込をCIで実測し、予算を超えるモデルは採用しない。推奨初期上限はLOD0 400三角形、LOD1 200三角形、1 GLB 256KiB。実測のない値を完了扱いしない。
## 未完了の重要要件
現在のテクスチャはアルベドのみ。法線・ラフネス・AOなどの実PBR画像、UV調整、複数形状の高品質造形、実ランタイムLOD切替、保存済み2Dの800区画との照合、Pixel 8a実測、目視承認は未完了。自動生成結果は `test-only`、`formalPlacementAllowed=false` とする。
## 手順と受入
1. GitHub ActionsでBlenderから16 GLBを生成。
2. GLBヘッダとJSONチャンクを解析し、モデル名・三角形・画像数・ファイル容量をmanifestに記録。
3. Artifactを保存し、GLBバイト列のGit blob SHAと容量を照合してから候補マスタに登録。
4. 2D正本・共通ランタイムに正式接続する前にPBR/LOD/端末品質を確認。
5. 第3層全項目の受入完了までデプロイしない。
