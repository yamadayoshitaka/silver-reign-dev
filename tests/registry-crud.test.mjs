import test from "node:test";import assert from "node:assert/strict";import {transact,inspectDelete,inspectUpdate} from "../src/core/registry-crud.mjs";
const base={records:[{id:"MAT-A",version:1,references:[]},{id:"OBJ-A",version:1,references:[{targetId:"MAT-A",required:true}]}]};
test("create, read, update with version",()=>{const a=transact(base,{type:"create",record:{id:"MAT-B",references:[]}}).state;assert.equal(transact(a,{type:"read",id:"MAT-B"}).result.version,1);const b=transact(a,{type:"update",id:"MAT-B",expectedVersion:1,patch:{label:"new"}}).state;assert.equal(b.records.find(r=>r.id==="MAT-B").version,2)});
test("reject broken reference on create",()=>assert.throws(()=>transact(base,{type:"create",record:{id:"BAD",references:["MISSING"]}}),{code:"BROKEN_REFERENCE"}));
test("reject stale update",()=>assert.throws(()=>transact(base,{type:"update",id:"MAT-A",expectedVersion:2,patch:{label:"x"}}),{code:"VERSION_CONFLICT"}));
test("dependency tier and deletion gate",()=>{assert.equal(inspectDelete(base,"MAT-A").tier,2);assert.throws(()=>transact(base,{type:"delete",id:"MAT-A",expectedVersion:1}),{code:"DEPENDENCY_CONFIRM_REQUIRED"})});
test("explicit rebind then delete",()=>{const s=transact({...base,records:[...base.records,{id:"MAT-B",version:1,references:[]}]},{type:"delete",id:"MAT-A",expectedVersion:1,confirmImpact:true,replacements:[{dependentId:"OBJ-A",action:"rebind",toId:"MAT-B"}]}).state;assert.deepEqual(s.records.find(r=>r.id==="OBJ-A").references,[{targetId:"MAT-B",required:true}]);assert.equal(s.tombstones[0].id,"MAT-A")});
test("optional dependency detach",()=>{const s={records:[{id:"A",version:1,references:[]},{id:"B",version:1,references:[{targetId:"A",required:false}]}]};assert.equal(inspectDelete(s,"A").tier,1);assert.equal(transact(s,{type:"delete",id:"A",expectedVersion:1,confirmImpact:true,replacements:[{dependentId:"B",action:"detach"}]}).state.records.length,1)});
test("protected record deletion refused",()=>assert.throws(()=>transact({records:[{id:"A",version:1,references:[],protected:true}]},{type:"delete",id:"A",expectedVersion:1}),{code:"PROTECTED_ASSET"}));

test("protected dependent cannot be deleted by an otherwise approved cascade",()=>{
 const state={records:[{id:"A",version:1,references:[]},{id:"B",version:1,references:["A"],protected:true}]};
 assert.throws(()=>transact(state,{type:"delete",id:"A",expectedVersion:1,confirmImpact:true,replacements:[{dependentId:"B",action:"delete"}]}),{code:"PROTECTED_ASSET"});
 assert.throws(()=>transact(state,{type:"update",id:"B",expectedVersion:1,patch:{protected:false}}),{code:"PROTECTED_ASSET"});
});

test("active runtime reference chains require explicit impact confirmation",()=>{
 const state={records:[{id:"MOTION",kind:"motion",version:2,references:[]},{id:"ACTION",kind:"action",version:1,references:["MOTION"]},{id:"CHAR",kind:"character",version:3,runtimeActive:true,references:["ACTION"]}]};
 const preview=inspectUpdate(state,"MOTION",{clipName:"idle"});
 assert.deepEqual(preview.dependents.map(x=>[x.id,x.via,x.runtimeActive]),[["ACTION","MOTION",false],["CHAR","ACTION",true]]);
 assert.throws(()=>transact(state,{type:"update",id:"MOTION",expectedVersion:2,patch:{clipName:"idle"}}),{code:"RUNTIME_IMPACT_CONFIRM_REQUIRED"});
 assert.equal(transact(state,{type:"update",id:"MOTION",expectedVersion:2,patch:{clipName:"idle"},confirmImpact:true}).result.version,3);
 assert.throws(()=>transact(state,{type:"update",id:"MOTION",expectedVersion:1,patch:{clipName:"idle"},confirmImpact:true}),{code:"VERSION_CONFLICT"});
});

