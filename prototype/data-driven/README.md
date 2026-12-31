# Data-driven stage contract prototype (unapproved)
External design references: design/map2d.json, design/map3d.json, design/objects.json.
This isolated Node.js prototype does not change mock/index.html, game runtime, or design approval.
- Registered terrain and quality-approved object IDs only.
- Draft changes do not mutate saved revision; derive3D reads saved snapshots only.
- saveStage returns a revision-incremented snapshot, **not durable persistence**.
- derive3D emits deterministic scene descriptors, **not WebGL meshes or GLB**.
- No direct 3D placement/editing API.
- Run: node --test prototype/data-driven/stage-core.test.mjs
- Pending: master version resolution, transactional backend storage, renderer, real browser/device testing and user approval.
