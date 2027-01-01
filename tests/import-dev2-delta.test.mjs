import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planMigrationDelta} from '../scripts/import-dev2-delta.mjs';
const contract=JSON.parse(readFileSync(new URL('../design/internal/dev2-migration-candidates.json',import.meta.url))).importContract;
const entry={sourceCommitSha:'a'.repeat(40),sourceBlobSha:'b'.repeat(40),sourcePath:'dev2/a.glb',localPath:'assets/migration/dev2-character-audio/a.glb',localSha256:'c'.repeat(64),format:'glb'};
test('identical source and local content skips reimport',()=>{
 assert.equal(planMigrationDelta([entry],[entry],contract)[0].action,'skip');
 assert.equal(planMigrationDelta([entry],[entry],contract)[0].placementAllowed,false);
});
test('changed blob or missing destination requires review, never automatic approval',()=>{
 assert.equal(planMigrationDelta([{...entry,sourceBlobSha:'d'.repeat(40)}],[entry],contract)[0].action,'review');
 assert.equal(planMigrationDelta([entry],[],contract)[0].action,'review');
 assert.equal(planMigrationDelta([],[entry],contract)[0].action,'delete-candidate');
 assert.equal(planMigrationDelta([],[entry],contract,{referencedPaths:[entry.localPath]})[0].action,'blocked-delete');
 assert.throws(()=>planMigrationDelta([entry,entry],[],contract),/Duplicate/);
});
