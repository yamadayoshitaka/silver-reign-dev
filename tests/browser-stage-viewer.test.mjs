import test from "node:test";
import assert from "node:assert/strict";
import {displayPublishedStage} from "../src/viewer/browser-stage-viewer.mjs";
class Group{constructor(){this.children=[];this.position={set:(...x)=>this.xyz=x};this.rotation={}}add(x){this.children.push(x)}}
class Loader{load(path,ok){ok({scene:{path}})}}
const docs={
 "/stage.json":{schemaVersion:1,stageId:"S",revision:1,cells:[{x:0,z:0,baseId:"T"}],placements:[{instanceId:"I",objectId:"O",x:7,z:8,rotation:0,elevation:0}]},
 "/masters.json":{terrain:{T:{}},object:{O:{qualityStatus:"approved"}}},
 "/registry.json":{records:[{id:"T",kind:"terrain"},{id:"O",kind:"object",qualityStatus:"approved",references:["G"]},{id:"G",kind:"geometry",assetPath:"assets/tree.glb"}]}
};
const fetchImpl=async url=>({ok:!!docs[url],status:docs[url]?200:404,json:async()=>docs[url]});
const base={stageUrl:"/stage.json",mastersUrl:"/masters.json",registryUrl:"/registry.json",fetchImpl,THREE:{Group},GLTFLoader:Loader};
test("browser loads published saved 2D and registered GLB plan",async()=>{
 const scene={children:[],add(x){this.children.push(x)},remove(x){this.children=this.children.filter(y=>y!==x)}};
 const result=await displayPublishedStage({...base,scene});
 assert.equal(result.sourceRevision,1);assert.deepEqual(scene.children[0].xyz,[7,0,8]);
 assert.equal(scene.children[0].children[0].path,"assets/tree.glb");
 result.rendered.dispose();assert.equal(scene.children.length,0);
});
test("browser rejects missing published stage",async()=>{
 await assert.rejects(displayPublishedStage({...base,stageUrl:"/missing.json",scene:{}}),/failed to load/);
});
test("browser rejects unsaved stage revision",async()=>{
 const fetchUnsaved=async url=>({ok:true,json:async()=>url==="/stage.json"?{...docs[url],revision:0}:docs[url]});
 await assert.rejects(displayPublishedStage({...base,fetchImpl:fetchUnsaved,scene:{}}),{code:"MAP3D-ERR-NOSAVE"});
});
