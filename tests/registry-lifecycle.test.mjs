import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRegistryStore} from "../src/core/registry-store.mjs";
import {inspectDelete} from "../src/core/registry-crud.mjs";
test("actual persistent CRUD: material -> object -> stage instance, update and dependency-aware deletion",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"sr-lifecycle-"));
 try{
  const file=join(dir,"registries","objects.json");
  const db=createRegistryStore(file);
  await db.apply({type:"create",record:{id:"MAT-STONE",kind:"material",name:"stone",references:[]}});
  await db.apply({type:"create",record:{id:"MAT-WOOD",kind:"material",name:"wood",references:[]}});
  await db.apply({type:"create",record:{id:"OBJ-TREE",kind:"object",name:"tree",references:[{targetId:"MAT-WOOD",required:true}]}});
  await db.apply({type:"create",record:{id:"INST-TREE-001",kind:"stage-instance",stageId:"STAGE-001",masterId:"OBJ-TREE",masterVersion:1,transform:{x:1,y:0,z:2},x:1,z:2,references:[{targetId:"OBJ-TREE",required:true}]}});
  assert.equal(inspectDelete(await db.read(),"OBJ-TREE").tier,2);
  await assert.rejects(db.apply({type:"delete",id:"OBJ-TREE",expectedVersion:1}),{code:"DEPENDENCY_CONFIRM_REQUIRED"});
  await db.apply({type:"update",id:"INST-TREE-001",expectedVersion:1,patch:{x:10,z:20}});
  assert.equal((await createRegistryStore(file).apply({type:"read",id:"INST-TREE-001"})).x,10);
  await db.apply({type:"delete",id:"MAT-WOOD",expectedVersion:1,confirmImpact:true,replacements:[{dependentId:"OBJ-TREE",action:"rebind",toId:"MAT-STONE"}]});
  assert.deepEqual((await db.apply({type:"read",id:"OBJ-TREE"})).references,[{targetId:"MAT-STONE",required:true}]);
  await db.apply({type:"delete",id:"OBJ-TREE",expectedVersion:2,confirmImpact:true,replacements:[{dependentId:"INST-TREE-001",action:"delete"}]});
  const saved=await createRegistryStore(file).read();
  assert.deepEqual(saved.records.map(x=>x.id),["MAT-STONE"]);
  assert.deepEqual(saved.tombstones.map(x=>x.id),["MAT-WOOD","INST-TREE-001","OBJ-TREE"]);
 }finally{await rm(dir,{recursive:true,force:true})}
});
