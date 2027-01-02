import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadRegisteredDev2Catalog} from '../src/core/load-dev2-registered-catalog.mjs';
import {createMockStore,registeredTestStorageKey} from '../mock30/runtime.mjs';
import {planRegisteredDev2Scene,generateDetailInstances,partitionRegisteredRailLods,validateRegisteredRailLodBounds,releaseRegisteredDetailRegion} from '../src/core/registered-dev2-scene-plan.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url)),json=p=>JSON.parse(read(p));
const catalog=await loadRegisteredDev2Catalog(json),master=json('design/internal/mock30-component-master.json'),schema=json('schemas/mock30-registry.schema.json');
const store=()=>createMockStore(master,schema,Object.fromEntries(Object.keys(master.records).map(k=>[k,catalog.data[k]||[]])));
test('DEV2 exact copies, test-only IDs and reference integrity',()=>{
 const manifest=json('data/migration/dev2-erindor/runtime-asset-manifest.json');
 assert.equal(manifest.files.filter(f=>!f.derivedSource || !/\/(grass|desert_sand)_(albedo|normal|roughness)\.webp$/.test(f.localPath)).length,42);
 assert.equal(new Set(manifest.files.map(f=>f.localPath)).size,manifest.files.length);
 for(const f of manifest.files){const b=read(f.localPath);assert.equal(b.length,f.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),f.blobSha)}
 const s=store();for(const k of Object.keys(master.records))for(const r of s.list(k))assert.equal(s.validate(k,r),true);
 assert.equal(s.list('object').length,36+catalog.testProps.objects.length);assert.equal(s.list('stage').length,86);assert.equal(s.list('placement').length,4724);
 assert.ok(s.find('character','CHAR-P245-DOCKED-DEV'));assert.ok(s.list('audio').some(a=>a.targetId===catalog.continentId));
 for(const id of ['idle','walk','slash_down'])assert.equal(s.find('motion','MOT-DEV2-'+id).clipName,id);
});
test('saved revision resolves only registered assets, near detail is deterministic',()=>{
 const s=store(),revision=s.latestMap('continent',catalog.continentId),p=planRegisteredDev2Scene({store:s,catalog,revision});
 assert.deepEqual(p.counts,{bases:800,surfaces:800,layer3:3019,roads:105,registered:4724});
 const rail=s.find('object','FIELD_GUARDRAIL_HEWN_MODULAR_V2');
 assert.equal(rail.lodAssetIds.length,3);assert.equal(rail.geometryRef,rail.lodAssetIds[2]);
 assert.deepEqual(p.roads[0].railLods.map(v=>v.assetId),rail.lodAssetIds);
 for(const id of rail.lodAssetIds){assert.ok(s.impacts('asset',id).some(dep=>dep.id===rail.objectId));assert.throws(()=>s.remove('asset',id,s.find('asset',id).version,true),/参照中/);}
 const brokenRail=structuredClone(rail);brokenRail.lodAssetIds=rail.lodAssetIds.slice(1);
 assert.throws(()=>s.validate('object',brokenRail),/配列不正/);
 const wrongRail=structuredClone(rail);wrongRail.lodAssetIds=[rail.lodAssetIds[1],rail.lodAssetIds[0],rail.lodAssetIds[2]];
 s.save('object',wrongRail,rail.version);
 assert.throws(()=>planRegisteredDev2Scene({store:s,catalog,revision}),/LOD実体不正/);
 s.save('object',rail,s.find('object',rail.objectId).version);
 const d=generateDetailInstances(p);assert.ok(d.count>0&&d.count<=p.policy.maxVegetationInstances);assert.deepEqual(d,generateDetailInstances(p));
 const modified=structuredClone(revision);modified.snapshot[0].masterId='UNREGISTERED';assert.throws(()=>planRegisteredDev2Scene({store:s,catalog,revision:modified}),/未保存/);
 const v=s.list('placement').find(r=>r.layer===3&&r.masterId!==p.roads[0].id&&JSON.parse(r.conditions).countCandidates);const old=v.conditions;
 v.conditions=JSON.stringify({...JSON.parse(v.conditions),countCandidates:2});s.save('placement',v,v.version);
 assert.equal(s.latestMap('continent',catalog.continentId).snapshot.find(x=>x.instanceId===v.instanceId).conditions,old);
 const r=s.saveMap('continent',catalog.continentId);assert.notEqual(r.revisionId,revision.revisionId);assert.equal(planRegisteredDev2Scene({store:s,catalog,revision:r}).counts.registered,4724);
});

