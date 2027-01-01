import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadRegisteredDev2Catalog} from '../src/core/load-dev2-registered-catalog.mjs';
import {planRegisteredDev2Scene,generateDetailInstances,prefetchRegisteredSceneRegion,validateRegisteredDetailOwnership,createRegisteredDetailStream} from '../src/core/registered-dev2-scene-plan.mjs';
import {generateRegisteredRailInstances,createRegisteredColliderIndex,buildRegisteredBaseColliders} from '../src/core/registered-base-colliders.mjs';
import {createDev2Environment,terrainWeatherFrame} from '../src/core/dev2-environment-runtime.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url)),json=p=>JSON.parse(read(p));
const profile=json('design/dev2-world-runtime-profile.json');
const environment=json('data/migration/dev2-erindor/source/environment-master.json');
const policy=profile.collision;
const actor={radius:.32,height:1.75};
test('source river/waterfall action/audio fixture is byte preserved, not falsely enabled',()=>{
 const source=profile.environment.sourceActionAudioMaster,binary=read(source.path),master=JSON.parse(binary);
 assert.equal(createHash('sha1').update('blob '+binary.length+'\0').update(binary).digest('hex'),source.gitBlobSha);
 assert.equal(source.runtimeEnabled,false);assert.equal(master.fixtureOnly,true);assert.equal(master.approved,false);
 assert.ok(master.objectBindings.every(r=>r.runtimeEnabled===false));
 assert.ok(master.objectBindings.some(r=>r.objectId==='NATURE_REBUILD_RIVER_REVISION'));
 assert.ok(master.objectBindings.some(r=>r.objectId==='NATURE_REBUILD_WATERFALL'));
});

