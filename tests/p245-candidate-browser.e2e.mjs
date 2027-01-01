import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:900,height:600}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const origin='http://127.0.0.1:8767';
 await page.route(origin+'/candidate-inspection/preview.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>body{margin:0}#viewport{height:100vh;position:relative}</style><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script><main id="viewport"></main>'}));
 await page.goto(origin+'/candidate-inspection/preview.html');
 const result=await page.evaluate(async()=>{
  const THREE=await import('three'),{GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
  const {loadRegisteredWalkCharacter}=await import('/src/viewer/registered-walk-character.mjs');
  const {mountWalk3D}=await import('/src/viewer/walk3d-preview.mjs');
  const {importDev2Erindor}=await import('/src/core/dev2-erindor-import.mjs');
  const json=async p=>{const r=await fetch(p);if(!r.ok)throw Error(p+' '+r.status);return r.json()};
  const d=await json('/data/migration/dev2-character-audio/p245-docking-candidate-manifest.json');
  const body=await json('/design/walk3d-inspection-character.json');
  const id=d.characterCandidateId,model=d.assetCandidateId;
  const motions=body.motionMasters.map(m=>({...m,id:m.id.replace('DEV2-R53','P245-CANDIDATE'),modelId:model}));
  const profile={characterMaster:{...body.characterMaster,id,modelId:model,motionIds:Object.fromEntries(Object.entries(body.characterMaster.motionIds).map(([k,v])=>[k,v.replace('DEV2-R53','P245-CANDIDATE')]))},
   modelAsset:{id:model,assetPath:'candidate-inspection/P245_DOCKED_CANDIDATE.glb',qualityStatus:'test-only',formalPlacementAllowed:false},motionMasters:motions};
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x182331);
  const ch=await loadRegisteredWalkCharacter({THREE,GLTFLoader,scene,...profile,assetBaseUrl:'../'});
  const attach=ch.root.getObjectByName('P245_DockingCandidate_HeadAttachment');
  if(!attach?.parent?.isBone||!attach.children.length)throw Error('P245 head is not attached to actual body bone');
  const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(900,600);renderer.setPixelRatio(1);
  const viewport=document.querySelector('#viewport');viewport.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff,0x303030,2.5));
  const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(2,4,5);scene.add(light);
  const camera=new THREE.PerspectiveCamera(36,1.5,.01,100);
  camera.position.set(0,1.15,3.5);camera.lookAt(0,.84,0);
  const state={x:0,z:0,footY:0,yaw:0,moving:false,grounded:true};
  ch.update(state,.1);ch.root.updateMatrixWorld(true);renderer.render(scene,camera);
  window.__candidate={THREE,ch,renderer,scene,camera,state,attach,profile,mountWalk3D,importDev2Erindor,json};
  return {bone:attach.parent.name,headChildren:attach.children.length,motionId:ch.getActiveMotionId(),triangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls};
 });
 assert.equal(result.motionId,'MOT-P245-CANDIDATE-IDLE');
 console.log('P245_CANDIDATE_RENDER',JSON.stringify(result));
 await page.screenshot({path:'candidate-inspection/front-full.png'});
 const inspection=await page.evaluate(()=>{
  const {ch,attach,state,renderer,scene,camera,THREE}=window.__candidate;
  const pos=new THREE.Vector3();attach.getWorldPosition(pos);
  camera.position.set(pos.x,pos.y+.10,pos.z+.65);camera.lookAt(pos.x,pos.y+.09,pos.z);
  renderer.render(scene,camera);
  return {headWorldPosition:pos.toArray()};
 });
 console.log('P245_CANDIDATE_HEAD',JSON.stringify(inspection));
 await page.screenshot({path:'candidate-inspection/front-head.png'});
 const motion=await page.evaluate(()=>{
  const {ch,state,attach,renderer,scene,camera}=window.__candidate;
  ch.root.updateMatrixWorld(true);const before=attach.matrixWorld.toArray();
  for(let i=0;i<20;i++){ch.update({...state,moving:true},.05);ch.root.updateMatrixWorld(true);}
  const changed=attach.matrixWorld.toArray().some((n,i)=>Math.abs(n-before[i])>1e-6),walk=ch.getActiveMotionId();
  const attack=ch.attack();ch.update({...state,moving:false},.1);
  renderer.render(scene,camera);return {changed,walk,attack,attackMotion:ch.getActiveMotionId()};
 });
 assert.ok(motion.changed);assert.equal(motion.walk,'MOT-P245-CANDIDATE-WALK');assert.equal(motion.attack,true);assert.equal(motion.attackMotion,'MOT-P245-CANDIDATE-SLASH-DOWN');
 console.log('P245_CANDIDATE_MOTION',JSON.stringify(motion));await page.screenshot({path:'candidate-inspection/attack.png'});
 await page.evaluate(async()=>{
  const {ch,renderer,profile,mountWalk3D,importDev2Erindor,json}=window.__candidate;const THREE=window.__candidate.THREE;
  ch.dispose();renderer.dispose();document.querySelector('#viewport').replaceChildren();
  const stage=await json('/data/migration/erindor-test-stage.json');
  const [runtime,uiMaster,eventBindings,bases,sectors,roads,locations,manifest]=await Promise.all(['/design/walk3d-runtime-masters.json','/design/ui-atomic-masters.json','/design/event-program-bindings.json',...['bases','sectors','roads','locations','manifest'].map(k=>'/'+stage.sourceFiles[k])].map(json));
  const data=importDev2Erindor({bases,sectors,roads,locations,manifest});const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
  window.__candidateWalk=await mountWalk3D({characterProfile:profile,GLTFLoader,assetBaseUrl:'../',container:document.querySelector('#viewport'),THREE,stage:{...stage,heightfield:data.heightfield,spawn:data.spawn},runtime,uiMaster,eventBindings,storage:localStorage,onError:e=>{window.__candidateError=e.message},onState:({state,motionId})=>{window.__candidateState={...state,motionId}}});
 });
 await page.waitForFunction(()=>window.__candidateState?.motionId==='MOT-P245-CANDIDATE-IDLE',null,{timeout:60000});
 const lever=page.locator('[data-ui-master-id="UI-GAME-LEVER"]'),box=await lever.boundingBox();assert.ok(box);
 const prior=await page.evaluate(()=>window.__candidateState.z);
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2,box.y+box.height*.05);
 await page.waitForFunction(p=>window.__candidateState?.motionId==='MOT-P245-CANDIDATE-WALK'&&window.__candidateState.z<p-.2&&window.__candidateState.grounded===true,prior,{timeout:30000});
 await page.screenshot({path:'candidate-inspection/erindor-walk.png'});await page.mouse.up();
 assert.equal(await page.evaluate(()=>window.__candidateError??null),null);
 assert.deepEqual(errors,[]);console.log('P245_CANDIDATE_WALK_PASS');
}finally{await browser.close()}
