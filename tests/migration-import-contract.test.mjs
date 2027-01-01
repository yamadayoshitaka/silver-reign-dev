import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateMigrationImport} from '../src/core/migration-import-contract.mjs';
const contract=JSON.parse(readFileSync(new URL('../design/internal/dev2-migration-candidates.json',import.meta.url))).importContract;
const entry={sourceCommitSha:'a'.repeat(40),sourceBlobSha:'b'.repeat(40),sourcePath:'dev2/objects/example.glb',localPath:'assets/migration/dev2-character-audio/example.glb',localSha256:'c'.repeat(64),format:'glb'};
test('pinned import candidate enforces path hash type and non-placement',()=>{
 const accepted=validateMigrationImport(entry,contract);
 assert.equal(accepted.placementAllowed,false);
 assert.equal(accepted.classification,'quality-pending');
 for(const patch of [{format:'exe'},{localPath:'../../unsafe.glb'},{localPath:'assets/other/example.glb'},{localPath:'assets/migration/dev2-character-audio/example.json'},{sourceBlobSha:'bad'},{sourcePath:'../escape.glb'}]){
  assert.throws(()=>validateMigrationImport({...entry,...patch},contract));
 }
 for(const [format,localPath] of [['json','data/migration/dev2-erindor/map.json'],['audio','data/migration/dev2-character-audio/clip.ogg']]){
  assert.equal(validateMigrationImport({...entry,format,localPath},contract).placementAllowed,false);
 }
});

test('delta plan skips identical source and content, retains removed references for review',async()=>{
 const {planMigrationDelta}=await import('../scripts/import-dev2-delta.mjs');
 const other={...entry,localPath:'assets/migration/dev2-character-audio/old.glb'};
 assert.deepEqual(planMigrationDelta([entry],[entry],contract).map(x=>x.action),['skip']);
 assert.equal(planMigrationDelta([{...entry,localSha256:'d'.repeat(64)}],[entry],contract)[0].action,'review');
 assert.equal(planMigrationDelta([entry],[entry,other],contract).find(x=>x.localPath===other.localPath).action,'delete-candidate');
 assert.equal(planMigrationDelta([entry],[entry,other],contract,{referencedPaths:[other.localPath]}).find(x=>x.localPath===other.localPath).action,'blocked-delete');
 assert.throws(()=>planMigrationDelta([entry,entry],[],contract),/Duplicate source/);
 assert.throws(()=>planMigrationDelta([],[entry,entry],contract),/Duplicate local/);
});
