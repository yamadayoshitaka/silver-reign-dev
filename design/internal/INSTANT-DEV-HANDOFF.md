# SILVER REIGN 新DEV 即時モード引き継ぎ
2027-01-01 / 開発先のみ: yamadayoshitaka/silver-reign-dev / dev-walk3d
移植元読み取り固定: yamadayoshitaka/hai-gin-rpg DEV2 / 8b5e61d4a1d666e6760ead6352ba95ca0b3680f3

## 開始地点・正本
- 起点SHA: e10b613631f8231059f39c2d0fafd2cca7e17d3d（作業開始時は最新HEADを読む）
- 親台帳: design/internal/new-dev-batch-ledger.json (25/45, 110/150)
- 子台帳: design/internal/new-dev-instant-ledger.json (0/120)
- 内部設計: design/internal/NEW-DEV-BATCH-IMPLEMENTATION.md / asset-inventory.json
- 実GLB: assets/migration/dev2-character-audio/P245_SWORDSWOMAN_MERGED.glb
- CHAR-P245-DOCKED-DEV / ASSET-P245-DOCKED-DEV
- 既存CI成功: 53116698996 (統合), 53116699065 (core), 53117273514 (台帳同期)
- 外部設計の30画面、既存の45工程・150確認項目は変更しない。新しい実装と検証が完了した場合にのみステータスを更新する。

## 各ターンの実行
1. 最新HEAD、親・子台帳、変更中のファイル、直近CIを確認。CI失敗は修正優先。
2. `node scripts/instant-dev-ledger.mjs --ready` で依存完了・書込非競合の最大7ラインを選定。個別は `node scripts/instant-dev-ledger.mjs --task NEWDEV-005-S01`。このコマンドは選定・整合性確認だけで、実装を自動実行しない。
3. 各jobは対象ファイルを読み、title/implementation/acceptanceに従って一つの具体的作業を実施。targetFilesは作業候補兼排他単位、新規パスはplanned-new。書込はwriteLocksを明確化し、必要な追加ファイルは事前登録して競合を再確認。行動上必要な追加ファイルについて勝手に別ラインを上書きしない。監査のみの子工程は監査証跡を残す。
4. commandは変更後の検証用（新規テストファイルは作成後）。ブラウザ/Blenderテストは既存 .github/workflows/p245-dev-viewer.yml 等のセットアップ・HTTP server・実GLB取得手順を再利用し、記載 workflow のCIで検証する。手動画質・Pixel 8aは実機/目視証拠がなければblocked。取得不能・権利不明な水音や建物もblockedとする。
5. GitHub Actionsの既存ジョブ、差分SHA、キャッシュ、matrix/needsを再利用し、失敗jobのみ再実行。独立ジョブは作業を続ける。認証情報は出力しない。実装単位の変更を一括コミットし、共有台帳は統合担当のみが更新する。最新HEADを再取得、expected SHAによる非強制push、競合時は差分を再確認する。
6. 子工程のevidenceには implementationCommit, changedFiles, acceptanceResult="passed", testResult="passed", ciRunId, ciCommit, ciConclusion="success", designPaths を記録。manualRequiredの場合は manualReview.result="passed" と artifactOrScreenshot も必須。実CIの対象SHAを確認し、設計の台帳同期も検証する。形だけのevidenceやテスト追加だけで完了にしない。実装と検証内容が異なるSHAなら変更差分を照合して同一実装であることを証明する。
7. 子工程完成数を更新。親工程は配下の全6子工程と既存品質項目の全受入条件が成功した場合にのみ完成。親台帳の合格は別途実証跡で更新し、自動昇格はしない。開始時の25親・110品質チェックを勝手に減らさない。
8. 変更済みファイルを `node scripts/sync-dev-inventory.mjs <repo相対パス...>` で登録し、`node scripts/validate-internal-inventory.mjs` と `node scripts/instant-dev-ledger.mjs`、`node --test tests/instant-dev-ledger.test.mjs` を通す。CI成功を確認する。子工程の進捗は 0/120 を正本から算出。「つ」は子の進捗数だけ、必要時は親・品質・未解決も表示。
9. blockedの依存先は開始しない。他経路を先に実施。全親・全品質・実機・目視合格までサイト更新禁止。最終開発公開は開発先だけ。旧DEV、DEV2、マネキン、本番には書込禁止。

## 並列グループ
A 資産差分6、B UI/実モーション12、C BGM/SFX12、D 陸水物理24、E ベース/保存/全域移動18、F 環境12、G 描画/実機12、H 登録/イベント12、I 最終品質/反映12。全120。最大7並列は目標上限であり、依存とファイルロックで実際の同時数は変動する。

## 最終ゲート
44番の目視承認・全CIは全先行子工程を依存先に持ち、45番の開発公開は44番完了まで選定できない。本番公開は禁止。モデルの首は移行メッシュ接合であり実機目視未承認。水音・実川滝・建物・動的ストリーミング・永続編集・Pixel 8aの残課題はダミーで代用不可。
