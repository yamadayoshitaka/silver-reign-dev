# 階層設計コード契約 v1（初稿）
外部設計を起点に内部設計・実装・テスト・保守を追跡する。区切りは ASCII ハイフン。要素内の % は %25、ハイフンは %2D として符号化し、分割後に一度だけ復号する。コードは不変、表示名と分離。既存IDは移行時に別名として保持し、黙って変更しない。
例 EX-01-WORLD-LIST-FN-SEARCH-SP-INPUT-001。区分 EX 外部、IN 内部、IM 実装、UT 単体、IT 結合、ST システム、CH 保守。種別 FN 機能、SP 仕様、UI 画面要素、TR 遷移、DB データ、API インターフェース。
内部設計例 IN-01-WORLD-LIST-FN-SEARCH-SP-INPUT-001-API-001。実装例 IM-01-WORLD-LIST-FN-SEARCH-SP-INPUT-001-API-001-001。IDの接頭辞だけで依存を推測せず、JSONの parentId、sourceIds、dependsOnIds、artifactPaths、status、revision、evidenceCommit を明示する。複数機能の共通実装は複数sourceIdsを保持し重複実装しない。テストは対象実装IDと外部仕様IDを保持。変更は影響IDと旧新版を保持。カーソルは単位IDと仕様ID・チェックIDで再開する。
未完了：全種別辞書、スキーマ改訂、既存ID移行、自動参照・循環・重複検証。内部設計開始前に確定する。