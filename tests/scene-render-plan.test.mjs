import test from "node:test";
import assert from "node:assert/strict";
import {buildSceneRenderPlan} from "../src/core/scene-render-plan.mjs";
const scene={stageId:"S",sourceRevision:1,terrain:[{x:0,z:0,masterId:"T"}],objects:[{instanceId:"I",masterId:"O",transform:{x:1,z:2,rotation:0,elevation:0}}]};
const registry={records:[{id:"T",kind:"terrain"},{id:"O",kind:"object",qualityStatus:"approved",references:[{targetId:"G"},{targetId:"M"}]},{id:"G",kind:"geometry",assetPath:"assets/models/tree.glb"},{id:"M",kind:"material",pbr:{roughness:0.8}}]};
test("saved stage renders via registered geometry and material IDs",()=>{const plan=buildSceneRenderPlan(scene,registry);assert.equal(plan.objects[0].geometry[0].assetPath,"assets/models/tree.glb");assert.equal(plan.objects[0].materials[0].pbr.roughness,0.8);assert.equal(plan.sourceRevision,1)});
test("no unsaved stage render",()=>assert.throws(()=>buildSceneRenderPlan({...scene,sourceRevision:0},registry),{code:"UNSAVED_SCENE"}));
test("missing registered geometry fails rather than hardcoding fallback",()=>assert.throws(()=>buildSceneRenderPlan(scene,{records:registry.records.filter(r=>r.id!=="G")}),{code:"BROKEN_REFERENCE"}));
test("unapproved master is not rendered",()=>assert.throws(()=>buildSceneRenderPlan(scene,{records:registry.records.map(r=>r.id==="O"?{...r,qualityStatus:"candidate"}:r)}),{code:"UNAPPROVED_MASTER"}));

test("duplicate master IDs cannot silently override registered assets",()=>assert.throws(()=>buildSceneRenderPlan(scene,{records:[...registry.records,{...registry.records[2],assetPath:"assets/models/other.glb"}]}),{code:"DUPLICATE_MASTER"}));
test("scene objects require a stable instance ID",()=>assert.throws(()=>buildSceneRenderPlan({...scene,objects:[{...scene.objects[0],instanceId:""}]},registry),{code:"INVALID_INSTANCE"}));

test("duplicate scene instance IDs cannot alias two rendered objects",()=>assert.throws(()=>buildSceneRenderPlan({...scene,objects:[scene.objects[0],{...scene.objects[0]}]},registry),{code:"INVALID_INSTANCE"}));
test("nonfinite and absent saved transforms cannot enter renderer",()=>{
 assert.throws(()=>buildSceneRenderPlan({...scene,objects:[{...scene.objects[0],transform:{x:Infinity,z:2,rotation:0,elevation:0}}]},registry),{code:"INVALID_TRANSFORM"});
 assert.throws(()=>buildSceneRenderPlan({...scene,objects:[{...scene.objects[0],transform:null}]},registry),{code:"INVALID_TRANSFORM"});
});