test('detail radius and vegetation budget are finite registered positive values',()=>{
 const s=store(),revision=s.latestMap('continent',catalog.continentId);
 const original=catalog.renderPolicy;
 try{
  for(const patch of [{detailRadiusMeters:0},{detailRadiusMeters:Infinity},{maxVegetationInstances:0},{maxVegetationInstances:1.5}]){
   catalog.renderPolicy={...original,...patch};
   assert.throws(()=>planRegisteredDev2Scene({store:s,catalog,revision}),/詳細描画の半径・配置上限不正/);
  }
 }finally{catalog.renderPolicy=original}
 const plan=planRegisteredDev2Scene({store:s,catalog,revision});
 assert.equal(plan.revisionId,revision.revisionId);
 assert.ok(plan.cells.length>0);
 assert.ok(Number.isFinite(plan.focus.x)&&Number.isFinite(plan.focus.z));
});

test('guardrail LOD switches at exact near/mid boundaries without dropping or duplicating rails',()=>{
 const policy={status:'test-only',nearDistanceMeters:10,midDistanceMeters:30,maxBoundsDeltaMeters:0.2};
 const rows=[{x:0,z:0},{x:9.999,z:0},{x:10,z:0},{x:29.999,z:0},{x:30,z:0},{x:50,z:0}];
 const g=partitionRegisteredRailLods(rows,{x:0,z:0},policy);
 assert.deepEqual(g.near,rows.slice(0,2));
 assert.deepEqual(g.mid,rows.slice(2,4));
 assert.deepEqual(g.far,rows.slice(4));
 assert.equal(Object.values(g).flat().length,rows.length);
 const moved=partitionRegisteredRailLods(rows,{x:50,z:0},policy);
 assert.equal(Object.values(moved).flat().length,rows.length);
 assert.equal(new Set(Object.values(moved).flat()).size,rows.length);
 const far={spanX:2,spanY:1,spanZ:.5};
 assert.deepEqual(validateRegisteredRailLodBounds({near:{spanX:2.1,spanY:1,spanZ:.5},mid:far,far},policy),far);
 assert.throws(()=>validateRegisteredRailLodBounds({near:far,far},policy),/登録LOD外形差不正/);
 assert.throws(()=>validateRegisteredRailLodBounds({near:{...far,spanX:3},mid:far,far},policy),/登録LOD外形差不正/);
 assert.throws(()=>partitionRegisteredRailLods([{x:NaN,z:0}],{x:0,z:0},policy),/LOD配置座標不正/);
});

test('registered vegetation instances reuse one recipe per master and preserve exact saved placement identity',()=>{
 const s=store(),revision=s.latestMap('continent',catalog.continentId);
 const p=planRegisteredDev2Scene({store:s,catalog,revision});
 const a=generateDetailInstances(p),b=generateDetailInstances(p);
 assert.deepEqual(a,b);
 assert.equal([...a.entries.values()].reduce((sum,v)=>sum+v.instances.length,0),a.count);
 const identities=new Set();
 for(const [masterId,{recipe,instances}] of a.entries){
  assert.ok(recipe&&instances.length>0);
  for(const instance of instances){
   assert.equal(instance.masterId,masterId);
   assert.ok(instance.baseInstanceId&&instance.placementId);
   const key=JSON.stringify([instance.placementId,instance.childIndex]);
   assert.equal(identities.has(key),false,'duplicate saved vegetation child');
   identities.add(key);
  }
 }
 assert.equal(identities.size,a.count);
});

test('detail region swaps dispose each instance buffer exactly once and retain shared GLB assets',()=>{
 let instanceDisposals=0,geometryDisposals=0,materialDisposals=0;
 const geometry={dispose(){geometryDisposals++}},material={dispose(){materialDisposals++}};
 const node=(isInstancedMesh=false)=>({
  isInstancedMesh,geometry,material,children:[],parent:null,
  removeFromParent(){if(this.parent){const a=this.parent.children;a.splice(a.indexOf(this),1);this.parent=null}},
  dispose(){instanceDisposals++}
 });
 const root=node(),nested=node(),a=node(true),b=node(true);
 root.children.push(a,nested);a.parent=root;nested.parent=root;
 nested.children.push(b);b.parent=nested;
 const region={group:root,railLodBatches:[{rows:[1]}]};
 assert.deepEqual(releaseRegisteredDetailRegion(region),{releasedInstances:2});
 assert.equal(root.children.length,0);
 assert.equal(nested.children.length,0);
 assert.equal(region.railLodBatches.length,0);
 assert.equal(instanceDisposals,2);
 assert.equal(geometryDisposals,0);
 assert.equal(materialDisposals,0);
 assert.deepEqual(releaseRegisteredDetailRegion(region),{releasedInstances:0});
 assert.equal(instanceDisposals,2);
 assert.throws(()=>releaseRegisteredDetailRegion({}),/Invalid registered detail region/);
});

