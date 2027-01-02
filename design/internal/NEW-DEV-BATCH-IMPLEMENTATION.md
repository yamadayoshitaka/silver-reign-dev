# New DEV integrated development — 2027-01-01
Scope: `yamadayoshitaka/silver-reign-dev / dev-walk3d` only. Baseline `4bde721a0895ca9c59432bbfe21e07cd0d4f4f9a`; DEV2 exact source `8b5e61d4a1d666e6760ead6352ba95ca0b3680f3`. No edits to DEV2, old lines or mannequin development. The existing 30-screen roster and production settings remain protected.

## Explicit dependencies
- EX-01-MAP3D-PREVIEW: `design/registered-gameplay-view-masters.json`, `design/registered-actor-runtime.json`, `src/viewer/registered-gameplay-runtime.mjs`; UI event -> dispatcher -> actor program ID -> physics/action -> actual skeletal clip -> audio and rendering.
- EX-08-CHARACTER-STUDIO: `CHAR-P245-DOCKED-DEV` / `ASSET-P245-DOCKED-DEV`; `design/p245-dev-viewer-character.json` and `design/character-management-registry.json`. Persistent target `assets/migration/dev2-character-audio/P245_SWORDSWOMAN_MERGED.glb`; the workflow may store it only after strict Blender structural and browser gates. No dummy or old candidate fallback.
- EX-04-AUDIO-LIST: `design/registered-actor-audio.json`, source manifest and instance bindings. Source stage assignments remain explicit/provisional; no geographical inference. Actual CC0 effect bytes in `assets/migration/dev2-character-audio/effects/`; runtime uses gesture-unlocked HTMLAudio. Four effects have byte and decode evidence; water audio unavailable.
- EX-01-MAP2D-EDIT: `src/core/registered-dev2-scene-plan.mjs`, `src/core/registered-base-colliders.mjs`, `scripts/build-dev2-collider-cache.mjs`; saved placement IDs are sole scene inputs, renderer and collider share detail/rail rows. All-world derived cache in build directory; near-view runtime prevents crossing outside current rendered collider coverage. Dynamic streaming and persistent editor save cache trigger remain outstanding.
- EX-17-ENVIRONMENT-STUDIO: `design/dev2-world-runtime-profile.json`, `src/core/dev2-environment-runtime.mjs`, `src/viewer/dev2-environment-three.mjs`. DEV2 360/6/24 calendar and actual environment settings; fixture-only river/waterfall audio is disabled, not falsely migrated as an executable asset.

Existing common CRUD projection now exposes UI/event/program/action/motion/audio records with references. It is still session-scoped; authoring changes are not universally hot-reloaded into every runtime master or persisted to Git. All published and formal placement remain forbidden.

## Controls and runtime
- Analog input preserves magnitude, upper direction relative to camera; speed 32/3 m/s human and 32 m/s horse (exact DEV2), swimming 2.5 m/s.
- Right-half canvas drag rotates rear-follow camera. Gesture UI, speed selector, dive hold button use master IDs/events, not bespoke business logic.
- Attack sequence uses actual named clip bindings; 4th queued press is deferred according to DEV2. Missing clips are explicitly flagged. Existing DEV2 candidate-only bone-keyframe definitions may be used only after exact matching to the actual test model; these are not embedded or formally approved.
- Near-region colliders preserve per-base, placed component and material IDs. Test rock volume and wood alias are provisional; buildings unplaced in supplied data are not simulated; no approval by default.
- Real Pixel 8a performance, seam/skin visual review, river/water fixture conversion, water effects, streaming and authoritative stage mapping remain quality blockers.

## Evidence
Local focused unit tests cover event geometry, registered skeletal adapter, actor state/attack/audio, source weather and collision. Local Blender model generation/structural test evidence is separate from CI. Branch-level CI and full browser validation determine quality gate; not all 150 checks are passed at initial commit. Ledger: `new-dev-batch-ledger.json` (45 items / 150 explicit acceptance checks). Keep CI run IDs and actual saved model hash after execution. No deployment job is present in this change.

### First CI and durable asset
- Implementation `d17d8dafc3f34ed42c861367f8669e7939405713`; core run 53116137450 successful: 171/171, inventory and full-world cache with 37,407 solid components. 30-screen, L1 browser and Android build runs 53116137434, 53116137487, 53116137451 successful.
- P245 run 53116137432 passed exact structural and isolated browser/mobile test steps; saved `022d6c62618651ef50f4a9dbef152b3b78ac7e68`, model 38,715,188 bytes / SHA256 6681670bb1d59cd342e0e8ab5422fee5d0dd949655a61fc6f89ad2e1a7faed22; 334,602 triangles and 435 draw calls standalone. 71 clips, 960 neck vertices, 192 exact source-rim contacts, drift <0.0005m verified. No physical Pixel acceptance or welded topology claim.
- Integrated gate failed due scene-ready flag preceding draw-call attribute. Fix publishes the first rendered call count atomically, includes measured head bone water sensor and one pending audio-start promise, and adds exact browser effect-playback evidence. Reuse prior verified merged bytes only if SHA and generation input Git diff pass; no rebuild on unrelated runtime changes.

### Successful corrected branch-level CI
Runtime commit `0a4b4ce8579717d31ef255265433833145627e40`: all five runs succeeded — 53116699065 core/171 tests and collider generation, 53116698941 30-screen browser regression, 53116698946 walk3D browser, 53116698987 Android packaging, 53116698996 P245 integrated gate. The latter reused the exact committed SHA-verified GLB and validated actual skinned character registration/preview, saved 2D-derived 3D map, movement, speed selection, attack effect playback and camera gesture in Chromium. It then emitted the development-only package artifact 18392478600 and review artifact 18393155765. The accepted checks cover their stated scope; browser emulation is not a physical Pixel test. The ledger records only checks having concrete passing evidence and leaves blocked items pending. No live site update was made while mandatory manual/asset/whole-world gates remain unresolved.

### Instant-mode continuation (2027-01-01)
The baseline remains 25/45 parent items and 110/150 quality checks, runtime SHA e10b613631f8231059f39c2d0fafd2cca7e17d3d. See `new-dev-instant-ledger.json`: exactly 120 child tasks, six for each unfinished parent, with original quality IDs and the same acceptance scope. This planning change does not constitute implementation of any child. Full instructions: `INSTANT-DEV-HANDOFF.md`. The current runtime and 30-screen external-design definitions are unchanged; child records trace back to external design IDs. A core CI check validates graph, baseline, coverage and evidence shape through `tests/instant-dev-ledger.test.mjs`.

### NEWDEV-013-S01 — HUD safe-area audit and remediation (2027-01-01)
- Atomic master IDs `UI-GAME-LEVER` and `UI-GAME-ATTACK` remain unchanged. Defaults: lever 112px at 12% from left/bottom; attack 76px at 10% right/12% bottom. Test and production storage remain isolated.
- For viewport 390×844, lever bounding diameter ≤112px; left offset 46.8px, bottom offset 101.28px; attack right offset 39px and bottom 101.28px. For 393×873, offsets are lever left 47.16px/bottom 104.76px, attack right 39.3px/bottom 104.76px. Each rectangle is inside the viewport before safe-area adjustment. CSS clamps enforce bottom inset and reserve top inset; widths are capped by 45cqw/45cqh. These are computed layout acceptance values, not physical-device screenshots.
- `src/ui/atomic-gameplay-overlay.mjs` and `src/ui/registered-gameplay-controls.mjs` now clamp vertical placement against CSS `safe-area-inset-top/bottom`; no production master defaults or source DEV2 assets were modified. `tests/atomic-gameplay-overlay.test.mjs` asserts the safe-area rules and anchor clamping. Core validation on implementation+inventory commit `a43706acfe79ffd3b69ccfe8f02fdabbc6e88ed8`, run 53118958676 passed; browser/Android physical interaction is separately pending.

### NEWDEV-013-S02 — Orientation-aware HUD policy
- The registered UI master now explicitly specifies portrait/landscape safe-area placement without duplicating geometry in per-screen overrides. Atomic gameplay controls clamp left/right/bottom against corresponding CSS safe-area insets and reserve the top inset. Registered camera/speed/dive controls clamp their right and vertical offsets against the same insets.
- Master diameters remain 112px lever and 76px attack; renderer caps controls at 45% of viewport container width/height, preserving responsive orientation behavior. Test and production placement IDs and storage keys are unchanged. The HUD regression test checks left/right safe-area CSS, master sizes and policy registration. Pixel hardware review remains pending.