test("active stage instance must match registered master version",()=>{
 const state={records:[{id:"MASTER",kind:"geometry",assetPath:"assets/model.glb",version:2,references:[]},{id:"INSTANCE",kind:"stage-instance",stageId:"STAGE",masterId:"MASTER",masterVersion:1,version:1,runtimeActive:true,transform:{x:0,y:0,z:0},references:["MASTER"]}]};
 assert.throws(()=>transact(state,{type:"read",id:"INSTANCE"}),{code:"STALE_RUNTIME_MASTER_VERSION"});
 state.records[1].runtimeActive=false;
 assert.equal(transact(state,{type:"read",id:"INSTANCE"}).result.masterVersion,1);
});

test("protected registration requires explicit approval",()=>{
 assert.throws(()=>transact(base,{type:"create",record:{id:"PROTECTED",protected:true,references:[]}}),{code:"PROTECTED_ASSET"});
 assert.equal(transact(base,{type:"create",record:{id:"PROTECTED",protected:true,references:[]},protectedApproval:true}).result.protected,true);
});
test("cascade cannot silently rebind a protected dependent",()=>{
 const s={records:[{id:"A",version:1,references:[]},{id:"B",version:1,references:[]},{id:"P",version:1,protected:true,references:["A"]}]};
 assert.throws(()=>transact(s,{type:"delete",id:"A",expectedVersion:1,confirmImpact:true,replacements:[{dependentId:"P",action:"rebind",toId:"B"}]}),{code:"PROTECTED_ASSET"});
});
test("rebind requires an existing registered replacement",()=>{
 assert.throws(()=>transact(base,{type:"delete",id:"MAT-A",expectedVersion:1,confirmImpact:true,replacements:[{dependentId:"OBJ-A",action:"rebind",toId:"UNKNOWN"}]}),{code:"INVALID_DEPENDENCY_PLAN"});
});

test("reject whitespace IDs and kinds",()=>{assert.throws(()=>transact(base,{type:"create",record:{id:"  ",references:[]}}),{code:"DUPLICATE_OR_INVALID"});assert.throws(()=>transact(base,{type:"create",record:{id:"X",kind:" ",references:[]}}),{code:"INVALID_RECORD_KIND"})});
test("reject whitespace and malformed reference objects",()=>{for(const references of [[" "],[{targetId:"A",required:"false"}],[{targetId:"A",required:null}]])assert.throws(()=>transact(base,{type:"create",record:{id:"X",references}}),{code:"INVALID_REFERENCES"})});
test("reject whitespace geometry asset path",()=>assert.throws(()=>transact(base,{type:"create",record:{id:"G",kind:"geometry",assetPath:" ",references:[]}}),{code:"INVALID_ASSET_PATH"}));
test("protecting existing record requires explicit approval",()=>{assert.throws(()=>transact(base,{type:"update",id:"MAT-A",expectedVersion:1,patch:{protected:true}}),{code:"PROTECTED_ASSET"});assert.equal(transact(base,{type:"update",id:"MAT-A",expectedVersion:1,patch:{protected:true},protectedApproval:true}).result.protected,true)});
test("active record cannot be deleted",()=>assert.throws(()=>transact({records:[{id:"LIVE",version:1,runtimeActive:true,references:[]}]},{type:"delete",id:"LIVE",expectedVersion:1}),{code:"ACTIVE_RECORD_DELETE"}));
test("active dependent cannot be detached by cascade",()=>{const state={records:[{id:"A",version:1,references:[]},{id:"LIVE",version:1,runtimeActive:true,references:[{targetId:"A",required:false}]}]};assert.throws(()=>transact(state,{type:"delete",id:"A",expectedVersion:1,confirmImpact:true,replacements:[{dependentId:"LIVE",action:"detach"}]}),{code:"ACTIVE_DEPENDENT"})});
