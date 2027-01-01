# Erindor / P245 migration — 2027-01-01

Development branch only, no production or site publication. The 30 approved screen roster, component masters, transitions, program IDs and schemas are not changed.

- Source commit DEV2: 8b5e61d4a1d666e6760ead6352ba95ca0b3680f3. The four archived files in data/migration/dev2-erindor match the corresponding source Git blobs.
- Source object registry: data/migration/dev2-erindor/source/object-registry.json (byte-preserved). object-audit.json records source tree metadata for all 35 entries, including unplaced entries. Zero approved; unresolved path references remain candidates. This is a metadata audit, not visual, binary or license acceptance.
- src/core/erindor-candidate-catalog.mjs projects source IDs into the existing test-only mock registry. New L1 base references the existing new runtime base master. 800 L1, 800 L2, 3019 L3 = 4619 display records; forest 3010; 105 roads and 86 junctions retained separately; 35 story points/13 routes retained in original coordinates. Grid positions are sector indices only and must not be consumed as world-meter transforms. Full UV regions, seeds, source shared vertex grid and exact road geometry remain in the archived source. No provisional source asset is formally placed.
- Mock default reads the real candidate data in reference-only mode. Synthetic fixtures remain isolated via ?data=fixture (existing test storage). No edits to canonical geography, no automatic admission, no 2D editor → real 3D claim; independent existing L1 walk preview remains separately accessible. Existing approved UI layout maintained; the 40x20 grid scrolls within the existing preview region.
- BGM_FIELD maps to ERINDOR_CONTINENT, and the three source BGM asset paths/hashes are registered as candidate/test metadata only. Existing test continent BGM adapter unchanged.
- P245: assets/migration/dev2-character-audio/commander-female_P245_ACTION_REVIEW.glb, 36,392,452 bytes, SHA 13e3cd3b1ee2a1785ff9c888a0266d4a646bfb37, source manifest identifies head-only, 26 meshes, 0 skins, 20 facial morph clips. R53 inspection body assets/migration/dev2-character-audio/dev2-inspection-body.glb, 23,987,968 bytes, SHA a7be1ba9c0f8f9f20e2a1d6bccb0d94206257520, separate rejected test body with 51 clips. Do not admit either as a playable P245. No docked model has been verified. Binary connector returned Transport closed for the large head GLB. Existing binary files are untouched.
- Local test: tests/erindor-candidate-catalog.test.mjs; existing tests/dev2-erindor-import.test.mjs. Remote CI required for full binary audit and browser acceptance. No development preview redeployment before the user's quality gate.

## Work ledger
1. GitHub heads and prior CI verified (53096417983).
2. Pinned geography and 35 registered object metadata audited; geometry source hashes match. Actual material quality, missing file resolution, rights and device checks pending.
3. Head and body source paths identified; completed docking not verified.
4. Candidate projection and source ID/reference validation implemented; actual runtime master admission pending.
5. Existing L1 reconstruction tested; unchanged.
6. L2/L3/road/forest source definitions projected, runtime rendering not admitted.
7–8. P245 docking/rig/action/SE and formal registration pending; BGM metadata only.
9. 30-screen mock source updated with read-only real geography/catalog; remote browser CI pending.
10. Existing L1 numerical walk regression only; real edited 2D→3D and P245 walk pending.
11–12. Local tests and internal ledger; remote CI pending.
13. NOT published.

## CI evidence and docking experiment
- Data catalog commit 1039a8d0f4ea950d9b30cf7602aed54c07a99945: core 53098518324, 30-screen browser 53098518385, walk3d browser 53098518406, Android test package 53098518443 all successful.
- GLB diagnostic commit fd4008fb957e673007a28fd9713bed1b00f8b153: core CI 53098632998, job 164426285630 succeeded; source head 26 meshes, actual R53 head/neck joints and 51 clips observed. Diagnostic only.
- Candidate generation: scripts/build-p245-docking-candidate.py and design/p245-docking-candidate.json. Preserves the exact input binaries, existing body clips, and P245 face morphs; attaches to verified head joint with measured eyeball alignment and a retained original neck triangle subset. Candidate artifact only, no runtime or formal registration. Neck seam, rigid hair movement, device performance and rights remain unverified. The isolated workflow has read-only contents permissions and no deployment job.

- Candidate initial CI 53098908780 failed because obsolete R53 face morph channels targeted removed meshes. Fix commit 52e27c40cc2865afe140fd23dc3b1ad5786fd25f: generation CI 53098996205, core CI 53098996145, Android test package CI 53098996149 succeeded. Artifact 18385381388, P245_DOCKED_CANDIDATE.glb, SHA256 ebd53de25eefb179f4dc45bb1f647196387f508aa9c972382def81078bfabc0b, 60,370,068 bytes, 51 body clips and 20 facial morph clips, 357 obsolete R53 face-only weight channels removed, 493 retained neck triangles. Archive expires 2027-01-08. Candidate manifest: data/migration/dev2-character-audio/p245-docking-candidate-manifest.json. Candidate-only character and asset ID in the mock; no local registered runtime GLB or rig/action assignments, no claim of complete docking acceptance. Visual result and Android candidate playback are unverified.

- Candidate catalog commit 9f3dd2ead490c6d612830c89907f4ee4a21d164a: core 53099194519, Android test package 53099194541, 30-screen browser 53099194544, walk3d browser 53099194570 all successful.
- Candidate render/walk commit 6742c7948b35adcec872c42d692c5b083955d6c4: core 53099404463, Android test package 53099404484, existing walk3d browser 53099404422, candidate render/walk 53099404536 all successful. Job 164428743922 confirmed actual GLTFLoader/WebGL render; 26 P245 children parented to the animated head joint; idle/walk/slash_down actual clip switches; head world matrix changed; grounded movement on the actual imported Erindor terrain. Render screenshots artifact 18385667481 (expires 2027-01-08). Measured candidate rendering: 695,785 triangles, 435 draw calls, 60,370,068-byte GLB. Optimization, seam visual acceptance, licensing, durable asset storage and formal rig/motion/SE/collider/admission are still pending. No mobile candidate acceptance and no deployment.