### NEWDEV-013-S03 — Cancellation/gesture cleanup
- Atomic movement lever already dispatches a zero-strength movement vector on pointercancel/lostpointercapture, releases captured pointer, and on window blur or disposal. Added regression test for capture loss, stale pointermove and blur.
- Registered right-swipe camera control now resets its pointer state on pointercancel, lostpointercapture, window blur and disposal. Dive/hold-button controls already dispatch `{held:false}` on pointercancel, lostpointercapture, window blur and disposal. No change to test/production master placement IDs.
- Device interaction and multi-finger browser regression remain separate acceptance tasks; source CI and inventory verification required before accepting this child.

### Parallel HUD S04 and BGM S01 audit (2027-01-01)
- NEWDEV-013-S04: regression test asserts second-finger attack does not hijack joystick capture, unrelated pointerup is ignored, actual pointerup resets movement, offscreen pointerleave after capture loss resets movement, and pointercancel resets movement. Browser/real-device tests remain separate.
- NEWDEV-020-S01: source commit 8b5e61d4a1d666e6760ead6352ba95ca0b3680f3 and source instance binding blob 60692795b01a58fa507aee7b23c04e7bb5c39a43; continent ERINDOR_CONTINENT → BGM_FIELD, explicit stages ERINDOR_FIELD → BGM_FIELD, ERINDOR_COAST → BGM_COAST, ERINDOR_SNOW → BGM_SNOW. Object instance bindings empty; unassigned sectors are not mapped by guesswork. Source stage bindings are provisional, no production approval or independently verified licenses. Catalog unit test checks every explicit ID and rejects inferred stage IDs.

### NEWDEV-020-S02 and NEWDEV-029-S01 continuation
- BGM S02: `registered-actor-audio.mjs` now rejects a stage ID shadowing the continent ID, in addition to duplicate stage IDs, invalid parent IDs and unknown tracks. Explicit stage override, null-stage continent fallback and invalid-reference rejection are tested; `registered-actor-audio.json` records the policy. Source mapping remains test-only.
- Environment S01: pinned source `data/migration/dev2-erindor/source/environment-master.json`, blob b42ad7dc0aa2f95282397c24cce9de0fe676bdbc, contains procedural dynamic_sky/overcast/night and ENV_CLOUD cloud_shadow weather event. 115 star points, 20 flattened instanced cloud spheres, star daylight threshold and storm visibility are **new DEV runtime presentation adapters**, not independent DEV2 asset registrations. `dev2-world-runtime-profile.json` records source vs adapter provenance and unit tests enforce source hash and visibility; physical visual approval pending.

### Parallel source BGM day/night and environment star event regression
- NEWDEV-020-S03: pinned source `bgm-master.json` blob 7aee418bedfc402241e18b8e68e0178aaa9021c3 and `stage-bgm-bindings.json` blob 0db6fef7784ca3c1fd126937eb082232129181c4 contain only BGM_FIELD/BGM_COAST/BGM_SNOW and no source day/night override. `design/registered-actor-audio.json` explicitly preserves BGM on time changes; tests compare source IDs and stage mapping. No night BGM invented.
- NEWDEV-029-S02: existing event-driven `createDev2Environment` and `mountDev2Environment` drive star visibility from daylight/weather/background. Added regression of night → day → storm → clear → forced night → dynamic day to prevent stale visibility; source sky profile remains test-only.

### Registration pipeline phase 1: Git-diff inventory batching
- `node scripts/sync-dev-inventory.mjs --git-changed --base <known-good-SHA>` synchronizes all added/modified Git-tracked files between the chosen base and HEAD into the exact blob-hash, byte-length and history inventory. The default comparison is HEAD~1; explicit paths remain supported. Run after implementation commits, then commit inventory, then run existing inventory/core CI. This reduces repeated manual file enumeration, but does not auto-approve tests, source licenses, visual acceptance, or deployment. This is the first implemented step of the proposed shared registration/validation pipeline; schema-driven CRUD and CI aggregation remain outstanding.

## INF infrastructure phase — controlled work order (not part of 120 children)
- INF-01: inventory existing JSON masters, CRUD entrypoints, ID codec, dependency graph, CI contracts; record reusable components.
- INF-02: enforce external-design hierarchical IDs, schema and type-specific registration contracts.
- INF-03: shared create/update/delete service, immutable revisions, atomic writes and explicit reference checks.
- INF-04: graph integrity, deletion protection and impact preview before mutation.
- INF-05: Git-diff inventory synchronization, exact Git blob SHA, byte length and change history; `--git-changed --base` implementation exists, acceptance pending.
- INF-06: dependency-closure impact selection for tests and generated assets.
- INF-07: one CI batch for selected test jobs, cache reuse and SHA-bound evidence.
- INF-08: parallel non-overlapping write groups with deterministic serialization of shared inventory.
- INF-09: retry only failed jobs, preserve passing evidence and rollback failed registrations.
- INF-10: integration gate for CRUD, deletion protection, source fidelity, tests, CI and handoff.
- INF is a separate infrastructure track: no automatic promotion of the existing 120 children, 45 parents or 150 quality checks. Stage 2 starts only after INF-10 passes. Preserve old DEV, DEV2 and mannequin branches; no production release.
- CI investigation 53120329936: existing NEWDEV-020-S02 had an unmet dependency NEWDEV-005-S06, despite implementation CI passing. It was demoted from complete to pending, evidence retained as deferredEvidence. Never count a child before all dependsOn IDs are complete.

### INF-04/INF-06 shared graph primitives (implementation pending CI)
- `src/core/inventory-integrity.mjs` exports `impactedAssets(inventory,id)` for deterministic transitive reverse-dependency closure and `assertAssetDeletable(inventory,id)` to reject deletion when active dependents exist, including indirect dependents. Both fail closed for unregistered IDs. Added unit regressions for chained dependencies, independent assets, unknown IDs and deletion protection. These are reusable service primitives; integration into all CRUD UI mutation paths remains a separate acceptance condition.
- Baseline CI on cdb7166a954708832b80a36f0607a4d7ed84d48f: core run 53120543668 success, Android 53120543641 success; infrastructure work continues without production deployment.

### INF-03 immutable registry CRUD prototype
- Added `mutateInventory(inventory, operation, record)` for create/update/delete of registered assets; it returns a new snapshot and does not mutate input or write files. Creation rejects duplicate IDs and missing references. Updates require a matching version and increment it, rejecting stale revisions. Deletes mark a record deleted only after transitive dependent protection succeeds. All outputs pass `validateInventory`. Unit tests cover immutability, duplicate/missing references, guarded deletion and stale revisions.
- Not yet a complete production CRUD pipeline: atomic persistence, reverse-edge maintenance, UI binding, versioned file storage, transaction rollback and integration into all master types are pending. No claim of INF-03 completion until those gates pass.

### INF-04 reciprocal reference graph
- Added `reconcileInventoryReferences` to derive deterministic reverse references from forward dependencies; preserves source immutability and is idempotent. Regression test verifies exact reverse edges and repeat execution. Integration into registration transaction/persistence remains pending. CI baseline eb d9a7b2 (full SHA ebd9a7b28f217e169c65b93fa9dfb47f9a64108d) core 53120890433 and Android 53120890444 both successful.

### INF-03/INF-04 CRUD integration
- `mutateInventory` now invokes `reconcileInventoryReferences` before validating and returning every create/update/delete result, so reverse edges cannot remain stale after a registry mutation. Added regression test for creating a reference, moving it to a different target on update, and preserving the input snapshot. File persistence and all-master UI wiring remain pending. Baseline commit 14c15053aea058e3ac3caa93b10403c4e877ac23 passed core 53121036961 and Android 53121036968.

### INF-06 impact selection and preflight preview
- Added `impactedByPaths` for mapping changed registered repository paths to their transitive dependent asset IDs, excluding unregistered paths, and `previewInventoryMutation` for a non-mutating preflight of affected IDs and the prospective CRUD snapshot. Added regressions for transitive closure, deduplication, path validation, and preview immutability. CI baseline 27ac7b761b18c2919cd3981440519f1503bfdc44 passed core 53121199899 and Android 53121199862. Actual CI test selection integration and transaction persistence remain pending.

