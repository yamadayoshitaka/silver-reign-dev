# 30-screen integrated mock design

- Approved sources: 30; prior 28-screen IDs retained as aliases/states. User approved the old detail/edit screen integration, then instructed continuation after the eight-card plus management-tools launcher proposal.
- Canonical new design: screen-integration-30.json; navigation-30.json; internal/screen-master-30.json; internal/mock30-component-master.json; schemas/mock30-registry.schema.json; internal/stage-map-contract-30.json.
- 394 controls including schema fields, 394 events, 451 design functions, 16 planned program contracts. Legacy 87 external and 77 internal contracts semantically mapped, not actual implementations. All storage test-only; existing 28 definitions remain for compatibility, not new mock rendering.
- Continental and stage 2D editors and instance management share one scope-qualified draft placement store and immutable complete 2D saved revision snapshots; 3D reads the selected saved snapshot only. The preceding mock30-map-data schema is retained as a historical draft, not a competing executable schema. Stage master vs stage instance and building rooms vs interior object instance remain separate. Nested stages not enabled.
- 3D, motion, audio, generation, optimization, job and release operations are labeled simulated; release is disabled. No production publication or actual engine changes.
- Design gate requires passing local and same-commit CI before mock code. Current mock gate remains closed until evidence is confirmed.
