# 内部設計：具体データ・資産・インスタンス台帳（ドラフト）
状態: 内部設計案。外部設計の正式承認とは別。実在しないファイルを実在と記録しない。

## 境界
- **外部設計**: 画面、機能、操作、入力、処理規則、受入条件。
- **内部設計**: 個別のデータ・GLB・画像・音源・JSON・DBレコード・配置インスタンスの**実体**、実パス、値、参照元/参照先、更新/削除時の影響、ライフサイクル。
- 新規実体の追加・更新・削除は台帳と同一変更単位で更新。実在パスを検証してから登録する。サンプルパスは実パスと混同しない。

## 台帳スキーマ（1件＝1実体または論理インスタンス）
| フィールド | 意味 |
|---|---|
| assetId | 不変の資産ID。再利用禁止 |
| kind | glb / texture / audio / json / master-record / stage-instance / assembly-part / schema / code |
| displayName, purpose | 具体的な名称と用途 |
| repository, path, storageType | 所属repo、**実際の相対パス**、git/blob/db等 |
| exists, verifiedAt, contentHash | 実在確認結果、確認時点、内容ハッシュ |
| schemaId, format, sizeBytes | データ形式、スキーマ、容量 |
| fields | JSONやDBレコードの実フィールドと意味・値の例 |
| masterId, instanceId, stageId | マスタ・個体・ステージとの対応 |
| version, revision | マスタ版、2D保存版 |
| dependencies[] | この実体が参照するID、参照目的、必須/任意 |
| dependents[] | この実体を参照するID、参照パス、用途 |
| deletePolicy | 削除影響区分、許可条件、必要な処理 |
| owner, lifecycleStatus | 所管、draft/active/deprecated/deleted |
| externalDesignIds | 外部設計の画面・操作・仕様ID |
| implementationRefs, testRefs | 関連する実装・テスト |
| changeHistory[] | 登録/変更/削除、日時、コミット、影響検証結果 |

## インスタンス単位の具体例（設計例であり未登録）
- マスタ `OBJ-TREE-01`: 実GLBへの `geometryRef=GEO-TREE-01`、材質 `MAT-BARK-01` と `MAT-LEAF-01`、版3。
- GLB `GEO-TREE-01`: 実パス例 `assets/geometry/tree-01.glb`、ノード/メッシュ/マテリアルスロット/LOD/ライセンス/ファイルハッシュを台帳化。
- ステージ `STAGE-DEMO`: `data/stages/STAGE-DEMO/current.json` に保存revision 12。
- 配置 `INST-TREE-0001`: `objectId=OBJ-TREE-01`, `masterVersion=3`, `x=12,z=7,elevation=0,rotation=90,scale=1`。同じマスタの `INST-TREE-0002` は別配置。
- ASSY部品 `PART-POST-L`: 所属ASSY、部品マスタ、局所transform、物理/材質参照を別々に記録。
上記パスと値は**説明用の予定例**であり、実在を主張しない。登録時は検証済み実パス・実IDへ置換する。

## 依存度に応じた削除フロー（CRUD共通）
1. DB/マスタ/ステージを横断して正逆参照グラフを再計算し、削除対象と影響先（配置インスタンス、ASSY部品、マテリアル、GLB等）を一覧化。
2. **依存度0**: 他からの参照なし。削除可能。監査・ID再利用禁止・必要な履歴保存を行う。
3. **依存度1**: 任意参照のみ。削除後に空値化/代替参照を適用可能な場合、変更差分と影響件数を表示し確認後に同一トランザクションで削除。
4. **依存度2**: 必須参照あり。削除前に代替マスタへの付替え、参照元インスタンスの削除、ASSY再構成等をユーザーに提示。参照整合性が保てる計画が確定・承認された場合のみ一括処理。未解決の必須参照を残す削除は拒否。
5. **依存度3**: 共有正本、保存済みステージの版固定対象、複数システム共有資産等。影響調査・明示承認・移行/再生成・復旧計画を必須とし、処理後に検証。履歴保護対象は物理削除を制限。
6. 操作中に依存/版が変わった場合はCAS競合でロールバック。**無条件の一律削除禁止でも、無検査の強制削除でもない**。
7. マスタ削除と配置インスタンス削除は別操作。削除対象・関連物理ファイル・派生キャッシュ・履歴保持を区別。

## 更新・登録の台帳連動
- 登録: 実体ファイル存在確認→フォーマット/スキーマ検証→マスタ/参照登録→台帳作成→テスト証跡。
- 更新: 変更前後の実体パス・hash・版・参照グラフ・影響先・必要なキャッシュ無効化を記録。
- 削除: 対象ID、参照解決方法、ユーザー確認、削除実施範囲、tombstone、コミットSHA/テストを記録。
- 3D: GLBを追加したら必ず実パス、内部ノード、メッシュ/マテリアルスロット、参照するobjectIdとstage instanceIdを記録。アセットが未生成なら `exists=false` とする。
- 台帳は機械可読JSONを正本とし、本書は項目定義。JSONレコードと実ファイルの相互整合をCIで検査する。

## 現在確認できる実ファイル（今回の設計で確認済み）
- `design/map2d.json` — 2D保存契約、`EX-01-MAP2D-EDIT`
- `design/map3d.json` — 3D派生契約、`EX-01-MAP3D-PREVIEW`
- `design/objects.json` — オブジェクト外部設計、`EX-02-OBJECT-LIST`
- `design/id-traceability.json` — 外部/内部ID規則
- `prototype/data-driven/stage-core.mjs` — 既存の試作コード。正式CRUD基盤ではない。
GLB、テクスチャ、音源の実パスはまだ確認していないため、台帳に存在済みとして登録しない。
