# Concrete registry record and instance design (draft)
This document is an internal *data object* contract, not a claim of existing game assets.

## Actual files
- `schemas/registry-record.schema.json`: JSON schema of a master or placed instance.
- `src/core/registry-crud.mjs`: generic CRUD operations, reference integrity, deletion plan.
- `src/core/registry-store.mjs`: Node JSON file persistence, process-local serialized writes.
- `tests/registry-lifecycle.test.mjs`: temporary-file CRUD integration test; test fixtures are not production masters.

## Logical records and references
| Record type | Concrete fields | Reference target |
|---|---|---|
| geometry | id, assetPath, version | actual GLB path (file must be verified separately) |
| material | id, name, version | textures by targetId |
| object | id, name, version, references | geometry/material/action masters |
| stage-instance | id, stageId, masterId, masterVersion, transform, references | object master |
| assembly-part | id, references, transform | assembly master / component master |

Example only: `INST-TREE-001` points to `OBJ-TREE` via `references[].targetId`, with `masterId=OBJ-TREE`. Changing an instance transform must not mutate the object master.

## Deletion contract
A referenced master requires a dependency plan: detach optional reference, rebind to a valid replacement, or delete selected dependents. Required references must never dangle. Cascades require graph validation; protected assets remain protected. A stage-instance deletion never implies master deletion. ID tombstones prevent reuse.

## Known limits
- JSON store is currently safe for serialized writes only **within one process**; cross-process locking / CAS persistence remains outstanding.
- No actual GLB, texture or stage save revision is claimed by this contract.
- Schema validation is not yet wired into the CRUD transaction, and this document does not count DD-03 or DD-04 complete.
