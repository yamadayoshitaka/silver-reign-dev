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

## EX-01-WORLD-EDIT 世界編集（初稿）
![世界編集](mockups/EX-01-world-edit.svg)
新規登録と既存編集で共通画面を使用。世界IDは新規時に共通ID発行サービスで発行し、編集時は変更不可。保存処理は共通サービスを経由し、UIに直接データ更新処理を持たせない。
|仕様ID|項目・操作|仕様|
|---|---|---|
|EX-01-WORLD-EDIT-UI-ID|世界ID|新規は発行、編集は読取専用|
|EX-01-WORLD-EDIT-UI-NAME|世界名|必須、空白のみ不可|
|EX-01-WORLD-EDIT-UI-DESCRIPTION|説明|任意、長さはマスタ定義に従う|
|EX-01-WORLD-EDIT-UI-REVISION|版|編集時の競合検知に使用|
|EX-01-WORLD-EDIT-FN-VALIDATE-SP-INPUT-001|入力検証|必須・最大長・禁止形式をスキーマで判定|
|EX-01-WORLD-EDIT-TR-CONFIRM|確認へ|差分・参照影響を表示、確定まで保存しない|
|EX-01-WORLD-EDIT-TR-CANCEL|取消|変更を破棄して元画面へ戻る|
|EX-01-WORLD-EDIT-SP-CONFLICT-001|競合|版不一致で保存禁止、再読込案内|
|EX-01-WORLD-EDIT-SP-ERROR-001|保存失敗|入力内容を保持し再試行可能|
|EX-01-WORLD-EDIT-SP-AUTH-001|権限|編集権限を確認し不足時は保存不可|
検証：新規・編集、空欄・空白・長さ超過、取消、権限不足、版競合、保存失敗時入力保持、スマホ幅。描画と承認は未実施。

## EX-01-CONTINENT-LIST 大陸一覧（初稿）
![大陸一覧](mockups/EX-01-continent-list.svg)
世界詳細から世界IDを受け取り、その世界に属する大陸のみ表示する。世界未選択の大陸追加は不可。画面の行・メニュー・操作は外部設計IDで管理し、データ取得と権限判定は共通サービスを利用する。
|仕様ID|項目・操作|仕様|
|---|---|---|
|EX-01-CONTINENT-LIST-UI-WORLD-ID|親世界ID|必須、遷移時に引継ぐ|
|EX-01-CONTINENT-LIST-UI-ID|大陸ID|読取専用、検索対象|
|EX-01-CONTINENT-LIST-UI-NAME|大陸名|検索対象|
|EX-01-CONTINENT-LIST-UI-PLACEMENT|配置状態|未配置・配置済みを区別|
|EX-01-CONTINENT-LIST-FN-SEARCH-SP-INPUT-001|検索|親世界内でID・名称部分一致、空欄は全件|
|EX-01-CONTINENT-LIST-FN-PAGE-SP-NAV-001|ページング|検索変更で先頭へ、件数は共通設定|
|EX-01-CONTINENT-LIST-TR-WORLD|世界詳細|親世界IDを維持|
|EX-01-CONTINENT-LIST-TR-DETAIL|大陸詳細|世界ID・大陸IDを渡す|
|EX-01-CONTINENT-LIST-TR-CREATE|大陸新規|世界IDを渡す、編集権限必須|
|EX-01-CONTINENT-LIST-SP-NOTFOUND-001|親世界なし|無効ID・削除済みは一覧操作禁止|
|EX-01-CONTINENT-LIST-SP-ERROR-001|取得失敗|0件と区別して再試行表示|
|EX-01-CONTINENT-LIST-SP-AUTH-001|権限|閲覧と追加の権限を分離|
検証：親世界ID必須、他世界の大陸混入防止、検索・ページング、0件、取得失敗、権限不足、スマホ幅。描画・承認は未検証。