### INF-08 in-memory transaction batching
- Added `mutateInventoryBatch` to apply ordered CRUD mutations to an isolated snapshot with a per-step impact journal. Any failed step throws before returning a snapshot, preserving caller input. Added tests for successful chained registration and a late duplicate-ID failure. This is not disk/remote transaction atomicity: persistence, concurrency locks and rollback of external side effects remain pending. Baseline 2b05b94a7178f4eb1d22305b9e92caa52c26914b CI was running at time of this change.

### INF-03 persistence entry point
- Added `scripts/apply-inventory-mutations.mjs <operations.json>` using shared batch CRUD, dry-run by default; setting `INVENTORY_MUTATION_DRY_RUN=0` writes an atomically renamed JSON snapshot after complete in-memory validation. Failed validation leaves the original file unchanged. This is a local filesystem atomic replacement, not a cross-file or distributed transaction; concurrency locking and UI wiring remain pending. Never run write mode against a shared checkout without exclusive ownership.

### INF gate status (machine-readable)
- `design/internal/new-dev-infrastructure-ledger.json` tracks the ten INF gates independently from the 120 child tasks. INF-01 audit is complete with core CI 53121704039 and Android CI 53121703997 (both successful) against b5797851f5df91132f9fc3f9e0e58d5b6482f4c5. INF-03/04/05/06/08 have partial implementation but remain in progress; no progress credit before their end-to-end gates. INF-02/07/09/10 pending. The audit completion does not imply production CRUD or CI-selective automation is complete.

### INF-08 exclusive registry writer
- The batch persistence CLI now acquires an exclusive `.lock` directory before writing, rereads the inventory to detect stale snapshots, and releases the lock in a `finally` block. Competing writers using this CLI fail closed; uncoordinated direct writers and stale-lock recovery are not covered. INF-08 remains in progress until concurrency and failure-path CI tests pass.

### INF-08 persistence integration regression
- Added `tests/inventory-persistence.test.mjs` using a temporary isolated registry selected only with `NODE_ENV=test` and `INVENTORY_TEST_FILE`. It exercises dry-run without changes, atomic save, duplicate-ID rejection preserving previous bytes, and exclusive lock refusal. The writer now compares the exact SHA256 of the original snapshot before saving. Full CI validation is required before promoting INF-08.

### INF-08 completed (verified)
- Commit `df0a24747373eef66a71f1cec985a8f7f65b251b`: core CI `53122110961` success and Android CI `53122110976` success, including persistence regression coverage. Exclusive cooperative local writers, dry-run, SHA256 revision check, atomic rename and failed-operation rollback meet the INF-08 local write-coordination acceptance. Cross-repository distributed transaction is out of scope. Infrastructure completed 2/10; INF-03/04/05/06/07/09/10 remain independently gated.

### INF-02 canonical registry identifiers
- The shared inventory validator rejects malformed asset IDs (canonical alphanumeric tokens separated by `-` or `_`) and noncanonical relative paths (empty segments, `.`/`..`, absolute paths, backslashes, NUL). Added regression tests. CI and compatibility with the complete existing asset inventory must pass before INF-02 completion.

### INF-02 completed (verified)
- Canonical asset ID and relative path validator commit `d93f2662e7be80a4826030e3f15d85b6fbff5520` passed core CI `53122334718` and Android CI `53122334724` against existing inventory. INF completed 3/10; the remaining infrastructure gates retain their own acceptance criteria.

### INF-09 transaction rollback regression
- Added a two-step batch regression where the first create succeeds in memory but the second duplicate create fails. The persistence CLI must leave the on-disk inventory unchanged. INF-09 remains pending until CI and retry/rollback acceptance beyond this case are established.

### INF-09 bounded contention retry
- Registry CLI supports `INVENTORY_LOCK_RETRIES=0..5` (default 0), waiting 100ms, 200ms, ... on `EEXIST` only. The original inventory SHA256 is still checked after acquiring the lock, so stale snapshots are rejected rather than overwritten. Added persistent-lock exhaustion regression; combined with batch rollback tests. No automatic stale-lock deletion. CI acceptance pending.

### INF-09 completed (verified)
- Commit `fd2caed34153cd1b9a1cd08d32c9981fb40ead0a`: core CI `53122678950` and Android CI `53122678930` both succeeded. Includes rollback after a later batch operation fails, bounded cooperative lock retries and exhaustion protection. No forced stale-lock deletion. Infrastructure 4/10.

### Atomic multi-file Git commit policy (INF-05)
- Every implementation or design update and its corresponding `asset-inventory.json` hash/byte metadata must be published together in one Git tree/commit. Build blobs first, update both inventory views with exact blob SHA, create a tree based on the current branch tree, create one commit, then advance `dev-walk3d` with a non-force ref update. This prevents intermediate CI runs with stale inventory metadata. Legacy branches, DEV2, mannequin, and production remain untouched.

### INF-06 fail-closed impact test selector
- `selectImpactedTests` derives candidate test paths from registered reverse dependency closure. If changed paths are not inventoried or no mapped tests exist, it selects the full suite rather than silently skipping tests. This is an API-level building block; CI wiring and coverage remain pending.

### INF-07 CI impact report integration
- Core CI now emits a dependency-aware test impact report from the previous commit and the registry graph before running the mandatory full test suite. Unmapped paths fail closed to all registered tests. This is a safe observation step; true selective execution remains disabled until dependency coverage and full-suite fallback gates are proven.

### INF-07 shallow checkout fix
- CI run `53123662375` failed because checkout defaulted to depth 1, making `HEAD^` unavailable to the impact report. The core-tests checkout now uses `fetch-depth: 2`; the collider-cache checkout remains unchanged. Verify on a new push before completing the gate.

### INF-06 completed (verified)
- Dependency-closure test selector, unmapped-path full-suite fallback, and core CI reporting passed on commit `35b76f0586b8f92d131e06da440a407322ebb3fa` (core `53123848246`, Android `53123848228`). INF-06 is complete; INF-07 still requires selective execution gating and independent acceptance. Infrastructure 5/10.

### INF-07 selective CI execution (additive gate)
- Core CI writes a dependency-aware test list to a runner temporary file and executes it as an additional gate. Unmapped paths and empty dependency mappings fall back to the registered full test set. The existing mandatory full regression suite remains unchanged; selective execution never replaces it. CI acceptance is pending.

### INF-07 workflow YAML repair
- GitHub rejected workflow run `53124247399` before jobs started because the prior workflow edit inserted literal backslash-n sequences in the run step. Replaced those sequences with actual YAML line breaks; CI acceptance remains pending.

### INF-07 completed
- Additive selective CI execution and mandatory full regression passed on `286a12b8f03223e42654a65966dcdb582c4b9424`, core `53124410114`, Android `53124410124`. Fail-closed full-suite fallback preserved. Infrastructure 6/10.

### INF-04 active reference guard
- `assertActiveReferenceIntegrity` rejects required edges from existing active records to missing or tombstoned assets, while permitting optional edges. Existing reverse dependency deletion guard remains enforced by CRUD. Regression tests added; all-master wiring and acceptance pending.

### INF-04 integration gate
- Repository-wide inventory validator and transactional CRUD CLI now enforce active required-reference integrity in addition to schema, deletion, hash and reciprocal graph checks. The guard is executed before saving any mutation. CI acceptance pending.

### INF-04 certified; INF-05 synchronization hardening
- INF-04 certified by core CI `53125029481` and Android CI `53125029494` at `682159adaffbf6f62c732e324f4ecfa18c8a064d`; infrastructure 7/10.
- Inventory synchronization now rejects unknown CLI flags and validates/reconciles the dependency graph before persisting. CI acceptance for INF-05 remains pending.

### INF-05 synchronization hardening
- Inventory sync supports non-writing `--check`, exclusive lock, stale snapshot rejection, atomic rename and temporary file cleanup. End-to-end CI acceptance remains pending.

### INF-05 read-only rejection regression (2027-01-01)
- Added negative acceptance checks for nonexistent files and repository path traversal in `--check` mode. These checks must not modify the asset inventory.

### INF-05 CI enforcement (2027-01-01)
- Core validation now rejects a push if any added, copied, modified, renamed or type-changed file in the commit lacks synchronized Git blob SHA and byte length in `asset-inventory.json`.
- `--git-changed --check --base HEAD^` is read-only and runs after full inventory validation; no automatic commit or production deployment occurs.