test('actual registered environment: day/night, calendar rollover, source event IDs and clear/weather seasons',()=>{
 const runtime=createDev2Environment(environment,profile.environment);
 const initial=runtime.getState();
 assert.equal(initial.environmentId,environment.id);assert.equal(initial.hour,environment.hour);assert.equal(initial.weather,environment.weather);
 assert.ok(initial.daylight>.9);assert.equal(initial.starVisible,false);assert.equal(initial.moonVisible,false);
 const night=runtime.set({day:360,hour:23+59/60});
 assert.ok(night.daylight<.15&&night.starVisible&&night.moonVisible);
 assert.ok(night.ambientIntensity>=1.9*.8&&night.sunIntensity>=1.05*.8);
 const next=runtime.advance(.5);
 assert.equal(next.day,361);assert.equal(next.year,2);assert.equal(next.dayOfYear,1);assert.equal(next.displayHour,0);assert.equal(next.displayMinute,0);
 assert.ok(next.events.some(e=>e.eventId==='ENV_DAY_NIGHT'));
 const snow=runtime.set({weather:'snow',season:'winter'});assert.ok(snow.events.some(e=>e.eventId==='ENV_SNOW'));assert.ok(snow.events.some(e=>e.eventId==='ENV_SEASON'));
 assert.equal(snow.seasonDef,environment.seasons.winter);
 assert.equal(terrainWeatherFrame('MAT-DEV2-PBR-ROAD',snow,profile.environment.surfaceWeather).coverage,.72*.45);
 assert.equal(terrainWeatherFrame('WATER',snow,profile.environment.surfaceWeather).coverage,0);
 const storm=runtime.set({weather:'storm'});assert.equal(storm.starVisible,false);assert.equal(storm.sunIntensity,Math.max(.02*.35,1.05*.8));
 assert.throws(()=>runtime.set({weather:'unknown'}),/invalid environment state/);
});
test('base-indexed component sweep: no tunnel, separate height and rotated shape, removal preserves other IDs',()=>{
 const cells=[{instanceId:'base-placement-1',baseId:'base-master-1'}];
 const i=createRegisteredColliderIndex({revisionId:'saved-revision',cells,policy});
 const common={baseId:'base-master-1',baseInstanceId:'base-placement-1',placementId:'placement-1',masterId:'master',childIndex:1,materialId:'registered-material',minY:0,maxY:2};
 const trunk=i.register({...common,componentId:'trunk',shape:'cylinder',x:0,z:0,radius:.2});
 const beam=i.register({...common,componentId:'beam',shape:'box',x:6,z:0,yaw:Math.PI/2,halfX:1,halfZ:.1});
 assert.notEqual(trunk,beam);assert.equal(i.forBase('base-placement-1').length,2);
 const hit=i.sweep({x:-3,z:0,footY:0},{x:3,z:0},actor);
 assert.equal(hit.blocked,true);assert.ok(hit.x<-.5);assert.equal(hit.contacts[0].id,trunk);
 const above=i.sweep({x:-3,z:0,footY:3},{x:3,z:0},actor);assert.equal(above.blocked,false);assert.ok(above.x>2.9);
 const boxHit=i.sweep({x:4,z:.8,footY:0},{x:8,z:.8},actor);assert.equal(boxHit.blocked,true);assert.equal(boxHit.contacts[0].id,beam);
 assert.equal(i.removeComponent(trunk),true);assert.equal(i.removeComponent(trunk),false);assert.equal(i.forBase('base-placement-1').length,1);
 assert.ok(i.sweep({x:-3,z:0,footY:0},{x:3,z:0},actor).x>2.9);
});
function measureRailBounds(rails){
 const railBoundsByPath=new Map();
 for(const path of rails.keys()){
  const binary=read(path);assert.equal(binary.toString('ascii',0,4),'glTF');
  const manifest=json('data/migration/dev2-erindor/runtime-asset-manifest.json').files.find(f=>f.localPath===path);
  assert.equal(createHash('sha256').update(binary).digest('hex'),manifest.sha256);
  const document=JSON.parse(binary.toString('utf8',20,20+binary.readUInt32LE(12)));
  // Current actual far GLB uses three mesh-root nodes without transform; reject rather
  // than approximate if a future reference changes the hierarchy.
  assert.ok(document.nodes.every(n=>n.mesh!==undefined&&!n.children&&!n.translation&&!n.rotation&&!n.scale&&!n.matrix));
  const accessors=document.meshes.flatMap(m=>m.primitives.map(p=>document.accessors[p.attributes.POSITION]));
  const span=i=>Math.max(...accessors.map(a=>a.max[i]))-Math.min(...accessors.map(a=>a.min[i]));
  railBoundsByPath.set(path,{spanX:span(0),spanY:span(1),spanZ:span(2)});
 }
 return railBoundsByPath;
}
test('canonical 800 cells, 105 roads, 3010 forest definitions remain intact; real inland tile generates base-owned colliders',async()=>{
 const catalog=await loadRegisteredDev2Catalog(json),data=catalog.data;
 const store={find:(kind,id)=>data[kind]?.find(r=>Object.values(r).includes(id)),list:kind=>data[kind]??[]};
 const revision=data['map-revision'][0],sector=json('data/migration/dev2-erindor/erindor-800-sectors.json').sectors[379],size=catalog.geometry.sectorSizeMeters;
 const plan=planRegisteredDev2Scene({store,catalog,revision,focus:{x:(sector.index[0]+.5)*size,z:(sector.index[1]+.5)*size}});
 assert.deepEqual(plan.counts,{bases:800,surfaces:800,layer3:3019,roads:105,registered:4724});
 assert.equal(catalog.imported.counts.forestDefinitions,3010);
 const detail=generateDetailInstances(plan),rails=generateRegisteredRailInstances(plan,policy);
 assert.ok(detail.count>0);assert.deepEqual(rails,generateRegisteredRailInstances(plan,policy));
 const railBoundsByPath=measureRailBounds(rails);
 const args={plan,detail,rails,policy,materialIds:new Set(data.material.map(m=>m.materialId)),railBoundsByPath};
 const i=buildRegisteredBaseColliders(args),rows=i.list();assert.ok(rows.length>0);
 assert.ok(rows.some(r=>r.componentId==='trunk'));
 assert.ok(rows.every(r=>revision.snapshot.some(p=>p.instanceId===r.placementId)));
 assert.ok(rows.every(r=>plan.cells.some(c=>c.instanceId===r.baseInstanceId&&c.baseId===r.baseId)));
 assert.ok(rows.every(r=>args.materialIds.has(r.materialId)));
 assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
 assert.deepEqual(rows,buildRegisteredBaseColliders(args).list());
 const railRows=[...rails.values()].flat();
 assert.equal(rows.filter(r=>r.masterId==='FIELD_GUARDRAIL_HEWN_MODULAR_V2').length,railRows.length*2);
 assert.equal(rows.filter(r=>r.masterId==='ERD_GRASS_TUFT_INSTANCED_V1'||r.masterId==='ERD_WILDFLOWER_INSTANCED_V1'||r.masterId==='ERD_LOW_SHRUB_INSTANCED_V1').length,0);
 // The actual saved revision, real registered detail recipes and measured rail GLB
 // bounds feed the same next-region preparation used by the viewport. No mock index.
 const R=plan.policy.detailRadiusMeters,cfg=plan.policy.detailStreaming,from=plan.focus;
 const candidates=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dz])=>({x:from.x+dx*R*(cfg.prefetchFraction+.04),z:from.z+dz*R*(cfg.prefetchFraction+.04)}));
 const target=candidates.find(p=>{try{return prefetchRegisteredSceneRegion(plan,{...p,radiusMeters:R}).cells.length>0}catch{return false}});
 assert.ok(target,'saved revision needs an adjacent valid region');
 let prepared,seat,swaps=0;
 const initial={revisionId:plan.revisionId,focus:plan.focus,colliderIndex:i};
 const stream=createRegisteredDetailStream({plan,initial,...cfg,swap(){swaps++},release(){},
  async prepare(next,ticket){
   const d=generateDetailInstances(next),r=generateRegisteredRailInstances(next,policy);
   const own=validateRegisteredDetailOwnership(next,ticket,d,r);
   const colliderIndex=buildRegisteredBaseColliders({plan:next,detail:d,rails:r,policy,materialIds:args.materialIds,railBoundsByPath:measureRailBounds(r)});
   seat={ticket,own,detailCount:d.count,colliderCount:colliderIndex.list().length};
   return prepared={revisionId:next.revisionId,focus:next.focus,colliderIndex};
  }});
 const move={x:from.x,z:from.z,targetX:target.x,targetZ:target.z,radius:actor.radius};
 assert.equal(stream.authorize(move),i);assert.equal(swaps,0);await stream.whenPrepared();
 assert.ok(stream.getState().ready&&prepared&&seat.own.baseCount>0);
 assert.equal(prepared.revisionId,revision.revisionId);assert.equal(prepared.colliderIndex.revisionId,revision.revisionId);
 assert.notDeepEqual(prepared.focus,plan.focus);assert.ok(seat.detailCount>0&&seat.colliderCount>0);
 assert.ok(prepared.colliderIndex.list().every(row=>seat.ticket.cells.some(c=>c.instanceId===row.baseInstanceId&&c.baseId===row.baseId)));
 assert.throws(()=>validateRegisteredDetailOwnership({...plan,focus:prepared.focus},{...seat.ticket,revisionId:'old'},{entries:new Map()},new Map()),/チケット不一致/);
 assert.equal(swaps,0,'next detail is ready before changing active region');
 console.log('REGISTERED_NEXT_REGION_PREFETCH',JSON.stringify({revision:revision.revisionId,initialFocus:from,nextFocus:prepared.focus,baseCount:seat.own.baseCount,detailCount:seat.detailCount,colliderCount:seat.colliderCount,activeRegionUnchanged:true}));
 stream.dispose();

});

