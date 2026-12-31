# ChatGPT / 開発エージェント必読
最初に docs/CHECKPOINT.md、docs/design/DETAIL-DESIGN.md、docs/TASKS.md、docs/RESOURCE-MAP.md を読む。過去チャットよりリポジトリの正本を優先。GPT-6.2 Sol即時を基本とし、無断で高思考へ切り替えない。「つ」「次」は実装継続。独立作業をまとめ、取得・変更・検証・コミットの往復を減らす。実装優先、CIは必要な段階で構築。テストだけで進捗加算しない。毎回終了時にCHECKPOINTへ実際の変更、コミット、検証、未解決、次の具体的操作を記録。未確認は未確認と書く。旧環境からの移植はGLB・効果音・汎用マネキン成果物のみ。旧ソース・設定・世界データ・CIは移植禁止。マネキン制作本体は別枠。ゲーム固有値・資産パス・入力割当のハードコード禁止。共通エンジンと設定を分離。秘密情報をコミットしない。STAGE/PRODはDEV成果物のみ、直接改修禁止。公開前に対象URLと実動作を確認。
初期対象エルドラド。Pixel 8/8a品質優先。UIはデータ操作・表示のみ。3D固有アルゴリズムは許可、ゲーム設定はデータ化。

## 最新優先契約
まず control/checkpoint.json、docs/design/00-file-contract.md、control/design-index.json、control/file-index.json、control/tasks.json を確認。旧75件は廃止。工程数は内部設計確定後。データ種別追加は data/catalog/master-types.json、変更は control/changes/ と schemas/change.schema.json で管理。旧記述と矛盾する場合は最新契約を優先。

## 外部設計フェーズの再開
control/checkpoint.json → control/external-design.json → docs/design/external/INDEX.md → 対象EX設計書の順で読む。「つ」は現在フェーズの作業継続であり実装開始ではない。毎回、設計本文・SVG・遷移図・外部設計状態・全体索引・チェックポイントを更新。初稿と承認を分離。過去チャットの閲覧を前提にしない。

## 設計単位IDによる再開
control/design-cursor.json の activeUnitId / activeCheck を最初に確認。control/design-units/EX-xx.json に画面単位の状態・項目・操作・遷移・検証・成果物パスを記録。新規画面はIDを先に登録し、実際に作成した成果物だけ状態更新。JSONを構造化設計正本とし、Markdown/SVGは対応する閲覧成果物。既存Markdownからの詳細移行は未完了なので照合する。次の単位へ移る前にカーソル・証跡・未完了チェックを更新。

階層コード契約 docs/design/00-id-contract.md を遵守。外部仕様から内部設計・実装・テスト・保守まで明示ID依存を保持。既存ID移行と検証は未完了。
## 再開CLI
最初に `python tools/devctl.py handoff` を実行し、phase と next を確認する。Python実行不可の場合は control/checkpoint.json、control/management.json、control/design-cursor.json、該当 design-units を直接取得する。管理フェーズ中は外部設計を進めない。CI成功証跡を確認してから完了判定する。