### INF-05 CI gate correction
- Read-only verification compares registered Git blob SHA and byte length per changed file rather than requiring an exact serialized inventory match. Full inventory integrity validation still runs separately. This avoids false failures caused by normalization or historical metadata changes.

### INF-05 verification evidence
- Core run 53126232466 passed inventory file/hash verification, changed-file sync gate, impact tests, full regression suite and collider cache steps; Android run 53126232465 succeeded. INF-05 is accepted for repository-file synchronization only; broader registration flows remain independently gated.

### INF-03 browser CRUD persistence regression
- Confirmed `registry.html` mounts the real generic management UI with browser-backed CRUD; added fail-closed storage key validation and write-failure rollback regression. Browser localStorage is per-device, not the shared GitHub inventory, and does not constitute INF-03 completion.

### INF-10 infrastructure acceptance preflight
- CI now checks unique infrastructure IDs, completion-count consistency, per-complete-item evidence (verified commit, core and Android run IDs, asset inventory design path), protected scopes and production-deployment prohibition. Regression tests cover missing evidence, fabricated counts and deployment protection. INF-10 itself remains pending until end-to-end acceptance.

### Core CI syntax regression correction
- Fixed a literal backslash-n accidentally inserted between browser registry adapter functions; the previous core run 53126444862 failed with a module parse SyntaxError. Verification required before completion credit.

### INF-10 workflow wiring regressions
- Added checks that the acceptance preflight runs before inventory validation and the full test suite, and that duplicate IDs or protected-scope drift fail closed.

### INF-03 shared-operation UI staging
- Generic registry page supports an optional `exportSharedOperations()` adapter to expose an explicit, read-only shared-inventory mutation request. The existing local-only adapter does not implement this capability, so no false shared-write affordance is shown. Shared persistent write backend and verification remain outstanding; no INF-03 completion credit.

### INF-03 local-to-shared request staging
- Browser CRUD now journals successful local operations separately and exports an explicitly **unapplied** shared-operation draft JSON. Failed journal persistence attempts to restore the previous local snapshot; import is blocked when pending operations exist. This is a staging/export contract, NOT a GitHub shared inventory write; conversion from registry IDs to inventory asset IDs and authenticated remote application remain pending.

### CI regression correction for shared draft journal
- Fixed exported JSON trailing literal backslash-n causing JSON.parse failure; retained existing import semantics for compatibility and preserved the unapplied operation journal across local snapshot imports. Core run 53127521984 diagnosed both failures.

### INF-03 shared export UI integration tests
- Regression checks verify that optional shared operation exports remain explicitly unapplied, and local-only stores expose no shared-write affordance. No remote mutation is claimed.

### UI mock DOM CI correction
- Test-only DOM fixture now implements setAttribute for shared draft textarea accessibility metadata. Core CI run 53127890840 failed only on this missing fixture method; production page code unchanged.

### INF-03 draft journal safety limits
- Reject malformed persisted operation journals and stop local writes at 1000 pending operations rather than silently losing unshared changes. Regression tests confirm fail-closed behavior and unchanged local registry. This does not replace authenticated remote persistence.

### INF-03 browser concurrency guard
- Browser transactions now compare the initial registry snapshot against storage immediately before writing and fail on intervening edits. This reduces accidental stale overwrites; localStorage cannot provide cross-tab atomic compare-and-swap, so authenticated shared remote commits with branch leases are still required.

### INF-10 acceptance gate hardening
- CI preflight now requires the exact ten INF IDs, fixed development repository and branch, successful baseline CI evidence, and previously enforced protected-scope/evidence checks. Regression tests cover wrong target and invalid CI evidence. INF-10 remains pending until integrated acceptance is actually demonstrated.

### INF-03 explicit shared acknowledgement boundary
- Local journal clearing is now exposed only as acknowledgeSharedOperations with an exact expected operation batch; mismatch rejects without data loss. The UI does not call this automatically: a trusted shared persistence adapter must first confirm remote application. No GitHub write is performed by the browser store.

### INF-03 acknowledgement receipt gate
- Clearing a local shared-operation draft now requires an explicit development-repository/branch remote receipt, a 40-character commit SHA, applied=true, and exact pending-operation equality. The browser validates receipt shape but cannot independently authenticate its provenance; the trusted GitHub adapter must verify the commit and applied operations. No browser-side GitHub credentials are introduced.

### INF-03 shared draft to persistent CLI adapter
- The existing atomic inventory mutation CLI accepts browser `silver-reign-shared-operations` drafts, translating create/update/delete to inventory operations with strict schema and revision checks. Browser-only records lacking repository/path/dependency metadata are rejected rather than invented. Dry-run is default; explicit `INVENTORY_MUTATION_DRY_RUN=0` is required to persist, with existing lock, revision guard, and reference validation. This is a local trusted CLI bridge, not authenticated browser-to-GitHub persistence.

### Shared draft ordered-batch revision integrity
- The shared-draft CLI translator tracks created, updated and deleted records within the same batch. Subsequent operations must match the version produced by earlier steps; stale second updates abort before any disk write. Browser-only `id` is stripped from the canonical inventory record. Regression covers valid and stale two-update batches.

### Shared persistence request boundary
- Both raw CLI operation batches and browser-exported shared drafts reject more than 1000 operations. Unknown request formats and unexpected shared operation fields are rejected before any persistent write. Regression tests verify unchanged inventory after rejection. Authenticated remote commits remain pending.

### Shared deletion approval and revision check
- A browser shared draft containing deletion now requires `confirmDestructive:true` at the request envelope and an `expectedVersion` matching the current asset revision. Without either condition the persistent CLI rejects the batch without writes. Existing reverse-reference protection still applies.

### INF-03 GitHub Actions authenticated persistence route
- Data-driven core workflow now accepts optional `shared_operations_base64` on manual dispatch **only on dev-walk3d**. A valid UTF-8 JSON shared draft must include `confirmRemoteCommit:true`; deletion additionally requires `confirmDestructive:true` and matching asset revision. A dedicated job has scoped contents:write, serializes registry commits, dry-runs then atomically applies changes, validates inventory, and commits **only** `design/internal/asset-inventory.json` using the GitHub Actions token. No token is exposed to browser JavaScript. Default push/test jobs retain read-only permissions. Actual remote dispatch/commit has not yet been exercised; INF-03 remains in progress until verified.

### Shared registry pre-commit quality gate
- Before the manual GitHub Actions writer commits, it now executes the inventory validator, repository inventory coverage audit and complete data-driven test suite. The workflow's normal push jobs do not authenticate the manual write path: a successful workflow_dispatch with an approved request and resulting Git commit remains mandatory INF-03 acceptance evidence. GitHub Actions token pushes do not automatically trigger the usual push workflows.

### Automated INF-03 acceptance on development push
- Added parallel isolated shared CRUD persistence acceptance job after core-tests. It creates a temporary inventory, dry-runs a browser shared create request, persists it through the real CLI, verifies stored data, and rejects a duplicate without altering the saved inventory. This runs automatically on dev-walk3d pushes without requiring manual workflow_dispatch and without modifying production or shared repository inventory. It does **not** demonstrate an authenticated remote GitHub commit; that separate criterion remains open.

### Browser-to-inventory shared draft adapter
- Browser registry export now accepts explicit per-ID asset metadata (repository, path, dependency arrays and external-design IDs) and emits CLI-compatible create records without mutating the local draft. It also supports explicit remote/destructive approval flags. The default export remains an unapplied local draft and missing metadata is not fabricated. Actual remote commit and existing-record synchronization remain INF-03 acceptance work.

- Shared CRUD management UI now exposes explicit per-asset metadata JSON for browser-to-inventory export, validates object shape, and clears stale preview on invalid input. Export is not a remote write; INF-03 remains open.

- Shared browser draft metadata is now allowlisted to repository/path/dependency fields, rejects absolute/traversal paths and non-string dependency IDs, and cannot override the source master identity or kind. Regression tests cover rejected metadata. This is a guard, not proof of authenticated remote persistence.

- Integration regression now feeds an actual browser-store shared draft (explicit asset metadata and remote approval) into the real inventory persistence CLI against an isolated inventory. It verifies persisted ID/path, duplicate replay rollback and the unchanged pending browser journal. Authenticated GitHub remote commit remains a separate acceptance gate.

