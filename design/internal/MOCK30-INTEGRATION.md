# 30-screen integration (design checkpoint)

Baseline: d013aace4b2bcf80a694b7d4b4d94803f3098944

- Exact 30 approval sources: six inline approvedVisualSpec entries, 22 approved files, and two approved proposal files. The original source documents were not edited.
- `design/screen-integration-30.json` is the candidate roster and complete legacy crosswalk; `design/navigation-30.json` and `design/internal/screen-master-30.json` are candidate navigation and internal controls. Old 28-screen files are retained for historical trace and compatibility; their new pointer explicitly identifies the candidate 30 source.
- `design/internal/stage-map-contract-30.json` and `schemas/mock30-map-data.schema.json` define test-only master/placement ownership, shared canonical 2D pipeline and reference/deletion guards. Stage nesting remains undecided and is not implemented.
- Gate is blocked: eight approved menu cards must remain; extra navigation requires user decision; consolidation of detail/edit into screen states approved by user. Program candidates, draft controls and proposed routes are not evidence of working software. No runtime, Pages, production or mannequin changes.
- Run `node --test tests/mock30-design-integration.test.mjs` to check inventory, ID references, dependency acyclicity, and whether the gate correctly blocks unresolved design. A passing checkpoint test is NOT a passing implementation gate.
