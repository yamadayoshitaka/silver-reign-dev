# SILVER REIGN — The Strategist's Chronicle
新DEV開発正本。設定→コンパイル→独立3D成果物→STAGE→PROD。

## 作業開始順
1. [AGENTS.md](AGENTS.md)
2. [CHECKPOINT](docs/CHECKPOINT.md)
3. [統合設計](docs/design/DETAIL-DESIGN.md)
4. [実装台帳](docs/TASKS.md)
5. [資産マップ](docs/RESOURCE-MAP.md)

## 新チャットへの指示
`yamadayoshitaka/silver-reign-dev` の main にある AGENTS.md と CHECKPOINT を読み、設計に従って次の実装をまとめて進める。即時モード維持。実装優先。終了時にCHECKPOINT更新。旧環境・マネキン変更禁止。

現状：設計初期化のみ。ゲーム未実装・未公開。

## 最新優先契約
まず control/checkpoint.json、docs/design/00-file-contract.md、control/design-index.json、control/file-index.json、control/tasks.json を確認。旧75件は廃止。工程数は内部設計確定後。データ種別追加は data/catalog/master-types.json、変更は control/changes/ と schemas/change.schema.json で管理。旧記述と矛盾する場合は最新契約を優先。