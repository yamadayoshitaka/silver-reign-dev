// EX-01-MAP2D-EDIT / EX-01-MAP3D-PREVIEW: external-design prototype only.
// No game renderer, server persistence, or direct 3D placement.
export class StageDataError extends Error {
  constructor(code, message) { super(message); this.name = "StageDataError"; this.code = code; }
}
const fail = (code, message) => { throw new StageDataError(code, message); };
const finite = n => typeof n === "number" && Number.isFinite(n);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export function validateStage(stage, masters) {
  if (!stage || typeof stage !== "object" || !masters || typeof masters !== "object")
    fail("MAP2D-ERR-INVALID", "stage and masters required");
  if (stage.schemaVersion !== 1 || typeof stage.stageId !== "string" || !stage.stageId.trim()
      || !Number.isSafeInteger(stage.revision) || stage.revision < 0
      || !Array.isArray(stage.cells) || !Array.isArray(stage.placements))
    fail("MAP2D-ERR-INVALID", "invalid stage contract");
  const ids = new Set();
  const cells = new Set();
  for (const cell of stage.cells) {
    if (!cell || !finite(cell.x) || !finite(cell.z) || typeof cell.baseId !== "string")
      fail("MAP2D-ERR-INVALID", "invalid cell");
    const cellKey = JSON.stringify([cell.x, cell.z]);
    if (cells.has(cellKey)) fail("MAP2D-ERR-INVALID", "duplicate terrain cell");
    cells.add(cellKey);
    if (!own(masters.terrain ?? {}, cell.baseId))
      fail("MAP2D-ERR-UNREGISTERED", "unknown terrain master: " + cell.baseId);
  }
  for (const p of stage.placements) {
    if (!p || typeof p.instanceId !== "string" || !p.instanceId.trim()
        || typeof p.objectId !== "string" || !finite(p.x) || !finite(p.z)
        || !finite(p.rotation) || !finite(p.elevation) || ids.has(p.instanceId))
      fail("MAP2D-ERR-INVALID", "invalid or duplicate placement");
    ids.add(p.instanceId);
    const master = (masters.object ?? {})[p.objectId];
    if (!own(masters.object ?? {}, p.objectId) || !master || master.qualityStatus !== "approved")
      fail("MAP2D-ERR-UNREGISTERED", "object absent or not quality-approved: " + p.objectId);
  }
  return true;
}
const clone = x => JSON.parse(JSON.stringify(x));
export function saveStage(draft, previous, masters) {
  validateStage(draft, masters);
  if (previous) {
    validateStage(previous, masters);
    if (previous.stageId !== draft.stageId || previous.revision !== draft.revision)
      fail("MAP2D-ERR-CONFLICT", "revision conflict");
  } else if (draft.revision !== 0) {
    fail("MAP2D-ERR-CONFLICT", "new stage must start at revision zero");
  }
  const saved = clone(draft);
  saved.revision += 1;
  return saved; // Caller owns durable atomic persistence; no false persistence claim.
}
export function derive3D(saved, masters) {
  if (!saved) fail("MAP3D-ERR-NOSAVE", "saved 2D stage required");
  validateStage(saved, masters);
  if (saved.revision < 1) fail("MAP3D-ERR-NOSAVE", "unsaved revision");
  return {
    stageId: saved.stageId, sourceRevision: saved.revision,
    terrain: saved.cells.map(c => ({ x: c.x, z: c.z, masterId: c.baseId })),
    objects: saved.placements.map(p => ({
      instanceId: p.instanceId, masterId: p.objectId,
      transform: { x: p.x, z: p.z, rotation: p.rotation, elevation: p.elevation }
    }))
  };
}