- GitHub Actions now has a push-triggered authenticated remote persistence acceptance job. After Core passes, it commits a draft-only fixture to isolated `dev-walk3d-crud-acceptance`, verifies remote Git SHA and re-reads the persisted asset; it never writes the protected `dev-walk3d` branch during this test. INF-03 remains pending successful remote evidence and production-path integration.

- Fixed isolated remote acceptance validation: draft-only records intentionally have no physical asset file, so the remote job checks inventory schema and active-reference integrity instead of invoking physical-file view validation. Full source inventory validation remains mandatory in core-tests and in authenticated real shared commits.

- Real dev-walk3d shared CRUD acceptance: registered a draft-only INF03-LIVE-ACCEPTANCE asset in the canonical GitHub inventory, with no physical file or runtime changes. Physical inventory view validator now explicitly permits only `exists:false` + `lifecycleStatus:draft` records without verified file entries; all actual files remain SHA-verified. This demonstrates authenticated GitHub persistence, but workflow-dispatch browser-origin write is still a distinct route.

## 2027-01-02 — parallel implementation wave (test branch only)

- Base: 857a897bd113a6bf0ba2f27c4fd5610b0312524d. Its Core run 53156697703 and isolated Android test package run 53156697709 both succeeded. No acceptance promotions are inferred from that older CI.
- Actor / NEWDEV-017,023–025: registered high-speed walk/run distinction, ground support sampling for down/recover, water-entry timer reset and land/water state transitions; real embedded varying bone tracks required for run. Browser regression checks displacement per physics second and actual bone signature; no claim of new approved fall/swim clips.
- Scene / NEWDEV-031,037,043: same saved 2D revision drives asynchronous next-region detail generation, atomic renderer/collider activation, safety stop before unprepared regions, instance release and registered resource reuse. Full terrain/roads remain mounted. Renderer diagnostics record real draw calls/triangles, frame time and approximate mounted asset bytes; not exact GPU or device memory.
- Components / NEWDEV-026: corrected registered procedural rock oriented bounds from actual icosahedron extrema, recipe height and per-instance scale/yaw; support-plane clamp. Registered box/cylinder component offsets use the local transform, preserving gaps between parts. Doorway regression is a synthetic registered-component unit test, not an approved building placement.
- HUD / NEWDEV-013: test-scoped registered controls, pointer cancellation and orientation, bounded narrow layout and dive button pointer ownership; real-browser helper asserts operation and release at narrow/rotated sizes. Production master values are not replaced.
- Registry / NEWDEV-033: shared CRUD transitive update impact, explicit confirmation for active consumers, protected flags cannot be silently removed, and pending operations created during async receipt verification are retained. Runtime active master migration remains necessary for full acceptance.
- Source audit: `dev2-runtime-source-candidate-audit.json` records exact pinned source tree paths and blobs. Existing river/waterfall/rock/building GLB candidates were not substituted for unregistered or unavailable runtime objects. Water audio source is fixture-only, no approved water-specific file found; blocked tasks remain explicitly recorded.
- This wave changes only the new DEV branch. Baseline 25/45 parents, 110/150 quality, 35/120 children remains until actual required CI/browser/acceptance evidence is attached. No publication, source or mannequin changes.

- First integrated wave CI 0745c56bf8c915bfddb013fa8a5c4d9d58302b65: Core 53158115482 (300/300 and inventory 327 records, zero errors), Android package 53158115523, mock 53158115498 and walk3d browser 53158115501 succeeded; P245 53158115500 failed in the new registered-gameplay attack-to-run return wait (line 55). Embedded run and skeletal-change assertions and attack start were reached; no full browser acceptance claimed. Recovery test now rearms the registered analog control in the reverse already-traversed direction following keyboard focus change, permits sufficient software-rendering wall time, requires the same run motion and active movement after attack, and logs actor diagnostics on failure.

- Second wave CI c02ee9b365832297bf3b7000b0eb086ea5b86e01: Core 53158656166, Android 53158656161 and walk3d browser 53158656170 succeeded. P245 53158656214 logged actual embedded walk 9.913728772748984 m/s and run 29.741186318246953 m/s at 0.1 simulation seconds, time-varying run bones, ratio 3.00 and attack return. Its HUD gate then failed at 320×568 (attack control obscured). This is partial real evidence, not overall P245 success. The dev navigation bar is now a single horizontally scrollable row with one derived footer clearance variable shared by the registered HUD placement. Real browser assertions check visible controls, hit-testing and no footer intersection; retry required.

- Third wave CI 6d93a0edc157eabe43cbac2fbd88ed3e1a7c3a47 succeeded in all five workflows: Core 53159321057, Android 53159320897, walk3d 53159320891, mock30 53159320882, P245 53159321002. The actual registered P245 browser log verified both narrow/landscape touch release, embedded run skeletal variation, speed ratio 3.0000000000016396, attack → run → idle and character management actual asset. Evidence file: new-dev-parallel-wave-ci-evidence.json. The live renderer reported 459 calls and 782590 triangles and approximately 65890180 mounted resource bytes; software WebGL frame times are not device performance. Real saved revision had 800 bases and 105 roads, layer3 3019 including forest and other definitions; region serial remained 0 so cross-region E2E is not marked passed.
- Accepted ten new child tasks (013-S05/S06, 017-S01–S06, 043-S02/S03), two parents (013,017), three quality items (Q046/Q047/Q062). Counters 45/120, 27/45, 113/150. Remaining 75 children intentionally not promoted. Pixel 8a, visual approval, actual registered water/river/building assets, saved revision persistence and crossing detail boundaries remain pending.

## 2027-01-02 — bounded continuation: next-region prefetch
- NEWDEV-037-S02: renderer now verifies exact saved-revision prefetch ticket, heightfield identity, focus and registered base owner set before generating visible instance buffers. All vegetation and rail placement rows must belong to the ticket's registered bases; stale tickets and foreign owners fail closed. Renderer reports the number of registered bases in its active detail region.
- Regression extends actual Eryndor registered snapshot test: prefetch a valid next region using real detail recipes and measured actual guardrail GLB bounds, build its registered collision index while the original active region is unchanged, reject stale ticket. Offline unit tests exercise altered tickets and foreign vegetation/rail owners. Real long-distance browser traversal, revision persistence and atomic release quality gates are still separate; no premature completion.

- NEWDEV-037-S02 accepted: b46972fe6d8dd02f9ccc39f5b4c3415738bbff22, Core 53160551235 (301/301), 30-screen browser 53160551253, Android 53160551216 and walk3d browser 53160551438 succeeded. REGISTERED_NEXT_REGION_PREFETCH: ERD-REGISTERED-REVISION-001, focus (4992,2432) → (5347.5,2432), 18 bases, 3964 detail instances, 3721 colliders, activeRegionUnchanged=true. P245 additional workflow 53160551318 still executing at this checkpoint; no claim of its completion. Updated 46/120 children; parents and quality counters unchanged. No publication.

## 2027-01-02 — bounded environment and neck review
- NEWDEV-029-S05/S06: actual registered gameplay WebGL scene exercises dynamic sky at noon, night and storm through its mounted environment adapter. Gate captures three distinct screenshots and verifies lighting, fog, stars, moon, precipitation and actual renderer counts. No mock render used. Mounted environment access is lifecycle-bound and removed during disposal.
- NEWDEV-044-S01: actual merged GLB head attachment is captured from front, side, back and during embedded slash; distinct SHA256 values are logged alongside existing neck skin drift and animation checks. Review images are evidence for subsequent manual inspection, not visual approval.
- Completion remains pending until Core and P245 browser CI pass and review artifact is recorded. No public release or change to protected environments.