## EX-01-CONTINENT-DETAIL 大陸詳細（初稿）
![大陸詳細](mockups/EX-01-continent-detail.svg)
親世界IDと大陸IDの組で取得し、他世界の同名・同ID大陸を誤表示しない。表示は読取専用で、変更・削除は権限と参照整合性を確認して別画面へ遷移する。
|仕様ID|項目・操作|仕様|
|---|---|---|
|EX-01-CONTINENT-DETAIL-UI-WORLD-ID|親世界ID|必須、読取専用|
|EX-01-CONTINENT-DETAIL-UI-ID|大陸ID|読取専用|
|EX-01-CONTINENT-DETAIL-UI-NAME|大陸名|読取専用|
|EX-01-CONTINENT-DETAIL-UI-PLACEMENT|配置状態|配置済・未配置を表示|
|EX-01-CONTINENT-DETAIL-UI-REVISION|版|更新競合検知用|
|EX-01-CONTINENT-DETAIL-UI-DESCRIPTION|説明|未設定は空欄|
|EX-01-CONTINENT-DETAIL-UI-STAGES|所属ステージ|ID・名称・状態を参照表示|
|EX-01-CONTINENT-DETAIL-UI-HISTORY|変更履歴・参照|削除可否の根拠も表示|
|EX-01-CONTINENT-DETAIL-TR-BACK|大陸一覧|親世界IDと検索条件を維持|
|EX-01-CONTINENT-DETAIL-TR-EDIT|編集|世界ID・大陸ID・版を引継ぐ|
|EX-01-CONTINENT-DETAIL-TR-STAGES|ステージ一覧|親世界ID・大陸IDで絞込|
|EX-01-CONTINENT-DETAIL-TR-DELETE|削除確認|参照先があれば削除不可|
|EX-01-CONTINENT-DETAIL-SP-NOTFOUND-001|対象なし|世界不一致・削除済み・不正IDを区別|
|EX-01-CONTINENT-DETAIL-SP-ERROR-001|取得失敗|再試行可能、編集不可|
|EX-01-CONTINENT-DETAIL-SP-AUTH-001|権限|編集・削除権限を分離|
検証：親子ID整合、所属ステージ0件・複数、削除参照制約、権限、取得失敗、スマホ幅。描画・承認は未実施。

## EX-01-CONTINENT-EDIT 大陸編集（初稿）
![大陸編集](mockups/EX-01-continent-edit.svg)
新規・既存編集で共通画面を使用。親世界IDは必須かつ変更不可。大陸IDは新規時に共通ID発行サービスで採番し、編集時は変更不可。保存は確認画面を経由し、UIから直接更新しない。
|仕様ID|項目・操作|仕様|
|---|---|---|
|EX-01-CONTINENT-EDIT-UI-WORLD-ID|親世界ID|必須・変更不可、親存在と権限を確認|
|EX-01-CONTINENT-EDIT-UI-ID|大陸ID|新規時採番、編集時読取専用|
|EX-01-CONTINENT-EDIT-UI-NAME|大陸名|必須、空白のみ不可|
|EX-01-CONTINENT-EDIT-UI-DESCRIPTION|説明|任意、最大長はスキーマ定義|
|EX-01-CONTINENT-EDIT-UI-REVISION|版|更新競合検知に使用|
|EX-01-CONTINENT-EDIT-FN-VALIDATE-SP-INPUT-001|入力検証|必須・形式・最大長・親子整合|
|EX-01-CONTINENT-EDIT-TR-CONFIRM|確認へ|変更差分・所属ステージへの影響を表示|
|EX-01-CONTINENT-EDIT-TR-CANCEL|取消|入力を破棄し元画面へ|
|EX-01-CONTINENT-EDIT-SP-NOTFOUND-001|親世界なし|新規・編集とも保存禁止|
|EX-01-CONTINENT-EDIT-SP-CONFLICT-001|版競合|上書き禁止、再読込を案内|
|EX-01-CONTINENT-EDIT-SP-ERROR-001|保存失敗|入力保持・再試行|
|EX-01-CONTINENT-EDIT-SP-AUTH-001|権限|親世界の編集権限を確認|
検証：新規・編集、親世界欠落、世界ID改変不可、空白・長さ超過、取消、版競合、保存失敗、スマホ幅。描画・承認は未実施。

## EX-01-STAGE-LIST ステージ一覧（初稿）
![ステージ一覧](mockups/EX-01-stage-list.svg)
親世界ID・大陸IDを受け取り、該当大陸所属のステージだけ表示する。親ID不一致や権限不足時は操作禁止。取得・ページング・権限は共通サービス経由。
|仕様ID|項目・操作|仕様|
|---|---|---|
|EX-01-STAGE-LIST-UI-WORLD-ID|親世界ID|必須、読取専用|
|EX-01-STAGE-LIST-UI-CONTINENT-ID|親大陸ID|必須、世界への所属を検証|
|EX-01-STAGE-LIST-UI-ID|ステージID|読取専用、検索対象|
|EX-01-STAGE-LIST-UI-NAME|ステージ名|検索対象|
|EX-01-STAGE-LIST-UI-STATUS|状態|下書き・設定済み等をマスタ値で表示|
|EX-01-STAGE-LIST-FN-SEARCH-SP-INPUT-001|検索|親大陸内でID・名称部分一致|
|EX-01-STAGE-LIST-FN-PAGE-SP-NAV-001|ページング|検索変更で先頭へ、件数共通設定|
|EX-01-STAGE-LIST-TR-CONTINENT|大陸詳細|世界ID・大陸IDを保持|
|EX-01-STAGE-LIST-TR-DETAIL|ステージ詳細|世界・大陸・ステージIDを渡す|
|EX-01-STAGE-LIST-TR-CREATE|新規ステージ|親IDを固定して編集画面へ|
|EX-01-STAGE-LIST-SP-NOTFOUND-001|親なし|世界・大陸の不存在または不整合を区別|
|EX-01-STAGE-LIST-SP-ERROR-001|取得失敗|0件と区別して再試行|
|EX-01-STAGE-LIST-SP-AUTH-001|権限|閲覧と新規追加を分離|
検証：親世界・大陸整合、他大陸混入防止、検索・ページング、0件、取得失敗、権限不足、スマホ幅。描画・承認は未実施。

