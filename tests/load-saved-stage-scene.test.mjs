import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {commitStage} from "../src/core/stage-store.mjs";
import {displaySavedStage} from "../src/viewer/load-saved-stage-scene.mjs";
class Group{constructor(){this.children=[];this.position={set:(...v)=>this.xyz=v};this.rotation={}}add(x){this.children.push(x)}}
class Loader{load(path,ok){ok({scene:{path}})}}
test("actual persisted 2D save becomes registered 3D scene without unsaved edits",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"sr-e2e-"));
 try{
  const stageFile=join(dir,"stage.json");
  const masters={terrain:{"T":{}},object:{"O":{qualityStatus:"approved"}}};
  const draft={schemaVersion:1,stageId:"S",revision:0,cells:[{x:0,z:0,baseId:"T"}],placements:[{instanceId:"I",objectId:"O",x:3,z:4,rotation:0,elevation:0}]};
  await commitStage(stageFile,draft,masters);
  draft.placements[0].x=99;
  const registry={records:[{id:"T",kind:"terrain"},{id:"O",kind:"object",qualityStatus:"approved",references:[{targetId:"G"}]},{id:"G",kind:"geometry",assetPath:"assets/models/registered.glb"}]};
  const scene={children:[],add(x){this.children.push(x)},remove(x){this.children=this.children.filter(y=>y!==x)}};
  const out=await displaySavedStage({stageFile,masters,registry,THREE:{Group},GLTFLoader:Loader,scene});
  assert.equal(out.sourceRevision,1);assert.equal(scene.children.length,1);
  assert.deepEqual(scene.children[0].xyz,[3,0,4]);assert.equal(scene.children[0].children[0].path,"assets/models/registered.glb");
  out.rendered.dispose();assert.equal(scene.children.length,0);
 }finally{await rm(dir,{recursive:true,force:true})}
});