- Accepted environment + neck capture 3 children: db1a096f9e36ec88ee71a7130b01afacbac0a863, all five workflows passed; Core 53162264993 / Android 53162264987 / 30-screen 53162265022 / walk3d 53162265015 / P245 53162265045. Artifact 18411265798. Actual CI measurements: `[{"tag":"P245_CANDIDATE_MOTION","data":{"changed":true,"neckTopDrift":3.8163916471489756e-17,"walk":"MOT-P245-DEV-WALK","attack":true,"attackMotion":"MOT-P245-DEV-SLASH-DOWN"}},{"tag":"P245_NECK_REVIEW_CAPTURE_PASS","data":[{"view":"front","sha256":"8189dffc69ca4e9ca8c94ffdc8821b7cb8a62705ff38a51452ab3679de97ccc7"},{"view":"side","sha256":"d4924a4f0c3be672d008a1704c31545a6b0dfa58882523556632d39c278b5a99"},{"view":"back","sha256":"7b3c97803d51e221aed18108e56225c981c1f198acb6511129ed00101c7ab128"},{"view":"attack","sha256":"14a15f44935ddb14b268aa6a9007a11b2e4188af6cc169b64f2325561a785807"}]},{"tag":"REGISTERED_ENVIRONMENT_REAL_PASS","data":[{"weather":"clear","daylight":1,"stars":false,"moon":false,"fogFar":2929.6,"sun":2,"ambient":2,"precipitation":false,"drawCalls":459,"triangles":782590,"name":"day","sha256":"65d8b3f17d28867df1d82cac18ecac40a40b434676fbbd91c20c62bbe847ca81"},{"weather":"clear","daylight":0,"stars":true,"moon":true,"fogFar":2929.6,"sun":1.05,"ambient":1.9,"precipitation":false,"drawCalls":460,"triangles":782590,"name":"night","sha256":"0e3190fdd3e1b491f8abe8d18a7b6b8aac4f82a92b9bfc33a438dd2a9a773873"},{"weather":"storm","daylight":1,"stars":false,"moon":false,"fogFar":1536,"sun":0.7,"ambient":0.7,"precipitation":true,"drawCalls":459,"triangles":782590,"name":"storm","sha256":"15ee7a0acd845ce8ad8490a0762c5897b96d21a1b8c3b5ad881a88c47f18548e"}]}]`. Environment parent and Q106 accepted; manual neck quality unapproved. Progress 49/120, 28/45, 114/150.

## 2027-01-02 — new parallel wave (033/S02, 023, 031)
- Grounded actor: actual merged GLB browser test samples embedded down/recover at 30 Hz, independently measuring foot/torso and every skinned vertex against deterministic L1 slope. Real actor traverses a 180m QA fall with 3-second HP threshold and retained support through down/recover. This is a QA slope, not an Eryndor traversal claim. Existing actor and rig units pass 26/26.
- Physics motion: offline GLB append from the existing DEV2 bone-keyframe candidate definitions for fall/land/swim/swim_tread/dive/drown; exact skin joint names required, existing source clips and mesh/skin/material bytes preserved. Existing model is untouched until P245 CI verifies embedded IDs, time-varying actual poses, slope integration, and full registered browser gates. Only then may CI persist the generated model/registry/report to dev-walk3d with exact hashes. Candidate/test-only, no formal visual or rights approval. Two offline format/regression tests pass.
- Guardrail LOD: exact pinned source near/mid/far GLB assets 784/608/352 triangles, measured extents within registered 0.03m tolerance, near/mid imported as test-only assets with SHA provenance and schema-level reference protection. New test-only distances 25/75m; no source-authorized tree LOD GLBs, so existing foliage recipe/placement preserved and no invented vegetation asset. One registered visual instance per saved row, path cache, release region instance buffers; collider authority remains unchanged. Local focused LOD/stream tests pass 8/8; integrated actual WebGL and detailed resource comparison still needed.
- Do not count additional tasks before CI. All previous environment and neck-capture completion evidence remains valid. Old DEV, DEV2, mannequin, production and saved 800/105/3010 counts protected.


## NEWDEV-023-S01 — actual P245 down/recover skinned vertex minima (test-only)

Actual Chromium/WebGL GLB verification in GitHub Actions run **53167662184**, job **164642286776** reached `P245_FALL_RECOVER_REAL_PASS` before the workflow later failed at an unrelated **asset-inventory hash validation** step. This is a successful *browser measurement phase*, not a claim that the entire P245 workflow passed.

- Exact registered merged P245 GLB: `assets/migration/dev2-character-audio/P245_SWORDSWOMAN_MERGED.glb`.
- Saved L1 slope QA fixture: `TEST-P245-SLOPE-QA` (not the full Erindor continent).
- Actual skinned vertex groups: **15,570 total**, **2,432 foot**, **1,236 torso**. Bone masks are derived from GLB skin weights and names.
- Down clip: **27 sampled frames** at 30 Hz; raw foot minimum world Y **0.1018507176 m**, raw torso minimum world Y **0.0698698478 m**, corrected all-vertex minimum clearance **0.1150389704 m**; maximum visual correction **0 m**.
- Recover clip: **92 sampled frames** at 30 Hz; raw foot minimum world Y **0.0755538376 m**, raw torso minimum world Y **0.0657332347 m**, corrected all-vertex minimum clearance **0.0362890680 m**; maximum visual correction **0 m**.
- The measurement checks each frame's deformed skinned vertices against the saved L1 QA surface. It is **not** a physical-device performance result or a manual visual acceptance.
- Source: `tests/p245-fall-browser.mjs`, browser log marker `P245_FALL_RECOVER_REAL_PASS`; regression coverage: `tests/registered-walk-character.test.mjs` and `tests/registered-actor-runtime.test.mjs`.


## 2027-01-02 — verified fall regression and measured WebGL comparison

- **NEWDEV-023-S05/S06:** GitHub Actions P245 development viewer run `53171140279` completed successfully. Its real GLB/Chromium log `P245_FALL_RECOVER_REAL_PASS` measured 15,570 skinned vertices (2,432 foot; 1,236 torso) over the saved QA L1 slope. Down/recover remained above support; four distinct fall/down/recover/idle PNG SHA-256 records were emitted. First fall damage at 3.1s with 0.1s simulation ticks, final HP 80. This is not a claim of real Erindor shoreline or phone hardware validation.
- **NEWDEV-031-S05 (in progress):** The same successful run logged `REGISTERED_WEBGL_SAME_SCENE_REAL_MEASURED` for revision `ERD-REGISTERED-REVISION-001`, idle, detail-region serial 0: before/after 465 actual draw calls, 807,806 triangles, 0 delta; captured frameTimeMs 0 in that sample, so no nonzero GPU/CPU frame-time improvement is claimed. `qualityVerifiedExternally=false` and no visual-quality pass is asserted. Later commits enforce identical actor phase, LOD epoch, quality signature and camera before comparing, and require a stable before/after render count. Full follow-up browser CI and image-quality acceptance remain open.
- **NEWDEV-024-S05:** Actual Erindor land-to-water-to-dive browser traversal remains open. The deterministic L1 coastline unit regression does not substitute for this requirement.

- **2027-01-02 performance measurement follow-up:** The real WebGL renderer now records `frameSampleCount` alongside average elapsed frame interval, and browser/Core tests reject zero or fractional sample counts. This improves measurement traceability; it does **not** establish frame-rate improvement, visual equivalence, or Pixel 8a performance. `NEWDEV-031-S05` remains pending until its visual-quality acceptance is independently met.

- **2027-01-02 shallow-water and drowning master safeguards (pending CI):** `terrain-dive.mjs` now clamps the surface buoyancy target to the saved L1 seabed clearance and rejects NaN/Infinity actor elevations; 200-step shallow-water physics regression added. `water-vitals.mjs` now validates registered damage/death intervals, positive stamina budget, and nonnegative drain/recovery rates before calculating drowning HP. These are supporting fixes within the open swim/dive workstream; they are not ten independently accepted ledger children, and they do not satisfy the real Erindor shoreline browser acceptance by themselves.

### 2027-01-02 integrated reconciliation and test-only preview
- Exact head `89852371073399f9c4992a933da744ec027f0fee`, run `53222073644`: 395/395 core tests; browser real saved L1 shore `REGISTERED_REAL_ERINDOR_SHORE_SWIM_DIVE_LAND_PASS`, land (1536,2304), water (1472,2304), sea -5m, terrain -7.021932m. Embedded swim/dive, surface swim_tread and land, HP100. Fall/recover browser gate also passed. The earlier open note is superseded for this scenario. 24-S05/S06 acceptance is observed; no child counter promotion until the integrated Android HTTP package gate is recorded.
- Existing artifact 18435150290 SHA256 051052867ee4805c3c7bb67758fa73458dee21a8223c55bf5a9ba07262d34b5c. Test-only viewer can use the exact decompressed model bytes with static gzip transfer (not a new model); production and final development release gates remain locked.
- Normal touch input can now start at the registered coastline via `registeredShoreStart=1` without activating the deterministic QA driver. Debug panel reads live actor position, HP, breath clock, actual Three.js triangles/draw calls and sampled FPS; its toggle does not recreate the actor. Browser regression additionally exercises continuous 25s HP threshold/30s terminal drown, terminal motion and movement/attack rejection. These new changes still require integrated CI.
- Packaging: add missing schemas to the existing viewer package, and reuse the same integrated workflow for Android HTTP test package checks (not APK, not physical device). No per-child workflow dispatch.
- Remaining 58 IDs remain unchanged, grouped by dependency in `new-dev-instant-ledger.json` under `dependencyBatchReplan`. Unapproved candidate river, waterfall, rock, building and unavailable water-SFX sources remain blocked rather than silently adopted.

