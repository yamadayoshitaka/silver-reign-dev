import test from "node:test";
import assert from "node:assert/strict";
import {transact} from "../src/core/registry-crud.mjs";
const state={records:[{id:"MASTER",version:1,kind:"object",references:[]}]};
const instance={id:"INSTANCE",kind:"stage-instance",stageId:"STAGE-1",masterId:"MASTER",masterVersion:1,transform:{x:0,y:0,z:0},references:[{targetId:"MASTER",required:true}]};
test("typed stage instance with actual master reference accepted",()=>assert.equal(transact(state,{type:"create",record:instance}).result.id,"INSTANCE"));
test("stage instance missing stage ID rejected",()=>{const {stageId,...bad}=instance;assert.throws(()=>transact(state,{type:"create",record:bad}),{code:"INVALID_INSTANCE"})});
test("stage instance requires actual master reference",()=>assert.throws(()=>transact(state,{type:"create",record:{...instance,references:[]}}),{code:"MISSING_MASTER_REFERENCE"}));
test("invalid coordinates rejected",()=>assert.throws(()=>transact(state,{type:"create",record:{...instance,transform:{x:Infinity,y:0,z:0}}}),{code:"INVALID_TRANSFORM"}));
test("geometry requires real path field",()=>assert.throws(()=>transact(state,{type:"create",record:{id:"G",kind:"geometry",references:[]}}),{code:"INVALID_ASSET_PATH"}));

test("future master version rejected",()=>assert.throws(()=>transact(state,{type:"create",record:{...instance,masterVersion:99}}),{code:"FUTURE_MASTER_VERSION"}));
test("instance cannot reference another stage instance as master",()=>{
 const s=transact(state,{type:"create",record:instance}).state;
 assert.throws(()=>transact(s,{type:"create",record:{...instance,id:"INSTANCE-2",masterId:"INSTANCE",references:[{targetId:"INSTANCE",required:true}]}}),{code:"INVALID_INSTANCE_MASTER"});
});
