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
