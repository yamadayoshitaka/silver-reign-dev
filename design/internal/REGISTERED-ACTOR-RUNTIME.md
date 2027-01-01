# 新DEV 登録人物アクション・物理・音源実装記録

対象: `dev-walk3d` の開発検証のみ。正式配置・本番公開不可。
基準DEV2: `yamadayoshitaka/hai-gin-rpg@8b5e61d4a1d666e6760ead6352ba95ca0b3680f3`（読み取りのみ）。

## 登録ID・依存経路

- `ACTOR-DEV2-ERINDOR-RUNTIME-TEST`: `design/registered-actor-runtime.json`。UI/物理イベント → `EVT-ACTOR-FRAME`、`EVT-ACTOR-ATTACK`、`EVT-ACTOR-MOTION-FINISHED` → `PGM-ACTOR-PHYSICS`、`PGM-ACTOR-ATTACK-QUEUE`、`PGM-ACTOR-MOTION-FINISHED` → `EVT-ACTOR-ACTION-*` → `PGM-ACTOR-ACTION` → `ACT-DEV2-*` / `ACT-NEWDEV-*` → 実登録済みモーション、音源。
- 実クリップ要求ID `MOT-P245-DEV-*` は要求であって品質承認・実体の証明ではない。対象骨格・クリップが欠落する場合は明示的に停止し `motionMissing` を返す。入水・浮上・離水・ダメージは新DEV物理状態遷移イベントであり、既存のない専用モーションIDは付与しない。
- `AUDIO-DEV2-ACTOR-TEST`: `design/registered-actor-audio.json`。BGMは既存`source-manifest.json`・`source/instance-audio-bindings.json`を正本とする。未確定のセクター→ステージ紐付けは捏造せず、明示登録ステージがないときは大陸 BGM_FIELD を継承する。日夜別BGMは移植元に明示登録がないので同一音源の継続とする。音源実体・登録参照・アクション対応の検証コードは `src/core/registered-actor-audio.mjs`。
- 2D保存済み地形から生成する共通L1 collider (`terrainSupport`) と外部の配置物 swept collision callback のみを移動判定に使用する。顔高さの明示測定値、地形と同じ海面を注入する。DEV2速度 32 m/s、32/3 m/s、泳ぎ 2.5 m/s、空中移動 0.38倍、3段入力待ち・最大3段・4回目は終了後の一段目に予約を保存。

## DEV2確定ソース（Git blob SHA一致、変更なし）

すべて `dev2/ui/` から `src/core/dev2-physics/` にコピー。原本は変更しない。

| ファイル | Blob SHA |
| --- | --- |
| terrain-capsule-physics.mjs | 9c05bc2c25799ad758ac1f24f755eac4c9771078 |
| terrain-dive.mjs | 0bf37191d779e68ecd4c2268feda54fc0ba5975a |
| terrain-swim-transition.mjs | e67b26f8b5d44fd42b9c67ffc5f4332bcf18b744 |
| swim-face-clearance.mjs | b1f41a54c333298f44f69cf09765f42e1f1cecc2 |
| water-vitals.mjs | ee6c6ebfe7757bfc238c771cd5fdae0698d14232 |
| animation-master-physics.mjs | cf197321f8b1121331f4fda7cedd580bbbe94095 |
| animation-master-clip-builder.mjs | d5a249a612a2ed9e6502e424e136fa3f687ba0c3 |

T04の垂直物理はDEV2原本の22 m/s²、落下3秒で最初の10 HP、以降継続時間で秒ごとに10 HP。T05は実際の顔水没で呼吸減少、25秒超で連続HP減少、30秒で溺死、顔が水上に戻ると呼吸リセット。死亡後攻撃・移動不可。実モデルにない物理モーションは元の候補骨格キーフレーム定義の正確な骨一致が必要であり、実際のモデルでの一致・視認・首変形品質確認が別途必要。

## SE実体（DEV2 CC0登録・テスト用途、原本と同一blob）

保存先 `assets/migration/dev2-character-audio/effects/`。4つのOGGは Git blob SHA一致とFFmpegの全デコード成功を確認。

| 音源ID | SHA | 仮紐付け |
| --- | --- | --- |
| kenney_impact_footstep_grass_000 | e9749a980e7b28e8aea767b1231ff45c2bebe493 | 歩行・高速移動時の足音（草原候補、材質別音の追加は未実装） |
| kenney_rpg_knifeSlice | 33453f2285f03e9361a1eda859adea1936513f80 | 弱・強攻撃 |
| kenney_rpg_knifeSlice2 | 0522748d45ffb412ebddfbdd41e72743ca40ddbf | 中攻撃 |
| kenney_impact_impactSoft_medium_000 | 92b26045df2bce253415e7f8099977c7f4da39b9 | 着地候補 |

水音は実体がない状態の `WATER_LOOP_TEST` fixture-only、未承認であるため自動代替しない。着地音・足音の聴感とAndroid再生品質は目視/聴取・実機確認が必要。

## テスト

`node --test tests/registered-actor-runtime.test.mjs tests/registered-actor-audio.test.mjs` 固定新DEVソースの隔離コピーで7/7成功。Node単体の条件: アナログ速度・人/馬比、3段攻撃と4回目予約、移動中攻撃、3秒落下HP、ダウン復帰、埋没防止、25/30秒呼吸・溺死、顔の水上呼吸、崖下の水に瞬間移動しない、当たり判定sweepの統合契約、実体SE SHA、BGM大陸/ステージの明示継承、テスト音声プレイヤーライフサイクル。

単体テストではGLB・ブラウザの実描画/実再生を証明しない。CI・3D画面での結合、実音声再生、Pixel8a実機、視認・聴感確認は別品質ゲートとする。
