import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {commitStage,loadSavedStage,loadSceneFromSavedStage} from "../src/core/stage-store.mjs";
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