test('WebGL comparison rejects unequal camera or scene instead of claiming a fictitious improvement',async()=>{
 const {compareRegisteredRenderMetrics}=await import('../src/viewer/registered-dev2-three.mjs');
 const before={source:'actual-three-renderer-info',revisionId:'SAVED-REV-1',cameraKey:'0,2,4|0,0,0',qualitySignature:'same-pixels',phase:'idle',detailRegionSerial:3,drawCalls:120,triangles:60000,frameTimeMs:20,geometryCount:50,textureCount:25};
 const after={...before,drawCalls:90,triangles:45000,frameTimeMs:17,geometryCount:48};
 const report=compareRegisteredRenderMetrics(before,after);
 assert.deepEqual(report.delta,{drawCalls:-30,triangles:-15000,frameTimeMs:-3,geometryCount:-2,textureCount:0});
 assert.equal(report.qualityVerifiedExternally,false);
 const resources={geometryBytes:1024,instanceBytes:256,textureBaseBytes:2048,textureEstimatedMipBytes:3072,estimatedTotalBytes:4352,unknownTextureCount:0};
 const withResources=compareRegisteredRenderMetrics({...before,resources},{...after,resources:{...resources,geometryBytes:512,estimatedTotalBytes:3840}});
 assert.equal(withResources.resourceDelta.geometryBytes,-512);
 assert.equal(withResources.resourceDelta.estimatedTotalBytes,-512);
 assert.throws(()=>compareRegisteredRenderMetrics({...before,resources},after),/resource measurements/);
 assert.throws(()=>compareRegisteredRenderMetrics({...before,resources},{...after,resources:{...resources,estimatedTotalBytes:1}}),/resource measurements/);

 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,cameraKey:'other'}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,revisionId:'different'}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,qualitySignature:'reduced-quality'}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,phase:'walk'}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,phase:undefined}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,detailRegionSerial:undefined}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,detailRegionSerial:1.5}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,detailRegionSerial:4}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,drawCalls:NaN}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,frameSampleCount:0}),/identical scene/);
 assert.throws(()=>compareRegisteredRenderMetrics(before,{...after,frameSampleCount:1.5}),/identical scene/);
 assert.equal(compareRegisteredRenderMetrics({...before,frameSampleCount:12},{...after,frameSampleCount:15}).measured,true);
});

test('registered actor physics actions resolve exact P245 clip masters without promoting candidates',()=>{
 const actor=json('design/registered-actor-runtime.json');
 const character=json('design/p245-dev-viewer-character.json');
 const motionById=new Map(catalog.data.motion.map(m=>[m.motionId,m]));
 for(const a of actor.actions.filter(a=>!a.transitionOnly)){
  const action=catalog.data.action.find(v=>v.actionId===a.actionId);
  assert.ok(action,'missing registered action '+a.role);
  assert.equal(action.motionId,a.requestedMotionId,'runtime action lacks registered clip '+a.role);
  const motion=motionById.get(action.motionId);
  assert.ok(motion,'missing motion '+a.role);
  assert.equal(motion.clipName,a.clipName);
  assert.equal(motion.assetId,character.modelAsset.id);
  const provenance=JSON.parse(action.sourceDefinition);
  assert.equal(provenance.formalPlacementAllowed,false);
  assert.equal(provenance.qualityStatus,'test-only');
 }
 for(const role of ['fall','land','down','recover','swim','tread','dive','drown']){
  assert.ok(actor.actions.some(a=>a.role===role),'missing required physics role '+role);
 }
});

