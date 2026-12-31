# SILVER REIGN 新DEV — データ駆動CRUD・インスタンス管理 内部設計案 v0.1

状態: **内部設計ドラフト（実装未承認）**。外部設計7件の未解決事項を解決するまでは正式内部設計と認定しない。既存外部設計IDは変更しない。旧DEV・DEV2・マネキン変更禁止。

## 1. 目的・非目的
目的は **種類別マスタの登録・更新・削除を個別コード変更なしで実施**すること。共通CRUD、JSON Schema、参照整合性、依存関係検査、更新履歴、汎用編集UIを提供する。2D保存が唯一のステージ正本、3Dは保存revisionと固定したマスタ版からのみ派生する。
非目的: デモ用JavaScript条件分岐でオブジェクト種別を増やすこと、未登録素材の自動生成、3Dからの配置変更、未承認の本番公開。

## 2. ディレクトリ設計（新規追加予定。現存を意味しない）
```text
design/
  external.json                  # 既存: 外部設計と画面ID
  map2d.json / map3d.json        # 既存: 保存・3D派生の契約
  objects.json                   # 既存: オブジェクト管理の外部設計
  internal/
    README.md                    # 本書: 実装依存と責務
    work-items.json              # 工程と受入条件
    traceability.json            # 外部設計ID→内部モジュール→テスト
schemas/
  registry.schema.json           # マスタの共通メタ情報: ID, version, status
  object.schema.json             # オブジェクト: geometry/material/assembly等
  terrain.schema.json            # 地形ベースと層参照
  material.schema.json           # PBR値/テクスチャ参照
  stage.schema.json              # ステージ/セル/配置インスタンス
  assembly.schema.json           # 部品の参照/局所transform
  ui.schema.json                 # 画面項目・型・入力制約
data/
  registries/
    registry-index.json          # 種別→スキーマ/保存場所/権限/依存規則
    objects.json                 # objectId→定義・状態・version
    terrain.json                 # terrainId→形状・表面参照
    materials.json               # materialId→PBR定義
    assemblies.json              # assemblyId→部品の構造
    audio.json / actions.json / motions.json
  stages/
    STAGE-DEMO/
      current.json               # **保存済み2D唯一の正本**、revision、配置
      history/                   # 監査/復旧用、過去revision（書込不可）
  audit/
    changes.jsonl                # 操作ID、対象、前後version、時刻、結果
assets/
  geometry/                      # 共有GLB等。マスタIDからパス解決
  textures/                      # PBR用テクスチャ
  audio/                         # 音源ファイル
src/
  core/
    schema-validator.mjs         # スキーマ検証
    registry-repository.mjs      # 種別共通CRUDと原子的永続化
    dependency-index.mjs         # 正逆参照グラフ、削除・更新影響解析
    version-policy.mjs           # optimistic concurrency/version pin
    stage-repository.mjs         # 2D保存とrevision CAS
    scene-resolver.mjs           # 保存2D→L1/L2/L3マスタ参照解決
    render-adapter.mjs           # JSON宣言的geometry/GLB→3D変換
    schema-form.mjs              # スキーマ駆動フォーム
  screens/
    master-admin.mjs             # 汎用マスタ登録・編集・削除
    map2d-editor.mjs             # インスタンス配置の下書き
    map3d-preview.mjs            # 保存済みrevisionのみ読取
tests/
  registry-crud.test.mjs
  dependency-integrity.test.mjs
  stage-revision.test.mjs
  scene-derivation.test.mjs
  browser-e2e.spec.mjs
.github/workflows/
  data-driven-validation.yml     # schema/CRUD/依存/2D→3D/ビルド
```
この配置は新DEVで新規に定める案。旧DEV2の `data/map-studio/objects.json` を暗黙に正本としない。

