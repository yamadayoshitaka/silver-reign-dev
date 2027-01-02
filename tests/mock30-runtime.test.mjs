import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createMockStore,createMockDispatcher,STORAGE_KEY,registeredTestStorageKey} from '../mock30/runtime.mjs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8')),master=read('design/internal/mock30-component-master.json'),schema=read('schemas/mock30-registry.schema.json'),fixtures=read('mock30/fixtures.json');
const setup=()=>{const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};return {store:createMockStore(master,schema,fixtures,storage),map,storage}};
test('fixture references and test-only CRUD with version and delete guard',()=>{const {store,map}=setup();const a=store.fresh('world');Object.assign(a,{name:'新規世界',usageType:'test'});const r=store.save('world',a);assert.equal(r.version,1);assert.ok(map.has(STORAGE_KEY));assert.throws(()=>store.save('world',{...r,environment:'production'},1),/テストデータ/);const u=store.save('world',{...r,name:'更新'},1);assert.equal(u.version,2);assert.throws(()=>store.save('world',{...r,name:'古い更新'},1),/VERSION_CONFLICT|TEST-/);assert.throws(()=>store.remove('continent',fixtures.continent[0].continentId,1,true),/参照中/);store.remove('world',u.worldId,2,true);assert.equal(store.find('world',u.worldId),undefined)});
test('2D snapshot is immutable; later draft modification does not alter saved revision',()=>{const {store}=setup();const p=store.list('placement')[0],r=store.saveMap(p.scopeKind,p.scopeId);store.save('placement',{...p,position:[9,0,9]},p.version);assert.notDeepEqual(store.list('placement')[0].position,r.snapshot[0].position);assert.deepEqual(store.latestMap(p.scopeKind,p.scopeId).snapshot,r.snapshot);assert.throws(()=>store.save('map-revision',r,r.version),/変更禁止/)});
test('registered dispatcher guards environment and source screen',async()=>{const e=master.events[0],f=master.functions.find(f=>f.id===e.functionId),p=master.programs.find(p=>p.id===e.programId);const dispatch=createMockDispatcher(master,{[p.handlerKey]:({operation})=>operation});assert.equal(await dispatch(e.id,{screenId:f.screenId,environment:'test'}),f.operation);await assert.rejects(dispatch(e.id,{screenId:f.screenId,environment:'production'}),/テスト環境/);await assert.rejects(dispatch('unknown',{}),/Unknown event/)});

test('registered delta persists saved map revisions and isolates baseline/fixture keys',async()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const key=await registeredTestStorageKey(fixtures),options={storageKey:key,deltaStorage:true};
 const first=createMockStore(master,schema,fixtures,storage,options),p=first.list('placement')[0];
 first.save('placement',{...p,position:[9,0,9]},p.version);const saved=first.saveMap(p.scopeKind,p.scopeId);
 const state=JSON.parse(map.get(key));assert.equal(state.format,'registered-delta-v1');assert.equal(state.data,undefined);assert.equal(state.delta.placement.upsert.length,1);assert.equal(state.history.at(-1).after.snapshot,undefined);
 const restored=createMockStore(master,schema,fixtures,storage,options);assert.deepEqual(restored.latestMap(p.scopeKind,p.scopeId),saved);
 assert.deepEqual(createMockStore(master,schema,fixtures,storage).list('placement')[0].position,p.position);assert.equal(map.has(STORAGE_KEY),false);
 const different=structuredClone(fixtures);different.placement[0].position=[8,0,8];const other=await registeredTestStorageKey(different);assert.notEqual(key,other);
 assert.deepEqual(createMockStore(master,schema,different,storage,{storageKey:other,deltaStorage:true}).list('placement')[0].position,[8,0,8]);
 const stale=createMockStore(master,schema,fixtures,storage,options);const q=restored.list('placement')[0];restored.save('placement',{...q,position:[10,0,10]},q.version);assert.throws(()=>stale.save('placement',{...q,position:[11,0,11]},q.version),/REGISTRY_CONFLICT/);
});
test('registered delta storage failure leaves local transaction unchanged',async()=>{
 const key=await registeredTestStorageKey(fixtures),storage={getItem:()=>null,setItem:()=>{throw Error('quota')}};
 const store=createMockStore(master,schema,fixtures,storage,{storageKey:key,deltaStorage:true}),p=store.list('placement')[0];assert.throws(()=>store.save('placement',{...p,position:[9,0,9]},p.version),/quota/);assert.deepEqual(store.find('placement',p.instanceId),p);assert.equal(store.history().length,0);
});

test('revision journal stores compact independently restorable snapshots; old full snapshots remain readable',async()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const key=await registeredTestStorageKey(fixtures),opts={storageKey:key,deltaStorage:true},s=createMockStore(master,schema,fixtures,storage,opts);
 const p=s.list('placement')[0],first=s.saveMap(p.scopeKind,p.scopeId);
 s.save('placement',{...p,position:[9,0,9]},p.version);const second=s.saveMap(p.scopeKind,p.scopeId);
 const raw=JSON.parse(map.get(key)),rows=raw.delta['map-revision'].upsert;
 assert.equal(rows[0].snapshot,undefined);assert.equal(rows[0].snapshotPatch.upsert.length,0);assert.equal(rows[1].snapshotPatch.upsert.length,1);
 const restored=createMockStore(master,schema,fixtures,storage,opts);
 assert.deepEqual(restored.find('map-revision',first.revisionId),first);assert.deepEqual(restored.find('map-revision',second.revisionId),second);
 raw.delta['map-revision'].upsert[0]=first;map.set(key,JSON.stringify(raw));
 assert.deepEqual(createMockStore(master,schema,fixtures,storage,opts).find('map-revision',first.revisionId),first);
 raw.delta['map-revision'].upsert[1].snapshotPatch.baselineKey='not-this-source';map.set(key,JSON.stringify(raw));
 assert.throws(()=>createMockStore(master,schema,fixtures,storage,opts),/差分不正/);
});
