# ファイル・保守管理契約 v1
状態: 構造定義。実装未着手。工程数は未確定。
## 責務境界
control/ 開発管理正本。schemas/ JSON Schemaと契約。data/catalog/ マスタ種類・操作・参照定義。data/masters/ マスタレコード。data/worlds/ 世界・大陸・ステージ配置。assets/ 許可資産。core/ 共通データサービス。studio/ 管理UI。editor/ 2D操作UI。compiler/ 設定から成果物生成。runtime/ 独立3D実行。tools/ CLI・移送。dist/ 生成物（編集禁止）。docs/design/ 分割内部設計。
## データファイル
data/masters/{kind}/{id}.json を原則とし、巨大な単一JSONへの集中を避ける。配置は data/worlds/{worldId}/continents/{continentId}/placements/{chunkId}.json および stages/{stageId}/placements/{chunkId}.json。世界・大陸・ステージ定義は各マスタに置き、配置はID参照。実際の区画サイズは設定化。DBは初期段階ではGit管理可能なJSON正本とし、検索用インデックスやSQLite等は必要時に再生成可能な派生物とする。二重正本禁止。
## 追加・変更
マスタ種別は data/catalog/master-types.json に登録。スキーマ、保存パス、参照、UI表示、許可操作を宣言。既存種別へのレコード追加は原則コード変更不要。新種別は既存の汎用契約で扱える範囲なら登録とスキーマ追加のみ。新しい描画・物理等の意味論は汎用プラグイン実装を許可し、実行ハンドラ登録を明示。任意コード実行禁止。
変更要求は control/changes/{changeId}.json に記録。対象ID/パス、理由、旧新バージョン、依存影響、移行、検証、復旧方法、状態を保持。追加・更新・削除は共通サービス経由。参照中削除は拒否または明示移行。IDは不変、表示名変更と分離。楽観ロック、原子的コミット、失敗時旧状態維持。UIとCLIは同一契約。Git履歴を変更証跡とし秘密情報を記録しない。
## バージョン
schemaVersionとrecordRevisionを分離。互換追加と破壊変更を区別。移行定義は data/catalog/migrations/、実行コードは core/migrations/。旧版読込→検証→移行→保存。破壊変更は影響一覧・復旧手段を必須とする。成果物は入力コミットとハッシュを保持。
## 作業再開
control/checkpoint.json→control/design-index.json→control/file-index.json→control/tasks.json の順。設計/実装/検証の状態を分離。ファイル索引は予定と実在を区別。索引は対象変更と同一コミットで更新することを目標とし、不可能な場合は次回照合。自己参照するコミットSHAは同一コミット内に埋め込まずGit履歴で確認。未完了を完了扱いしない。工程計画は契約確定後。