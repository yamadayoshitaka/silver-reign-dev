# Isolated 30-screen mock foundation

Entry: mock30/index.html served from repository root. Uses approved 30-screen master, test-only fixture records, existing registry CRUD and event dispatcher. Run node --test tests/mock30-runtime.test.mjs tests/mock30-design-integration.test.mjs. Browser CI: tests/mock30-browser.e2e.mjs. No actual GLB, audio, engine, jobs, optimization or publishing. No production data; localStorage key silver-reign:mock30:test:v1. This is a foundation requiring screen-by-screen acceptance before release.
