# EX-01 世界管理（部分初稿）
## EX-01-WORLD-LIST 世界一覧
![世界一覧](mockups/EX-01-world-list.svg)
共通一覧 EX-00-LIST に依存。世界マスタを共通サービス経由で取得し、大陸数は参照から算出する。UIに保存ロジックを持たせない。
|仕様ID|項目・操作|仕様|
|---|---|---|
|EX-01-WORLD-LIST-UI-ID|世界ID|不変ID、表示のみ|
|EX-01-WORLD-LIST-UI-NAME|名称|表示名|
|EX-01-WORLD-LIST-UI-REVISION|版|recordRevision|
|EX-01-WORLD-LIST-UI-COUNT|大陸数|参照集計、取得失敗は不明表示|
|EX-01-WORLD-LIST-FN-SEARCH-SP-INPUT-001|検索|ID・名称の部分一致、空欄は全件|
|EX-01-WORLD-LIST-FN-PAGE-SP-NAV-001|ページング|検索変更で先頭へ、件数は設定値|
|EX-01-WORLD-LIST-TR-DETAIL|詳細|選択IDをEX-01-WORLD-DETAILへ渡す|
|EX-01-WORLD-LIST-TR-CREATE|新規|権限確認後EX-01-WORLD-EDITへ|
|EX-01-WORLD-LIST-SP-ERROR-001|異常|取得失敗と0件を区別、再試行可能|
|EX-01-WORLD-LIST-SP-AUTH-001|権限|表示・新規操作を共通権限で判定|
スマホでは一覧を縦積み表示し横スクロールを強制しない。検索文字列はデータとして扱う。
```mermaid
flowchart TD
 H[管理ホーム] --> L[世界一覧]
 L --> D[世界詳細]
 L --> E[世界新規編集]
 L --> X[取得エラー]
 X --> L
 D --> L
 E --> L
```
検証：空一覧、検索一致/不一致、ページ境界、権限不足、取得失敗、選択ID引継ぎ。実描画・承認は未実施。
残り8画面は未着手。
## EX-01-WORLD-DETAIL 世界詳細（初稿）
![世界詳細](mockups/EX-01-world-detail.svg)
EX-01-WORLD-LISTから世界IDを受け取る。取得・権限判定は共通サービス経由。表示専用画面で直接更新しない。
|仕様ID|項目・操作|仕様|
|---|---|---|
|EX-01-WORLD-DETAIL-UI-ID|世界ID|不変、読取専用|
|EX-01-WORLD-DETAIL-UI-NAME|世界名|読取専用|
|EX-01-WORLD-DETAIL-UI-REVISION|版|楽観ロック用版を表示|
|EX-01-WORLD-DETAIL-UI-DESCRIPTION|説明|未設定は空欄表示|
|EX-01-WORLD-DETAIL-UI-CONTINENTS|所属大陸|大陸ID・名称・配置状態を参照表示|
|EX-01-WORLD-DETAIL-UI-HISTORY|履歴・依存|変更履歴と参照先を表示|
|EX-01-WORLD-DETAIL-TR-BACK|戻る|検索条件を維持して一覧へ|
|EX-01-WORLD-DETAIL-TR-EDIT|編集|編集権限確認後に世界ID・版を引継ぐ|
|EX-01-WORLD-DETAIL-TR-CONTINENTS|大陸一覧|世界IDで絞り込み|
|EX-01-WORLD-DETAIL-TR-DELETE|削除確認|参照先があれば削除禁止、確認画面で影響を表示|
|EX-01-WORLD-DETAIL-SP-NOTFOUND-001|対象なし|削除済み・不正IDを区別して一覧へ戻す|
|EX-01-WORLD-DETAIL-SP-ERROR-001|読込失敗|再試行可能、編集不可|
検証：既存/不正ID、権限、履歴なし、参照あり削除、スマホ幅、検索条件維持。画面描画と承認は未検証。
