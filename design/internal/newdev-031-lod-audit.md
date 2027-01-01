# NEWDEV-031-S01 — registered guardrail LOD audit (in progress)

Scope: `dev-walk3d` only. No production release. Source DEV2 is read-only.

## Verified from current source

- `src/core/registered-dev2-scene-plan.mjs` resolves each road's guardrail object via `guardrailAssetId`, verifies the registered parent/part relation, and requires exactly three distinct `lodAssetIds`.
- Level names are `near`, `mid`, `far`. Each registered asset must match the source `lodModels[level]` path and end in `.glb`. The far asset must equal the registered `geometryRef`.
- `validateRegisteredRailLodPolicy` requires positive near distance, a larger mid distance, and nonnegative transformed-bounds tolerance.
- `partitionRegisteredRailLods` assigns each registered rail instance to exactly one level by squared horizontal distance from the camera.
- `validateRegisteredRailLodBounds` compares each level's measured transformed X/Y/Z spans against the far geometry using the registered tolerance.

## Still required before marking NEWDEV-031-S01 complete

1. Capture the actual registered guardrail asset IDs, file paths, hashes and near/mid distance thresholds from the saved catalog.
2. Verify the three GLB files exist and compare actual transformed bounds; do not substitute invented geometry.
3. Run `node --test tests/registered-dev2-scene.test.mjs tests/dev2-world-runtime.test.mjs`.
4. Record successful Core and Android CI run IDs for the integrated commit, and synchronize the design ledger and asset inventory.

Status: **in progress / not accepted**. This document is an audit trail, not evidence of a passing CI run.

## Runtime cross-check (2027-01-02)

- `src/viewer/registered-dev2-three.mjs` uses `prepareRailLodBatch` and `updateRailLods`; the latter is called on mount and every frame. Missing or inconsistent registered level sets cause an exception.
- `tests/registered-dev2-scene.test.mjs` asserts dependency protection of all three registered LOD asset IDs, rejects a missing LOD and rejects a swapped near/mid asset.
- This cross-check confirms code wiring only; it does not claim that transformed GLB bounds or browser/device frame rate have passed. Original audit acceptance prerequisites remain mandatory.
