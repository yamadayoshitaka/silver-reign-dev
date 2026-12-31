import test from "node:test";
import assert from "node:assert/strict";
import {transact} from "../src/core/registry-crud.mjs";
const state={records:[
 {id:"MASTER-OLD",kind:"object",version:1},
 {id:"MASTER-NEW",kind:"object",version:3},
 {id:"INSTANCE",kind:"stage-instance",version:1,stageId:"STAGE",masterId:"MASTER-OLD",masterVersion:1,transform:{x:1,y:0,z:2},references:["MASTER-OLD"]}
]};
test("deleting old master rebinds stage instance ID and pinned master version",()=>{
 const {state:next}=transact(state,{type:"delete",id:"MASTER-OLD",expectedVersion:1,confirmImpact:true,replacements:[{dependentId:"INSTANCE",action:"rebind",toId:"MASTER-NEW"}]});
 const instance=next.records.find(r=>r.id==="INSTANCE");
 assert.equal(instance.masterId,"MASTER-NEW");assert.equal(instance.masterVersion,3);
 assert.deepEqual(instance.references,["MASTER-NEW"]);assert.equal(instance.version,2);
 assert.equal(next.records.some(r=>r.id==="MASTER-OLD"),false);
 assert.equal(state.records[2].masterId,"MASTER-OLD");
});
test("invalid master replacement is rejected atomically",()=>{
 assert.throws(()=>transact(state,{type:"delete",id:"MASTER-OLD",expectedVersion:1,confirmImpact:true,replacements:[{dependentId:"INSTANCE",action:"rebind",toId:"INSTANCE"}]}),{code:"INVALID_INSTANCE_MASTER"});
 assert.equal(state.records.length,3);
});