### 2027-01-02 verified water batch and next independent graphics/character wave
- Integrated run 53224027813 on 433e359cfc718847a1d3b6b0aa6d0573b7c3f8d8 passed all 395 Core tests, real P245 fall/recover and real saved shoreline, Android HTTP test package (not native APK / physical Pixel). Exact actual GLB: air restored 30; 24.977777777779128s HP100; 25.011111111112466s HP99.77777777775067; at 30s HP0, drown embedded clip, movement false and attack false. Artifact 18436215000 digest e22a15d4047b7ab7f6acce56489c0a4a0fb32c6d4f0f897e7c885b75d0dcc6ed. Promoted NEWDEV-024-S05/S06 and NEWDEV-025-S01..S06 only: 70/120, parent 30/45, quality 122/150.
- Visual review of artifact 18434097824 front/side/back/full/attack: long exposed neck and visible collar gap; do NOT pass NEWDEV-044-S02. New test-only candidate using exact collar/skin vertices reduces measured gap from 57.34mm to 27.00mm, lowers head 30.34mm while preserving source eye-separation scale. Local actual Blender merge structure passed 71 source clips, 960 bridge vertices, exact rim error 0, 15mm collar overlap. Candidate SHA256 01e93127cb0a9ffb2818c22a573220c5c050652dd5d09318b1ed9eb6b19b5c62 before optimization, not registered/deployed until CI and visual evidence.
- LOD instrumentation renders the exact same camera/scene/actor/collision with all-near terrain rails then registered distance-based levels, restores original LOD, records real calls/triangles/collider count and placement conservation. Visual quality remains a separate requirement; local focused 10/10 tests passed. These changes are one independent graphics and character CI wave, not a repeated per-child workflow.

### 2027-01-02 — integrated graphics/character quality evidence and next saved-base batch
- Integrated run 53224819536 (fcee079a30ab6e4299557cda27fa8273681bfeb8) succeeded: 395/395 Core, actual P245 neck/skin structure and real Erindor swim/dive/land/drowning, Android HTTP package. The generated test-only model was persisted to dev-walk3d by CI at 8949705036245ef393d0cca568c0b97769cc8c1b. Neck gap 0.02699995m, exact head rim contact and 71 source clips; visual seam and animation review and physical-device validation are still mandatory. No formal placement approval.
- Actual same-camera rail LOD comparison: 870 near instances before; 24 near / 58 mid / 788 far after. Triangles 1,158,430 → 807,806 (-350,624; 30.27%), draw calls 459 → 465, colliders 2,518 unchanged. Visual quality flag false; no 031/S05 or S06 promotion until remaining quality evidence.
- Registered development saved-map storage now uses a compact delta keyed by exact immutable source revision, with quota/other-tab conflict rejection before committing state. Actual 800-cell Erindor save, reload and derived 3D plan retain 105 roads and 3019 vegetation placement rows. Storage is device-local, not a server database or production sync.
- Base collider replacement validates all rows in isolation before removing prior solids, preserves canonical component IDs across edits, and rolls back on invalid/duplicate components. This does not activate missing/unapproved building or rock assets. Local combined focused tests 24/24. Next integrated CI must validate these changes; ledger stays 70/120.

### 2027-01-02 — isolated nature asset migration and actual same-frame visual evidence
- Previous save/collider batch integrated run 53225699108 succeeded. No dependent child promotion: registered buildings/rock remain prerequisites.
- Actual DEV2 river, waterfall and alternate rock: all nine near/mid/far GLBs from the pinned source commit fetched in isolation, verified both source Git blob SHA and manifest SHA256, byte length, GLB header, embedded resources and triangle counts. Near counts 16384/21248/3968 respectively. All nine have zero embedded animations; do not infer a registered water motion. Source manifests declare CC0 but visual approval false. Separate CI artifact only, never included in the live test viewer or master placements. Building and water SFX remain blocked.
- Rail LOD QA-only same-frame renderer readback records all-near and distance-adaptive actual PNGs with pixel differences and SHA256. This is an evidence capture, not automatic subjective quality approval. Normal gameplay does not read the canvas.

### Verified LOD wave — CI 53226616507
The exact same-frame artifact 18435853037 was SHA-256 verified and both 589x1309 images reviewed side by side. Identical rail placement and no discernible silhouette/overall-scene loss at sampled distance. Mean absolute RGB difference 0.00216558/255; changed pixel fraction 0.000007782. Triangles 1,158,430 → 807,806, 870 rails and 2,518 colliders preserved; draw calls 459 → 465. Core 399/399 and Android HTTP gate successful. NEWDEV-031-S05/S06 accepted with scoped visual comparison; no general art or Pixel quality approval. Child ledger 72/120, parent 31/45, quality 125/150.

### Actual registered rock and original water SFX wave
- Exported existing registered ERD_FIELD_ROCK_INSTANCED_V1 procedural IcosahedronGeometry at pinned Three r170 to an exact 20-triangle GLB (not the unrelated nature candidate). Actual renderer now loads the registered GLB, checks byte length/SHA256/geometry bounds, and reuses its mesh and material in the existing instance and placement pipeline. Existing OBB collision dimensions preserve exact registered geometry extrema across rotation/scale; conservative OBB volume 0.88737875 m³ vs actual GLB volume 0.45702518 m³, bottom clamped at ground. Test-only; not photoreal or formal visual approval.
- No eligible water-specific DEV2 audio file exists in the pinned audit. As a separate New DEV original asset path (not claimed as DEV2 migration), three deterministic filtered-noise non-musical OGG water effects were generated and fully decoded, registered by exact hashes, connected to enter/surface/exit/swim/tread/dive and actual movement-driven strokes. Existing source BGM/land audio retained; source watermark/identity not forged. Browser regression uses real HTMLMediaElement.play resolution after a physical gesture. Source-specific 021-S03/S04 remain open until source requirement is resolved; original SFX awaiting audition and integrated CI.

### Isolated building and nature flow wave (await integrated CI)
- Separate original New DEV building GLB: seven identifiable component meshes (four wall sides split at doorway, lintel and roof), actual GLB accessor extents match registry. Common base collider builder uses component IDs, exact local offset/height/extent; doorway traversable, front/back walls stop movement, translated+rotated+scaled entrance/wall remain correct. Original, not misrepresented as old DEV2 building; no Erindor placement or formal approval.
- Two exact source nature review GLBs across near/mid/far registered under isolated New DEV review IDs. Pinned source fixture action FLOW_WATER_TEST/STOP_WATER_TEST was a UV offset specification with runtimeEnabled=false; separate New DEV event/program IDs animate the actual WaterOpticalSurface normal texture only, cloned per instance, and stop/restart through common dispatcher. SHA256/byte validation, exact isolated asset scope, explicit no formal placement. Desktop browser gate added for six real LODs. Local system Chromium binary missing; CI real WebGL verification required. No candidate binaries included in the normal viewer package.

- CI 53228071004: actual registered rock GLB rendered (800 bases, 2518 colliders; 807806 triangles), main gameplay and rail A/B passed. Shoreline check failed before stepping: the isolated clock deliberately suspends normal frame updates, leaving the asynchronous media unlock dataset stale. Publish the real media promise result independently of the physics clock; no bypass or synthetic sound. Retry bundled with building/nature gate; no deployment or child promotion from failed run.

### 2027-01-02 — bulk seam repair and approved development test asset adoption

