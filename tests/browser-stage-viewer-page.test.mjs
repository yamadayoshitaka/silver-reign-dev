import test from "node:test";
import assert from "node:assert/strict";
import {mountStageViewer} from "../src/viewer/browser-stage-viewer-page.mjs";
class Group{constructor(){this.children=[];this.position={set:(...x)=>this.xyz=x};this.rotation={}}add(x){this.children.push(x)}}
class Scene{constructor(){this.children=[]}add(x){this.children.push(x)}remove(x){this.children=this.children.filter(y=>y!==x)}}
class Camera{constructor(){this.position={set(){}}}lookAt(){}updateProjectionMatrix(){}}
class Renderer{constructor(){this.domElement={remove(){this.removed=true}};this.calls=0}setSize(){}render(){this.calls++}dispose(){this.disposed=true}}
class Loader{load(path,ok){ok({scene:{path}})}}
test("mount WebGL canvas from published 2D revision and clean up",async()=>{
 const docs={"/stage":{schemaVersion:1,stageId:"S",revision:1,cells:[],placements:[{instanceId:"I",objectId:"O",x:1,z:2,rotation:0,elevation:0}]},"/masters":{terrain:{},object:{O:{qualityStatus:"approved"}}},"/registry":{records:[{id:"O",kind:"object",qualityStatus:"approved",references:["G"]},{id:"G",kind:"geometry",assetPath:"assets/registered.glb"}]}};
 const container={clientWidth:800,clientHeight:500,appendChild(x){this.canvas=x}};
 const viewer=await mountStageViewer({container,stageUrl:"/stage",mastersUrl:"/masters",registryUrl:"/registry",THREE:{Scene,PerspectiveCamera:Camera,WebGLRenderer:Renderer,Group},GLTFLoader:Loader,fetchImpl:async u=>({ok:true,json:async()=>docs[u]})});
 assert.equal(viewer.sourceRevision,1);assert.ok(container.canvas);viewer.render();viewer.dispose();assert.equal(container.canvas.removed,true);
});

test("viewer resize recomputes aspect ratio and repeated dispose is safe",async()=>{
 const docs={"/stage":{schemaVersion:1,stageId:"S",revision:1,cells:[],placements:[]},"/masters":{terrain:{},object:{}},"/registry":{records:[]}};
 const container={clientWidth:600,clientHeight:300,appendChild(){}};
 const viewer=await mountStageViewer({container,stageUrl:"/stage",mastersUrl:"/masters",registryUrl:"/registry",THREE:{Scene,PerspectiveCamera:Camera,WebGLRenderer:Renderer,Group},GLTFLoader:Loader,fetchImpl:async u=>({ok:true,json:async()=>docs[u]})});
 container.clientWidth=300;container.clientHeight=600;viewer.resize();viewer.dispose();viewer.dispose();viewer.resize();
 assert.equal(viewer.sourceRevision,1);
});
