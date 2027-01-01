# 30-screen isolated development mock

Serve repository root and open `mock30/index.html`. Consumes the approved 30-screen roster, component master, schema, presentation data and test-only fixtures. Each screen has its own view (world/continent placement, 2D map, 3D mock HUD, object tree, room plan, waveform, actions, materials, references, jobs and release gates). No actual GLB, audio, engine, inference, generation, Actions run, or production release. Local storage is `silver-reign:mock30:test:v1`. Do not dispatch the existing repository Pages workflow to publish this mock; use an isolated owner-only developer preview after acceptance.

Tests: `node --test tests/mock30-runtime.test.mjs tests/mock30-design-integration.test.mjs` and `tests/mock30-browser.e2e.mjs`.
