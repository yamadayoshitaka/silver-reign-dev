import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {commitStage,loadSavedStage,loadSceneFromSavedStage,stageDerivationJobs,prefetchSavedStageRegion,validatePrefetchedStageMovement} from "../src/core/stage-store.mjs";
const masters={terrain:{"BASE-GRASS":{}},object:{"OBJ-TREE":{qualityStatus:"approved"}}};
test("saved 2D revision is sole source of 3D and stale saves conflict",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"sr-stage-"));
 try{
  const path=join(dir,"stages","STAGE-1.json");
  const draft={schemaVersion:1,stageId:"STAGE-1",revision:0,cells:[{x:0,z:0,baseId:"BASE-GRASS"}],placements:[{instanceId:"TREE-1",objectId:"OBJ-TREE",x:1,z:2,rotation:0,elevation:0}]};
  const a=await commitStage(path,draft,masters);
  assert.equal(a.saved.revision,1);
  assert.equal(a.scene.sourceRevision,1);
  assert.equal((await loadSceneFromSavedStage(path,masters)).objects[0].instanceId,"TREE-1");
  await assert.rejects(commitStage(path,draft,masters),{code:"MAP2D-ERR-CONFLICT"});
  const next={...a.saved,placements:[{...a.saved.placements[0],x:9}]};
  const b=await commitStage(path,next,masters);
  assert.equal(b.saved.revision,2);
  assert.equal((await loadSceneFromSavedStage(path,masters)).objects[0].transform.x,9);
  assert.equal((await loadSavedStage(path)).revision,2);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test("duplicate 2D terrain cells are rejected without creating a saved revision",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"sr-duplicate-stage-"));
 try{
  const path=join(dir,"stage.json");
  const draft={schemaVersion:1,stageId:"S",revision:0,cells:[{x:0,z:0,baseId:"BASE-GRASS"},{x:0,z:0,baseId:"BASE-GRASS"}],placements:[]};
  await assert.rejects(commitStage(path,draft,masters),{code:"MAP2D-ERR-INVALID"});
  assert.equal(await loadSavedStage(path),null);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test("concurrent stage commits across Node processes accept one revision only",async()=>{
 const {execFile}=await import("node:child_process"),{promisify}=await import("node:util");
 const run=promisify(execFile),dir=await mkdtemp(join(tmpdir(),"sr-stage-process-"));
 try{
  const path=join(dir,"stage.json"),moduleUrl=new URL("../src/core/stage-store.mjs",import.meta.url).href;
  const draft={schemaVersion:1,stageId:"S",revision:0,cells:[{x:0,z:0,baseId:"BASE-GRASS"}],placements:[]};
  const code=`import {commitStage} from ${JSON.stringify(moduleUrl)};await commitStage(${JSON.stringify(path)},${JSON.stringify(draft)},${JSON.stringify(masters)})`;
  const results=await Promise.allSettled(Array.from({length:4},()=>run(process.execPath,["--input-type=module","-e",code])));
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
  assert.equal((await loadSavedStage(path)).revision,1);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('saved revision produces deterministic ordered derivation job dependencies',()=>{
 const first=stageDerivationJobs({stageId:'STAGE-1',revision:3});
 assert.deepEqual(first.map(j=>j.kind),['optimize','collider','scene']);
 assert.deepEqual(first[0].dependsOn,[]);
 assert.deepEqual(first[1].dependsOn,[first[0].id]);
 assert.deepEqual(first[2].dependsOn,[first[1].id]);
 assert.notEqual(first[0].id,stageDerivationJobs({stageId:'STAGE-1',revision:4})[0].id);
 assert.throws(()=>stageDerivationJobs({stageId:'STAGE-1',revision:0}),/Saved stage revision/);
});

test('adjacent region prefetch reads only persisted revision and rejects stale movement requests',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sr-prefetch-'));
 try{
  const path=join(dir,'stage.json');
  const draft={schemaVersion:1,stageId:'STAGE-P',revision:0,cells:[{x:0,z:0,baseId:'BASE-GRASS'},{x:4,z:4,baseId:'BASE-GRASS'}],placements:[{instanceId:'TREE-P',objectId:'OBJ-TREE',x:1,z:1,rotation:0,elevation:0}]};
  const {saved}=await commitStage(path,draft,masters);
  const near=await prefetchSavedStageRegion(path,masters,{x:0,z:0,radius:2,expectedRevision:saved.revision});
  assert.equal(near.sourceRevision,1);
  assert.equal(near.cells.length,1);
  assert.equal(near.cells[0].x,0);
  assert.equal(near.objects.length,1);
  assert.equal(near.objects[0].instanceId,'TREE-P');
  assert.ok(near.derivationJobs.every(x=>x.id.startsWith('STAGE-P:1:')));
  await assert.rejects(prefetchSavedStageRegion(path,masters,{x:100,z:100,radius:1,expectedRevision:1}),/No saved terrain in prefetch region/);
  await assert.rejects(prefetchSavedStageRegion(path,masters,{x:0,z:0,radius:2,expectedRevision:2}),/Stale prefetch revision/);
  await assert.rejects(prefetchSavedStageRegion(path,masters,{x:0,z:0,radius:-1}),/Invalid prefetch focus/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('movement requires committed prefetched terrain and rejects stale or invented cells',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sr-movement-prefetch-'));
 try{
  const path=join(dir,'stage.json');
  const draft={schemaVersion:1,stageId:'STAGE-M',revision:0,cells:[{x:0,z:0,baseId:'BASE-GRASS'},{x:1,z:0,baseId:'BASE-GRASS'}],placements:[]};
  const {saved}=await commitStage(path,draft,masters);
  const ticket=await prefetchSavedStageRegion(path,masters,{x:0,z:0,radius:2,expectedRevision:saved.revision});
  assert.equal((await validatePrefetchedStageMovement(path,ticket,{targetX:1,targetZ:0})).authorized,true);
  await assert.rejects(validatePrefetchedStageMovement(path,ticket,{targetX:4,targetZ:0}),/outside prefetched region/);
  await assert.rejects(validatePrefetchedStageMovement(path,{...ticket,cells:[{x:4,z:0}]},{targetX:4,targetZ:0}),/outside prefetched region/);
  const next={...saved,placements:[]};
  await commitStage(path,next,masters);
  await assert.rejects(validatePrefetchedStageMovement(path,ticket,{targetX:1,targetZ:0}),/Stale movement prefetch/);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('derivation jobs reject whitespace stage IDs',()=>assert.throws(()=>stageDerivationJobs({stageId:' ',revision:1}),/Saved stage revision/));
test('prefetch rejects excessive radius and malformed expected revision',async()=>{const dir=await mkdtemp(join(tmpdir(),'sr-prefetch-bounds-'));try{const path=join(dir,'stage.json');await commitStage(path,{schemaVersion:1,stageId:'S',revision:0,cells:[{x:0,z:0,baseId:'BASE-GRASS'}],placements:[]},masters);await assert.rejects(prefetchSavedStageRegion(path,masters,{x:0,z:0,radius:10001}),/Invalid prefetch focus/);await assert.rejects(prefetchSavedStageRegion(path,masters,{x:0,z:0,radius:1,expectedRevision:'1'}),/Stale prefetch revision/);}finally{await rm(dir,{recursive:true,force:true})}});
test('movement ticket rejects invalid focus and movement beyond focus',async()=>{const dir=await mkdtemp(join(tmpdir(),'sr-prefetch-focus-'));try{const path=join(dir,'stage.json');await commitStage(path,{schemaVersion:1,stageId:'S',revision:0,cells:[{x:0,z:0,baseId:'BASE-GRASS'},{x:5,z:0,baseId:'BASE-GRASS'}],placements:[]},masters);const ticket=await prefetchSavedStageRegion(path,masters,{x:0,z:0,radius:1});await assert.rejects(validatePrefetchedStageMovement(path,{...ticket,focus:null},{targetX:0,targetZ:0}),/Invalid prefetch ticket focus/);await assert.rejects(validatePrefetchedStageMovement(path,{...ticket,cells:[...ticket.cells,{x:5,z:0,baseId:'BASE-GRASS'}]},{targetX:5,targetZ:0}),/outside prefetched region/);}finally{await rm(dir,{recursive:true,force:true})}});
test('prefetch movement requires exact registered base ID',async()=>{const dir=await mkdtemp(join(tmpdir(),'sr-prefetch-master-'));try{const path=join(dir,'stage.json');await commitStage(path,{schemaVersion:1,stageId:'S',revision:0,cells:[{x:0,z:0,baseId:'BASE-GRASS'}],placements:[]},masters);const ticket=await prefetchSavedStageRegion(path,masters,{x:0,z:0,radius:1});await assert.rejects(validatePrefetchedStageMovement(path,{...ticket,cells:[{...ticket.cells[0],masterId:'FORGED'}]},{targetX:0,targetZ:0}),/not covered/);}finally{await rm(dir,{recursive:true,force:true})}});

test('stage prefetch read waits for a writer lock',async()=>{const {withFileLock}=await import('../src/core/registry-store.mjs');const dir=await mkdtemp(join(tmpdir(),'sr-prefetch-lock-'));try{const path=join(dir,'stage.json');await commitStage(path,{schemaVersion:1,stageId:'S',revision:0,cells:[{x:0,z:0,baseId:'BASE-GRASS'}],placements:[]},masters);let release;const gate=new Promise(r=>release=r);let locked;const ready=new Promise(r=>locked=r);const holding=withFileLock(path,async()=>{locked();await gate});await ready;let settled=false;const prefetch=prefetchSavedStageRegion(path,masters,{x:0,z:0,radius:1}).then(x=>{settled=true;return x});await new Promise(r=>setTimeout(r,20));assert.equal(settled,false);release();await holding;assert.equal((await prefetch).sourceRevision,1);}finally{await rm(dir,{recursive:true,force:true})}});

test('loading an unsaved stage cannot silently derive an empty scene',async()=>{const dir=await mkdtemp(join(tmpdir(),'sr-missing-scene-'));try{await assert.rejects(loadSceneFromSavedStage(join(dir,'missing.json'),masters),/No saved stage/);}finally{await rm(dir,{recursive:true,force:true})}});