## EX-01-STAGE-DETAIL ステージ詳細（初稿）
![ステージ詳細](mockups/EX-01-stage-detail.svg)
親世界ID・大陸ID・ステージIDの組で取得し、所属不一致を拒否する。表示は読取専用で、区画・配置オブジェクト等はマスタ参照から集計する。未登録オブジェクトの直接表示は禁止。
|仕様ID|項目・操作|仕様|
|---|---|---|
|EX-01-STAGE-DETAIL-UI-WORLD-ID|親世界ID|必須、読取専用|
|EX-01-STAGE-DETAIL-UI-CONTINENT-ID|親大陸ID|必須、読取専用|
|EX-01-STAGE-DETAIL-UI-ID|ステージID|読取専用|
|EX-01-STAGE-DETAIL-UI-NAME|名称|読取専用|
|EX-01-STAGE-DETAIL-UI-STATUS|状態|共通状態マスタ値|
|EX-01-STAGE-DETAIL-UI-REVISION|版|競合検知用|
|EX-01-STAGE-DETAIL-UI-DESCRIPTION|説明|未設定は空欄|
|EX-01-STAGE-DETAIL-UI-COMPOSITION|区画・配置概要|登録済みマスタ参照から件数集計|
|EX-01-STAGE-DETAIL-UI-HISTORY|変更履歴・参照|削除可否と依存を表示|
|EX-01-STAGE-DETAIL-TR-BACK|ステージ一覧|親IDと検索条件維持|
|EX-01-STAGE-DETAIL-TR-EDIT|編集|親ID・ステージID・版を引継ぐ|
|EX-01-STAGE-DETAIL-TR-COMPOSITION|構成確認|ステージIDを渡しEX-02編集導線へ|
|EX-01-STAGE-DETAIL-TR-DELETE|削除確認|参照があれば削除不可|
|EX-01-STAGE-DETAIL-SP-NOTFOUND-001|対象なし|親子不整合・削除済み・不正IDを区別|
|EX-01-STAGE-DETAIL-SP-ERROR-001|取得失敗|再試行可能、編集不可|
|EX-01-STAGE-DETAIL-SP-AUTH-001|権限|閲覧・編集・削除権限を分離|
検証：3階層ID整合、構成0件、未登録マスタ混入防止、参照削除制約、権限、取得失敗、スマホ幅。描画・承認は未実施。

## EX-01-STAGE-EDIT ステージ編集（初稿）
![ステージ編集](mockups/EX-01-stage-edit.svg)
新規・既存編集で共通画面を使用。親世界ID・大陸IDは必須かつ変更不可。ステージIDは新規時に共通ID発行サービスで採番し、編集時は変更不可。ステージ構成（区画・配置）はEX-02の専用編集画面で扱い、本画面から直接更新しない。
|仕様ID|項目・操作|仕様|
|---|---|---|
|EX-01-STAGE-EDIT-UI-WORLD-ID|親世界ID|必須・固定、存在と権限を確認|
|EX-01-STAGE-EDIT-UI-CONTINENT-ID|親大陸ID|必須・固定、世界への所属を確認|
|EX-01-STAGE-EDIT-UI-ID|ステージID|新規採番、編集時読取専用|
|EX-01-STAGE-EDIT-UI-NAME|ステージ名|必須、空白のみ不可|
|EX-01-STAGE-EDIT-UI-DESCRIPTION|説明|任意、最大長はスキーマ定義|
|EX-01-STAGE-EDIT-UI-STATUS|状態|共通状態マスタ参照、許可遷移のみ|
|EX-01-STAGE-EDIT-UI-REVISION|版|楽観ロックに使用|
|EX-01-STAGE-EDIT-FN-VALIDATE-SP-INPUT-001|入力検証|必須・形式・最大長・親子整合・状態遷移|
|EX-01-STAGE-EDIT-TR-CONFIRM|変更確認|差分・参照影響を表示、確定まで保存しない|
|EX-01-STAGE-EDIT-TR-CANCEL|取消|入力破棄、元画面へ戻る|
|EX-01-STAGE-EDIT-SP-NOTFOUND-001|親なし|世界・大陸の不整合や削除済みを区別|
|EX-01-STAGE-EDIT-SP-CONFLICT-001|版競合|上書き禁止、再読込を案内|
|EX-01-STAGE-EDIT-SP-ERROR-001|保存失敗|入力保持・再試行|
|EX-01-STAGE-EDIT-SP-AUTH-001|権限|親大陸に対する編集権限必須|
検証：新規・編集、3階層ID整合、空欄・長さ超過、状態不正遷移、取消、版競合、保存失敗、スマホ幅。描画・承認は未実施。
