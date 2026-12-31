import test from "node:test";
import assert from "node:assert/strict";
import { saveStage, derive3D, validateStage } from "./stage-core.mjs";
const masters = { terrain: { "T-GRASS": { id: "T-GRASS" } }, object: { "O-TREE": { qualityStatus: "approved" } } };
const base = () => ({ schemaVersion: 1, stageId: "STAGE-DEMO", revision: 0,
  cells: [{ x: 0, z: 0, baseId: "T-GRASS" }],
  placements: [{ instanceId: "I-1", objectId: "O-TREE", x: 2, z: 3, rotation: 0, elevation: 0 }] });
test("saved revision alone produces deterministic derived scene", () => {
  const draft = base(), saved = saveStage(draft, null, masters);
  assert.equal(saved.revision, 1);
  draft.placements[0].x = 999;
  assert.equal(derive3D(saved, masters).objects[0].transform.x, 2);
  assert.deepEqual(derive3D(saved, masters), derive3D(saved, masters));
});
test("unknown and unapproved masters rejected", () => {
  const a = base(); a.placements[0].objectId = "UNKNOWN";
  assert.throws(() => validateStage(a, masters), { code: "MAP2D-ERR-UNREGISTERED" });
  const b = base(); b.cells[0].baseId = "UNKNOWN";
  assert.throws(() => validateStage(b, masters), { code: "MAP2D-ERR-UNREGISTERED" });
});
test("invalid and duplicate instances rejected", () => {
  const a = base(); a.placements[0].x = Infinity;
  assert.throws(() => validateStage(a, masters), { code: "MAP2D-ERR-INVALID" });
  const b = base(); b.placements.push({ ...b.placements[0] });
  assert.throws(() => validateStage(b, masters), { code: "MAP2D-ERR-INVALID" });
});
test("revision conflict and unsaved 3D rejected", () => {
  const saved = saveStage(base(), null, masters);
  assert.throws(() => saveStage(base(), saved, masters), { code: "MAP2D-ERR-CONFLICT" });
  assert.throws(() => derive3D(null, masters), { code: "MAP3D-ERR-NOSAVE" });
  assert.throws(() => derive3D(base(), masters), { code: "MAP3D-ERR-NOSAVE" });
});