- Previous integrated CI 53253775097 (46a35b7be05cc9f5b8f99c0f26ce7dc117a65b40): 408/408 core tests, actual actor and PBR rendering, exact registered rock GLB bounds/collider audit (2,468 instances, max ground-clamped collider error 0.01447083m), water Audio.play promises for splash/stroke/dive, six isolated nature LOD flow checks, building opening/wall sweep, Android HTTP package and development Pages deploy. The earlier 53253761608 inventory mismatch is superseded by this successful descendant. Formal art and physical Pixel 8a gates stay open.
- User approved adoption of original New DEV water noises/building and exact pinned CC0-declared river/waterfall candidates for development verification only; no formal release or old DEV change. Amended only source-specific acceptance to reflect unavailable source/approved replacement; accepted 021-S03/S04 and 026-S02 from verified prior evidence. Progress 76/120 pending new integrated CI.
- New saved L1/L2 seam policy TERRAIN-SAVED-GRID-SEAM-PBR-V1: same global collision heightfield and NE/SW triangles, global shared normals and world-meter UV; adjacent registered PBR base-color/normal/roughness blended at shared vertices (up to four material IDs). No saved height, placement, source geography or texture asset is overwritten; 102,400 terrain triangles, 51,681 shared grid vertices, 5,629 mixed triangles and 12 batches measured in actual local WebGL. Current transition is one 32m grid interval on either side. Mitered street cross-sections share join positions and cap extension, preserving saved centerlines and road width outside joins.
- Adopted assets: exact six river/waterfall LOD GLBs with source Git blob/SHA256 provenance, original registered seven-component building, original six-second loop water ambience with full decode. The registry exposes master/asset/action/event/program/audio IDs; only explicit saved L3 placements are rendered, transformed, streamed and collided. No new placement in the canonical Erindor source. Nature uses actual registered materials and UV flow, no fabricated embedded skeletal clips or physical river-water depth. Within the active region ambience is distance-attenuated, unlock-gated and stopped/released on leaving. Actual local Chromium test saved three placements, rendered the six LOD source families at near level, measured seven live building component IDs, observed both flowing offsets and real loop playback, and confirmed out-of-range stop. The prior isolated LOD CI covers all six individual models; new integrated CI must pass.
- Common gameplay master resolution reads saved CRUD action, motion, event, program and audio references and refuses unverified source paths/IDs. Registered actor audio dispatch includes transition and physical footstep/stroke events. A declared exact predecessor browser storage key is migrated only when the new scope has no data, validating the entire prior delta against the new registry and retaining the old bytes.
- CI source and inventory are committed atomically, preventing stale blob SHA caused by separate source/ledger commits. A superseded generated artifact never overwrites a newer branch; deployment verifies artifact SHA against current dev-walk3d. Quality tests still execute. Local full gameplay attempt reached real terrain seam and rail checks but locator screenshot stability timed out under headless software WebGL; capture now uses the actual WebGL backbuffer as existing rail A/B evidence, with DOM precipitation separately asserted. New full CI still required.
- The physical Pixel 8a, neck and all-animation visual checks, and final development acceptance cannot be inferred from local/CI automated tests. No formal placement or production deployment.
- Follow-up local real P245 fall probe: embedded fall and land states, grounded recovery, actual saved-terrain walking distance 32.000000000025466m; browser Audio.play resolved forest BGM, kenney_impact_impactSoft_medium_000 and kenney_impact_footstep_grass_000. Original water and ambience OGG full-decode all successful; final local core 415/415. Update of 021-S05/S06 and downstream children awaits new integrated CI, not pre-counted.
- Run 53256295192 failed only after all 415 core tests passed: ffmpeg was absent on the runner. Commit 97e0ff032a1d51da013891ab5688732587b1f0c5 installs the decoder only when absent. Run 53256627065 confirmed decoder setup and full core/audio gate, then failed at the stale browser assertion expecting 36 object records despite three approved additions. The browser now checks every ID from the loaded registered catalog, including the approved test props, rather than a fixed pre-adoption count. The full 30-route local browser suite passed with the new check.
- Local real main gameplay browser regression passed through saved terrain seams, environment, HUD, motion speeds, actual water sound playback, shoreline swim/dive/land, and land sound playback. Local registered-delta reload restored a moved/rotated/scaled seven-component building with zero old-location component rows, and isolated a separate storage scope. The new permanent master-rebind browser gate changes walk's audio asset to a *different* verified asset, reloads the app, and drives the real registered GLB walking 32m; Audio.play actually resolved the newly registered sound and not the old one. This test temporarily uses an existing distinct effect only inside its isolated browser context; default footstep remains unchanged.
- Long-region test drove the real actor 1,920m through six region swaps, with unchanged registered revision and no teleport or unsafe unloaded boundary. It encountered no obstacles on this chosen route: this proves streaming continuity, not collision with a rock or rail, physical Pixel performance, or a visual quality acceptance. Add the browser gate for continuous registered streaming without overstating those remaining checks.
- Integrated CI 53257127192 on 0cb93c4e0b2f521ceddf77e1ad156718d9ddb263 succeeded, including development-only Pages deployment. Evidence: 415/415 core; recorded 800/105/3010; registered terrain 102400 triangles, 5629 blended, 51681 shared grid vertices; all 30 routes; actual registered water/land/attack play, seven live building component IDs with entrance/wall regression, two real flowing nature GLBs with proximity audio, changed saved runtime binding reproduced after reload, and 1920m across six region swaps. Local isolated actor collision approach also measured 80 rock contacts with 79 stopped steps and 86 rail contacts with 81 stopped steps without passage through the obstacle. These local contact observations are supplemental and do not replace the remaining full region integration acceptance.
- Promoted NEWDEV-021,026,030,033,038 remaining child tasks (22) with exact integration CI evidence: 98/120 children, 36/45 parents, 137/150 quality. Remaining: NEWDEV-035-S03–06 incremental derivation/persistence/real relocation integration; NEWDEV-037-S03–06 (region implementation and 1920m browser evidence exist but dependent saved revision gates and full cross-region collision/resource acceptance remain); NEWDEV-043-S04–06 actual long-duration resource and physical Pixel 8a; NEWDEV-044-S02–06 manual visual and final quality; NEWDEV-045-S01–06 final gated development delivery. Current development preview is not final release. No old DEV/DEV2/mannequin/main changes, no production deployment. River/waterfall are visual flow and proximity sound, not inland physical water volume.

### 2027-01-02 — saved-region incremental collider + streaming resource verification
- NEWDEV-035: The 2D Save event preserves the signed canonical snapshot then prepares the selected registered detail region. Each derived base record in IndexedDB is keyed by scope/base and a SHA-256 of exact collision policy, material IDs, cell definition, managed recipe/instance positions, rotations, scales, registered rail geometry and bounds. Cache payload integrity and declarations are revalidated; the live index always starts empty for the current revision. Missing/deleted/moved objects cannot re-enter the new index. If cache is unavailable, rebuild from 2D and registered inputs. Actual rail asset bytes are validated against the registry Git blob/SHA and accessor bounds are compared to live measured geometry. Other regions are prepared lazily while moving.
- The existing registered test delta journal previously stored each complete world snapshot and hit browser storage quota on the second 2D save. New revision writes store independent patches against the exact signed immutable source key, reconstructing full snapshots with order preserved; legacy full snapshots remain readable. Mismatched patch source keys fail closed, same-tab concurrency and storage failures remain transactional. No original DEV2 asset, coordinates, or history is discarded; no server synchronization or production storage is introduced.
- NEWDEV-037/043: active and ready streamed regions retain a shared collision/render revision and a maximum two live regions. Removed region groups free per-instance buffers/props and record actual creation/release counts. The registered debug event exports the recent 500ms-interval live renderer/actor resource timeline, region lifecycle, package SHA when deployed, and browser device hint as an explicitly unreviewed JSON. Resource bytes are mounted geometry/texture estimates, not exact GPU/Android memory; user-device and subjective visual acceptance remain mandatory.
- Local full automated tests: 418/418 pass, including real source collider derivation, exact rail bytes, compact revision/legacy read, corruption rejection and no reuse of changed colliders. Real browser and integrated CI evidence is recorded separately; no child count pre-promotion.
- Local real 2D save/reload: first 15 bases generated; moving the registered building between two bases with rotation π/2 and scale 2 regenerated only those two, reused 13; new and old wall probes confirmed the old collision absent and new wall contact present, full reload reused all 15. Local real long traversal 1932.7m, 71.23 simulation seconds/90.81 wall seconds, six swaps, actual rock and rail contact before and after streamed boundaries, no teleport; max two live region resources and the debug JSON download succeeded. The attempted reverse route hit a registered steep terrain ascent; continued one-way route used real permitted motion, not coordinate injection. Per-frame samples provide real p50/p95 frame-time summaries for subsequent physical-device review. Integrated CI remains pending.