test('pinned environment source audit distinguishes source weather from generated sky meshes',()=>{
 const a=profile.environment.sourceAudit;
 assert.equal(a.sourceEnvironmentId,environment.id);
 const raw=read(a.environmentMasterPath);
 assert.equal(createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex'),a.environmentMasterBlobSha);
 assert.deepEqual(Object.keys(environment.backgrounds).sort(),[...a.sourceBackgrounds].sort());
 assert.ok(environment.animationBindings.some(x=>x.id==='ENV_CLOUD'&&x.trigger==='weather:cloudy'&&x.effect==='cloud_shadow'));
 assert.equal(profile.environment.sky.starCount,115);
 assert.equal(profile.environment.sky.cloudCount,20);
 const runtime=createDev2Environment(environment,profile.environment,{hour:23,weather:'clear'});
 assert.equal(runtime.getState().starVisible,true);
 assert.equal(runtime.set({weather:'storm'}).starVisible,false);
 assert.equal(a.formalPlacementAllowed,false);
});

test('registered sky responds to day/night and storm transitions without stale star state',()=>{
 const runtime=createDev2Environment(environment,profile.environment,{hour:2,weather:'clear'});
 const night=runtime.getState();
 assert.equal(night.starVisible,true);
 assert.equal(runtime.set({hour:12}).starVisible,false);
 assert.equal(runtime.set({hour:2,weather:'storm'}).starVisible,false);
 assert.equal(runtime.set({weather:'clear'}).starVisible,true);
 assert.equal(runtime.set({background:'night',hour:12}).starVisible,true);
 assert.equal(runtime.set({background:'dynamic_sky',hour:12}).starVisible,false);
 assert.equal(profile.environment.sky.starCount,115);
 assert.equal(profile.environment.sourceAudit.formalPlacementAllowed,false);
});

test('registered stars require clear night and react to each weather transition',()=>{
 const runtime=createDev2Environment(environment,profile.environment,{hour:23,weather:'clear'});
 assert.equal(runtime.getState().starVisible,true);
 for(const weather of ['cloudy','rain','snow','storm']){
  const f=runtime.set({weather});
  assert.equal(f.starVisible,false,weather);
 }
 assert.equal(runtime.set({weather:'clear'}).starVisible,true);
 assert.equal(runtime.set({hour:12}).starVisible,false);
 assert.equal(runtime.set({hour:23,weather:'clear'}).starVisible,true);
});

test('cloud density and drift remain registered bounded instancing parameters',()=>{
 const sky=profile.environment.sky;
 assert.equal(sky.cloudCount,20);
 assert.equal(sky.cloudRotationPerSecond,0.00015);
 assert.ok(Number.isInteger(sky.cloudCount)&&sky.cloudCount>0&&sky.cloudCount<=64);
 assert.ok(Number.isFinite(sky.cloudRotationPerSecond)&&sky.cloudRotationPerSecond>=0&&sky.cloudRotationPerSecond<0.01);
 const source=read('src/viewer/dev2-environment-three.mjs').toString();
 assert.match(source,/new THREE\.InstancedMesh\(cloudGeo,cloudMat,s\.cloudCount\)/);
 assert.match(source,/cloudsGroup\.rotation\.y=f\.elapsed\*s\.cloudRotationPerSecond/);
 assert.match(source,/cloudInstances\.frustumCulled=false/);
});

test('environment rejects cloud counts and drift outside registered mobile budget',()=>{
 for(const patch of [{cloudCount:65},{cloudCount:0},{cloudCount:1.5},{cloudRotationPerSecond:-0.1},{cloudRotationPerSecond:0.01}]){
  assert.throws(()=>createDev2Environment(environment,{...profile.environment,sky:{...profile.environment.sky,...patch}}),/cloud instance budget or drift invalid/);
 }
 assert.equal(createDev2Environment(environment,profile.environment).getState().environmentId,environment.id);
});

test('all registered seasons preserve finite solar lunar and lighting transitions',()=>{
 const sky=profile.environment.sky;
 for(const season of Object.keys(environment.seasons)){
  const runtime=createDev2Environment(environment,profile.environment,{season,hour:2,weather:'clear'});
  const night=runtime.getState();
  assert.equal(night.starVisible,true);
  assert.equal(night.moonVisible,true);
  for(const hour of [6,12,18,23]){
   const frame=runtime.set({hour});
   assert.equal(frame.season,season);
   assert.ok(Number.isFinite(frame.sunIntensity)&&frame.sunIntensity>=0);
   assert.ok(Number.isFinite(frame.ambientIntensity)&&frame.ambientIntensity>=0);
   assert.ok(frame.sunDirection.length===3&&frame.sunDirection.every(Number.isFinite));
   assert.ok(Number.isFinite(frame.fogNear)&&Number.isFinite(frame.fogFar)&&frame.fogNear<frame.fogFar);
   if(hour===12){assert.equal(frame.starVisible,false);assert.equal(frame.moonVisible,false);}
  }
  for(const weather of Object.keys(environment.weathers)){
   const frame=runtime.set({hour:23,weather});
   assert.equal(frame.starVisible,weather==='clear');
   assert.ok(Number.isFinite(frame.sunIntensity)&&Number.isFinite(frame.ambientIntensity));
  }
  assert.ok(sky.cloudCount>0&&sky.cloudCount<=64);
 }
});
