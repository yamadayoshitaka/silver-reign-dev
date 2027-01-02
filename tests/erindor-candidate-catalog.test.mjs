import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildErindorCatalog} from '../src/core/erindor-candidate-catalog.mjs';
import {createMockStore} from '../mock30/runtime.mjs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const dir='data/migration/dev2-erindor/';
const input={bases:read(dir+'erindor-natural-base-placements.json'),sectors:read(dir+'erindor-800-sectors.json'),
 roads:read(dir+'erindor-stage-road-network.json'),locations:read(dir+'erindor-location-route-coordinate-registry.json'),
 manifest:read(dir+'source-manifest.json'),registry:read(dir+'source/object-registry.json'),
 audioManifest:read('data/migration/dev2-character-audio/source-manifest.json'),runtime:read('design/walk3d-runtime-masters.json')};
const c=buildErindorCatalog(input);
test('all pinned object registry entries including unused objects retained as non-runtime candidates',()=>{
 const pinned=new URL('../'+dir+'source/object-registry-pinned.json',import.meta.url);
 const bytes=readFileSync(existsSync(pinned)?pinned:new URL('../'+dir+'source/object-registry.json',import.meta.url));
 const audit=read(dir+'source/object-audit.json');
 assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),audit.sourceRegistry.sha);
 assert.equal(audit.sourceCommit,input.manifest.source.commitSha);
 assert.equal(c.audit.length,35);
 assert.deepEqual(c.audit.map(a=>a.oldId),input.registry.items.map(a=>a.id));
 assert.ok(c.audit.every(a=>a.formalPlacementAllowed===false&&a.licenseStatus==='unverified'));
 assert.ok(c.audit.some(a=>a.placementCount===0));
 assert.ok(audit.records.every(a=>a.formalPlacementAllowed===false));
});
test('all source placements retain IDs, layer and sector projection; road junctions and story are not converted into stages',()=>{
 const p=c.data.placement;
 assert.equal(p.length,4619);
 assert.equal(new Set(p.map(x=>x.instanceId)).size,p.length);
 assert.equal(p.filter(x=>x.layer===1).length,800);
 assert.equal(p.filter(x=>x.layer===2).length,800);
 assert.equal(p.filter(x=>x.layer===3).length,3019);
 for(const b of input.bases.basePlacements){
  const r=p.find(x=>x.instanceId===b.basePlacementId);
  assert.equal(r.masterId,input.runtime.baseMaster.id);
  assert.deepEqual([r.position[0],r.position[2]],b.geometry.gridIndex);
  assert.equal(JSON.parse(r.conditions).sectorId,b.sectorId);
  for(const o of b.surfaceObjectPlacements){
   const r=p.find(x=>x.instanceId===o.placementId);
   assert.equal(r.masterId,o.assetId);
   assert.equal(JSON.parse(r.conditions).seed,o.seed);
   assert.deepEqual(JSON.parse(r.conditions).placementRegionUV,o.placementRegionUV);
  }
 }
 assert.deepEqual(c.roads,input.roads.roads);
 assert.deepEqual(c.junctions,input.roads.stages);
 assert.deepEqual(c.story,input.locations);
 assert.equal(c.data.stage.length,0);
 assert.equal(c.data['stage-placement'].length,0);
});
test('schema and references valid for every candidate record; P245 head and R53 body not playable; BGM metadata not runtime admission',()=>{
 const store=createMockStore(read('design/internal/mock30-component-master.json'),read('schemas/mock30-registry.schema.json'),c.data);
 for(const [kind,rows] of Object.entries(c.data))for(const r of rows)assert.equal(store.validate(kind,r),true);
 assert.equal(store.latestMap('continent',c.continentId).snapshot.length,4619);
 assert.equal(store.list('character').length,0);
 assert.equal(store.find('audio','BGM_FIELD').targetId,c.continentId);
 assert.equal(store.find('asset','ASSET-P245-HEAD-SOURCE').qualityStatus,'検証中');
 assert.ok(store.impacts('object','ERD_FOREST_TEXTURE_CLUSTER_V1').length>=3010);
});
test('unregistered source material/object references fail closed',()=>{
 const registry=structuredClone(input.registry);
 registry.items=registry.items.filter(x=>x.id!=='ERD_FOREST_TEXTURE_CLUSTER_V1');
 assert.throws(()=>buildErindorCatalog({...input,registry}),/unregistered asset/);
});

test('generated P245 is visible only as a non-playable candidate, with immutable artifact evidence',()=>{
 const d=read('data/migration/dev2-character-audio/p245-docking-candidate-manifest.json');
 const projected=buildErindorCatalog({...input,dockingCandidate:d});
 const store=createMockStore(read('design/internal/mock30-component-master.json'),read('schemas/mock30-registry.schema.json'),projected.data);
 const character=store.find('character',d.characterCandidateId),asset=store.find('asset',d.assetCandidateId);
 assert.equal(character.assetId,d.assetCandidateId);assert.equal(character.rigId,undefined);assert.equal(character.actionIds,undefined);
 assert.equal(asset.path,undefined);assert.equal(asset.hash,d.artifact.sha256);assert.equal(asset.qualityStatus,'検証中');
 assert.equal(d.report.bodyClips.length,51);assert.equal(d.report.faceClips,20);assert.equal(d.formalPlacementAllowed,false);
});
