import test from "node:test";
import assert from "node:assert/strict";
import {renderRegisteredScene} from "../src/viewer/render-scene-three.mjs";
class Group{constructor(){this.children=[];this.position={set:(...v)=>this.xyz=v};this.rotation={};}add(x){this.children.push(x)}}
class Loader{load(path,resolve){resolve({scene:{path}})}}
test("generic Three adapter attaches registered GLB instance with 2D-derived transform",async()=>{
 const scene={children:[],add(x){this.children.push(x)},remove(x){this.children=this.children.filter(v=>v!==x)}};
 const plan={sourceRevision:2,objects:[{instanceId:"I-1",transform:{x:4,z:6,rotation:0.5,elevation:2},geometry:[{assetPath:"assets/models/rock.glb"}]}]};
 const result=await renderRegisteredScene({THREE:{Group},GLTFLoader:Loader,scene,plan});
 assert.equal(result.sourceRevision,2);assert.deepEqual(scene.children[0].xyz,[4,2,6]);assert.equal(scene.children[0].rotation.y,0.5);assert.equal(scene.children[0].children[0].path,"assets/models/rock.glb");
 result.dispose();assert.equal(scene.children.length,0);
});
test("rejects unsafe paths and leaves scene unchanged",async()=>{
 const scene={children:[],add(x){this.children.push(x)},remove(x){this.children=this.children.filter(v=>v!==x)}};
 await assert.rejects(renderRegisteredScene({THREE:{Group},GLTFLoader:Loader,scene,plan:{sourceRevision:1,objects:[{instanceId:"I",geometry:[{assetPath:"../secret.glb"}]}]}}),/unsafe/);
 assert.equal(scene.children.length,0);
});

test("rejects embedded traversal and dot-segments in registered GLB path",async()=>{
 for(const path of ["assets/../secret.glb","assets/./tree.glb","assets//tree.glb","/assets/tree.glb"]){
  const scene={children:[],add(x){this.children.push(x)},remove(x){this.children=this.children.filter(v=>v!==x)}};
  await assert.rejects(renderRegisteredScene({THREE:{Group},GLTFLoader:Loader,scene,plan:{sourceRevision:1,objects:[{instanceId:"I",geometry:[{assetPath:path}]}]}}),/unsafe/);
  assert.equal(scene.children.length,0);
 }
});

test("registered PBR material is applied to loaded GLB meshes",async()=>{
 const mesh={isMesh:true,material:null};
 const THREE={Group:class{constructor(){this.position={set(){}};this.rotation={};this.children=[]}add(x){this.children.push(x)}},MeshStandardMaterial:class{constructor(props){Object.assign(this,props)}}};
 const GLTFLoader=class{load(url,resolve){resolve({scene:{traverse(fn){fn(mesh)}}})}};
 const scene={added:[],add(x){this.added.push(x)},remove(){}};
 await renderRegisteredScene({THREE,GLTFLoader,scene,plan:{sourceRevision:1,objects:[{instanceId:"i",geometry:[{assetPath:"assets/models/registered.glb"}],materials:[{id:"M",pbr:{color:"#aabbcc",metalness:0.3,roughness:0.7}}]}]}});
 assert.equal(mesh.material.color,"#aabbcc");assert.equal(mesh.material.metalness,0.3);assert.equal(mesh.material.roughness,0.7);
});

test("generated PBR resources are disposed exactly once",async()=>{
 let disposed=0;const mesh={isMesh:true};
 const THREE={Group:class{constructor(){this.position={set(){}};this.rotation={}}add(){}},MeshStandardMaterial:class{dispose(){disposed++}}};
 const GLTFLoader=class{load(url,ok){ok({scene:{traverse(fn){fn(mesh)}}})}};
 const scene={add(){},remove(){}};
 const handle=await renderRegisteredScene({THREE,GLTFLoader,scene,plan:{sourceRevision:1,objects:[{instanceId:"i",geometry:[{assetPath:"assets/models/registered.glb"}],materials:[{id:"m",pbr:{}}]}]}});
 handle.dispose();handle.dispose();assert.equal(disposed,1);
});

test("partial GLB failure disposes created PBR resources and rolls back all scene roots",async()=>{
 let disposed=0,loads=0,removed=0;
 const THREE={Group:class{constructor(){this.position={set(){}};this.rotation={}}add(){}},MeshStandardMaterial:class{dispose(){disposed++}}};
 const GLTFLoader=class{load(url,ok,progress,fail){loads++;if(loads===2)fail(Error("asset unavailable"));else ok({scene:{traverse(fn){fn({isMesh:true})}}})}};
 const scene={add(){},remove(){removed++}};
 await assert.rejects(renderRegisteredScene({THREE,GLTFLoader,scene,plan:{sourceRevision:1,objects:[{instanceId:"i",geometry:[{assetPath:"assets/models/one.glb"},{assetPath:"assets/models/two.glb"}],materials:[{id:"m",pbr:{}}]}]}}),/asset unavailable/);
 assert.equal(disposed,1);assert.equal(removed,1);
});

test("invalid registered PBR values fail without attaching scene objects",async()=>{
 const scene={children:[],add(x){this.children.push(x)},remove(x){this.children=this.children.filter(y=>y!==x)}};
 const THREE={Group,MeshStandardMaterial:class{constructor(){throw Error("should not allocate")}}};
 for(const pbr of [{roughness:Infinity},{metalness:-0.1},{opacity:1.5}]){
  await assert.rejects(renderRegisteredScene({THREE,GLTFLoader:Loader,scene,plan:{sourceRevision:1,objects:[{instanceId:"I",geometry:[{assetPath:"assets/models/a.glb"}],materials:[{id:"M",pbr}]}]}}),/invalid registered PBR/);
  assert.equal(scene.children.length,0);
 }
});
