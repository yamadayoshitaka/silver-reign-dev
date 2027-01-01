import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planMigrationDelta} from '../scripts/import-dev2-delta.mjs';
const contract=JSON.parse(readFileSync(new URL('../design/internal/dev2-migration-candidates.json',import.meta.url))).importContract;
const base={sourceCommitSha:'a'.repeat(40),sourceBlobSha:'b'.repeat(40),sourcePath:'dev2/objects/sample.glb',localPath:'assets/migration/dev2-character-audio/sample.glb',localSha256:'c'.repeat(64),format:'glb'};
test('DEV2 pinned import rerun is deterministic and skips unchanged bytes',()=>{
 const first=planMigrationDelta([base],[base],contract);
 assert.deepEqual(first,planMigrationDelta([base],[base],contract));
 assert.equal(first[0].action,'skip');
 assert.equal(first[0].placementAllowed,false);
});
test('changed or missing migration asset requires review',()=>{
 assert.equal(planMigrationDelta([{...base,sourceBlobSha:'d'.repeat(40)}],[base],contract)[0].action,'review');
 assert.equal(planMigrationDelta([base],[],contract)[0].action,'review');
});
test('referenced deletion is blocked; other deletion requires approval',()=>{
 assert.equal(planMigrationDelta([],[base],contract,{referencedPaths:[base.localPath]})[0].action,'blocked-delete');
 assert.equal(planMigrationDelta([],[base],contract)[0].action,'delete-candidate');
 assert.equal(planMigrationDelta([],[base],contract)[0].placementAllowed,false);
});
