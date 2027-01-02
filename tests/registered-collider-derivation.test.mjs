import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadRegisteredDev2Catalog} from '../src/core/load-dev2-registered-catalog.mjs';
import {createMockStore} from '../mock30/runtime.mjs';
import {planRegisteredDev2Scene,generateDetailInstances} from '../src/core/registered-dev2-scene-plan.mjs';
import {generateRegisteredRailInstances,buildRegisteredBaseColliders} from '../src/core/registered-base-colliders.mjs';
import {deriveRegisteredRegionColliders,prepareRegisteredSavedRegion,registeredRailAccessorBounds,verifyRegisteredRailBytes} from '../src/core/registered-collider-derivation.mjs';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url))),bytes=p=>readFileSync(new URL('../'+p,import.meta.url));
const catalog=await loadRegisteredDev2Catalog(json),master=json('design/internal/mock30-component-master.json'),schema=json('schemas/mock30-registry.schema.json'),data=Object.fromEntries(Object.keys(master.records).map(k=>[k,catalog.data[k]||[]]));
const makeStore=()=>createMockStore(master,schema,data);
const cache=()=>{const records=new Map();return {records,async getMany(keys){return new Map(keys.filter(k=>records.has(k)).map(k=>[k,structuredClone(records.get(k))]))},async putMany(rows){for(const r of rows)records.set(r.key,structuredClone(r))}}};
const policy=catalog.gameplay.worldProfile.collision,focus={x:4992,z:2432};
const prepare=(store,revision,storage)=>prepareRegisteredSavedRegion({plan:planRegisteredDev2Scene({store,catalog,revision,focus}),policy,readRailBytes:bytes,storage});
test('registered saved-region derivation matches uncached real colliders; reuses only unchanged base data, moves/deletes props without stale solids',async()=>{
 const s=makeStore(),storage=cache(),building=catalog.testProps.objects.find(o=>o.kind==='solid');
 const p=s.save('placement',{...s.fresh('placement'),scopeKind:'continent',scopeId:catalog.continentId,layer:3,masterKind:'object',masterId:building.id,position:[focus.x+10,0,focus.z+8],rotation:[0,0,0],scale:[1,1,1]});
 const r1=s.saveMap('continent',catalog.continentId),a=await prepare(s,r1,storage),again=await prepare(s,r1,storage);
 assert.ok(a.stats.derived>0&&again.stats.reused===a.stats.bases&&again.stats.derived===0);
 assert.deepEqual(again.index.list(),a.index.list());
 const old=a.index.list().filter(r=>r.placementId===p.instanceId);assert.equal(old.length,7);
 const moved=s.save('placement',{...p,position:[focus.x+168,0,focus.z+8],rotation:[0,Math.PI/2,0],scale:[2,2,2]},p.version),r2=s.saveMap('continent',catalog.continentId),fresh=await prepare(s,r2,storage);
 assert.equal(fresh.index.revisionId,r2.revisionId);assert.ok(fresh.stats.reused>0&&fresh.stats.derived>0&&fresh.stats.derived<fresh.stats.bases);
 const now=fresh.index.list().filter(r=>r.placementId===p.instanceId);assert.equal(now.length,7);assert.ok(now.every(r=>Math.abs(r.x-(focus.x+168))<10));assert.ok(now.every(r=>r.baseInstanceId!==old[0].baseInstanceId));
 const plan=planRegisteredDev2Scene({store:s,catalog,revision:r2,focus}),detail=generateDetailInstances(plan),rails=generateRegisteredRailInstances(plan,policy),bounds=new Map([...rails.keys()].map(path=>[path,registeredRailAccessorBounds(bytes(path))]));
 const direct=buildRegisteredBaseColliders({plan,detail,rails,policy,materialIds:new Set(plan.materialIds),railBoundsByPath:bounds});
 const sort=rows=>rows.slice().sort((x,y)=>x.id.localeCompare(y.id)) ;assert.deepEqual(sort(fresh.index.list()),sort(direct.list()));
 assert.equal(plan.counts.bases,800);assert.equal(plan.counts.roads,105);assert.equal(catalog.imported.counts.forestDefinitions,3010);
 // Cache corruption is rejected even when input signature matches.
 const row=[...storage.records.values()].find(r=>r.rows.length);row.rows[0].x+=1;
 const repaired=await prepare(s,r2,storage);assert.ok(repaired.stats.rejected>0);assert.deepEqual(sort(repaired.index.list()),sort(direct.list()));
 // Independent scope cannot see the records of the original.
 const alternate=await deriveRegisteredRegionColliders({plan:{...plan,scopeId:'OTHER-TEST-SCOPE'},detail,rails,policy,materialIds:new Set(plan.materialIds),railBoundsByPath:bounds,storage});assert.equal(alternate.stats.reused,0);
 // Remove a saved prop through a new registered revision simulation, not by reusing an old collider index.
 // The public store protects dependencies of immutable revisions, so create a new store without this optional test placement.
 const original=makeStore();const removed=await prepare(original,original.latestMap('continent',catalog.continentId),storage);assert.equal(removed.index.list().filter(r=>r.placementId===p.instanceId).length,0);
 assert.equal(moved.version,2);
});
test('rail binary hash and actual float32 accessor verification reject altered bytes',async()=>{
 const a=catalog.data.asset.find(x=>x.path.includes('FIELD_GUARDRAIL_HEWN')&&x.path.endsWith('far.glb'));
 const data=bytes(a.path);await verifyRegisteredRailBytes(data,a.hash);assert.ok(registeredRailAccessorBounds(data).spanX>0);
 const changed=data.slice();changed[changed.length-1]^=1;await assert.rejects(verifyRegisteredRailBytes(changed,a.hash),/mismatch/);
});