test('actual Erindor saved revision survives registered delta reload and rebuilds only from saved placements',async()=>{
 const data=Object.fromEntries(Object.keys(master.records).map(k=>[k,catalog.data[k]||[]])),map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},options={storageKey:await registeredTestStorageKey(data),deltaStorage:true};
 const initial=createMockStore(master,schema,data,storage,options),old=initial.latestMap('continent',catalog.continentId);
 const before=planRegisteredDev2Scene({store:initial,catalog,revision:old});
 const v=initial.list('placement').find(r=>r.layer===3&&r.conditions&&JSON.parse(r.conditions).countCandidates);
 const changed=initial.save('placement',{...v,scale:[1.4,1.4,1.4],rotation:[0,.35,0]},v.version);
 assert.equal(initial.latestMap('continent',catalog.continentId).revisionId,old.revisionId);
 const saved=initial.saveMap('continent',catalog.continentId);
 const restored=createMockStore(master,schema,data,storage,options),latest=restored.latestMap('continent',catalog.continentId);
 assert.equal(latest.revisionId,saved.revisionId);assert.deepEqual(restored.find('placement',v.instanceId),changed);
 const current=planRegisteredDev2Scene({store:restored,catalog,revision:latest});
 assert.deepEqual(current.counts,before.counts);assert.notEqual(current.revisionId,before.revisionId);
 assert.ok(current.vegetation.filter(x=>x.id===v.instanceId).length);
 for(const row of current.vegetation.filter(x=>x.id===v.instanceId)){assert.equal(row.scale,1.4);assert.equal(row.rotation,.35)}
 for(const row of before.vegetation.filter(x=>x.id===v.instanceId))assert.equal(row.scale,v.scale[0]);
});

test('adopted GLB props only appear after explicit saved 2D placement, with exact master IDs and transforms',async()=>{
 const {resolveRegisteredGameplay}=await import('../src/core/registered-gameplay-master-resolution.mjs');
 const {buildRegisteredBaseColliders}=await import('../src/core/registered-base-colliders.mjs');
 const s=store(),original=s.latestMap('continent',catalog.continentId);
 const focus=catalog.imported.spawn;
 const initial=planRegisteredDev2Scene({store:s,catalog,revision:original,focus});assert.equal(initial.props.length,0);
 for(const [i,object] of catalog.testProps.objects.entries()){
  const p={...s.fresh('placement'),scopeKind:'continent',scopeId:catalog.continentId,layer:3,masterKind:'object',masterId:object.id,position:[focus.x+10+i*8,0,focus.z+4],rotation:[0,Math.PI/2,0],scale:[2,2,2]};s.save('placement',p);
 }
 assert.equal(planRegisteredDev2Scene({store:s,catalog,revision:original,focus}).props.length,0);
 const saved=s.saveMap('continent',catalog.continentId),p=planRegisteredDev2Scene({store:s,catalog,revision:saved,focus}),detail=generateDetailInstances(p);
 assert.equal(p.props.length,3);assert.equal(p.counts.bases,800);assert.equal(p.counts.roads,105);
 const propEntries=new Map([...detail.entries].filter(([,v])=>v.recipe.renderProfile==='registered_test_prop_v1'));
 assert.equal(propEntries.size,3);
 const building=p.props.find(x=>x.recipe.kind==='solid'),index=buildRegisteredBaseColliders({plan:p,detail:{entries:propEntries},rails:new Map(),policy:catalog.gameplay.worldProfile.collision,materialIds:new Set(p.materialIds),railBoundsByPath:new Map()});
 assert.equal(index.forPlacement(building.instance.baseInstanceId,building.instance.placementId).length,7);
 const b=building.instance;assert.equal(index.sweep({x:b.x+8,z:b.z,footY:b.y},{x:b.x,z:b.z},{radius:.32,height:1.75}).blocked,false);
 assert.equal(index.sweep({x:b.x+8,z:b.z-2.6,footY:b.y},{x:b.x,z:b.z-2.6},{radius:.32,height:1.75}).blocked,true);
 // Rebind an existing registered action to a different already verified sound via the same CRUD.
 const effect=s.list('audio').find(r=>r.targetId==='ACT-DEV2-walk'&&r.context==='footstep'),other=s.list('audio').find(r=>r.targetId==='ACT-DEV2-land'&&r.context==='start');
 assert.notEqual(effect.assetId,other.assetId);
 s.save('audio',{...effect,assetId:other.assetId},effect.version);
 const runtime=resolveRegisteredGameplay(s,catalog.gameplay);
 assert.equal(runtime.audioMaster.bindings.find(r=>r.actionId==='ACT-DEV2-walk'&&r.event==='footstep').audioId,other.name);
 assert.throws(()=>s.remove('asset',other.assetId,s.find('asset',other.assetId).version,true),/参照中/);
});