## 3. 何がどこにあり、何が参照するか
| 正本/ファイル | 具体的な中身 | 読み手/書き手 |
|---|---|---|
| registry-index.json | 種別・schemaPath・storagePath・参照規則 | 共通CRUD、汎用UI / 管理者 |
| objects.json | 不変objectId、version、qualityStatus、geometryRef、materialId、assemblyId、actionIds | 2D候補、scene-resolver、依存検査 / CRUD |
| materials.json | materialId、色、roughness、metalness、textureRef | render-adapter、依存検査 / CRUD |
| assemblies.json | assemblyId、parts[{partId, objectId, localTransform}] | scene-resolver、依存検査 / CRUD |
| terrain.json | terrainId、L1 geometryRef、L2 materialId | 2Dセル選択、scene-resolver / CRUD |
| stages/*/current.json | stageId、revision、cells[]、placements[]、参照版ロック | 2D編集、scene-resolver / stage-repository |
| assets/* | GLB/画像/音声の実体。ファイルhashとライセンスメタデータ | render-adapter、品質検証 / asset登録処理 |
| audit/changes.jsonl | CRUD操作、前後版、依存影響、actor、日時 | 管理画面、監査 / repository |

## 4. マスタとインスタンスの厳密な区別
**マスタ**: 共通の形状/材質/音源/部品構成など。例えば `OBJ-TREE-A` を登録すると、どの配置からも同一のマスタ定義を参照する。マスタIDは不変、内容は版管理する。
**配置インスタンス**: ステージに置いた一個体。例 `INST-0001` は `objectId=OBJ-TREE-A`、`x=12,z=7,elevation=0,rotation=90,scale=1` を持つ。木を100本置いてもマスタは1件、インスタンスは100件。
**ASSY部品インスタンス**: `assemblyId=ASSY-GATE` の中の `partId=POST-L` は局所座標と部品マスタ参照を持つ。ASSY配置 `INST-GATE-01` と部品定義 `POST-L` は別ID。部品ごとの破壊状態などの実行時状態はステージ配置正本とは別のruntime stateに置き、永続化方針は別途決定。
**削除区別**: `INST-0001` の削除はステージ配置だけを消す。 `OBJ-TREE-A` の削除は参照中インスタンス・ASSYがあれば拒否。強制連鎖削除はしない。

### 具体的な参照例（設計例。未登録・未実装）
```json
{
  "objectMaster": {
    "id": "OBJ-TREE-A", "version": 3, "qualityStatus": "approved",
    "geometryRef": "GEO-TREE-A", "materialId": "MAT-LEAF-A"
  },
  "stage": {
    "stageId": "STAGE-DEMO", "revision": 12,
    "placements": [
      {"instanceId": "INST-0001", "objectId": "OBJ-TREE-A",
       "masterVersion": 3, "x": 12, "z": 7,
       "elevation": 0, "rotation": 90, "scale": 1}
    ]
  }
}
```
実データ登録は基盤完成・テスト成功後にCRUD経由でのみ行う。JSONを手書きで追加して登録成功とみなさない。

## 5. CRUDトランザクションと依存関係
- Create: schema検証→ID重複確認→参照先の存在/品質/版確認→原子的保存→逆参照インデックス更新→監査記録。
- Read/List: registry-indexで型とschemaを解決。UIはフィールド定義と参照先一覧から生成する。
- Update: version一致（CAS）→変更差分→影響先一覧→参照整合性→新version保存。保存済みステージのmasterVersionは勝手に変えず、明示的再解決/移行を要する。
- Delete: 逆参照を探索。参照ありは `DEPENDENCY_IN_USE` で拒否。参照なしでも監査と復旧用のtombstoneを記録しID再利用禁止。物理削除は保持期間/承認条件を別定義。
- Stage save: 2D下書きの全参照と座標検証→期待revision照合→原子的保存→revision+1→派生3Dキャッシュ無効化。
- Scene derive: 保存済みstageId/revisionとマスタ版ロックを読込→参照解決→geometry/material/transformの汎用命令生成→3D表示。オブジェクト種類のif/switchで個別形状をハードコードしない。
- ファイル単位のGitHub Pagesは読取専用。実CRUDの永続化には認証付き書込APIまたはローカル検証用の永続ストレージが必要。ブラウザメモリだけの保存を本番保存と呼ばない。

## 6. IDと外部設計トレーサビリティ
| 内部責務 | 外部設計参照 | 対応テスト |
|---|---|---|
| registry-repository / master-admin | EX-02-OBJECT-EDIT-UI-BTN-SAVE、EX-02-ACT-VALIDATE | CRUD/重複/競合 |
| dependency-index | EX-02-ERR-REFERENCE、EX-02-ERR-UNKNOWN-ID | 参照削除拒否/更新影響 |
| stage-repository | EX-01-MAP2D-EDIT-ACT-SAVE | revision/未登録/原子性 |
| scene-resolver | EX-01-MAP3D-SPEC-READ、VALIDATE、RESOLVE、BUILD | 保存前後/決定性 |
| render-adapter | EX-01-MAP3D-SPEC-PRESENT | 実WebGL/GLB/モバイル |
| schema-form | EX-02-OBJECT-EDIT、EX-01-MAP2D-EDIT | スキーマからUI生成 |

内部IDは `IN-<externalDesignId>-<component>`、テストIDは `TEST-<externalDesignId>-<case>` を採用候補とし、既存IDは不透明なまま保持。エスケープ文法は `design/id-traceability.json` に従い、未承認事項はゲートに残す。

## 7. 受入ゲート
1. 新しいマスタ種別/オブジェクトをJSON Schemaと登録データだけで追加でき、個別描画コード修正不要。
2. Create/Read/Update/Deleteと逆参照・version競合・削除拒否を自動テスト。
3. 2Dの配置・削除は未保存中3Dに反映せず、保存後だけ反映。
4. マスタ更新後の既存インスタンスは版ロックに従い意図せず変化しない。
5. 実ブラウザのWebGL表示、Androidタッチ、CI成功run ID、実コミットSHAを記録。
6. 外部設計の未承認7件を別途閉じるまでは正式内部設計承認/本番公開しない。
