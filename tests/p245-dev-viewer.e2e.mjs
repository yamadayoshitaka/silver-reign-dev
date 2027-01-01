import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyP245FallBrowser} from './p245-fall-browser.mjs';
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
  const profile=await json('/design/p245-dev-viewer-character.json');
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x182331);
  const ch=await loadRegisteredWalkCharacter({THREE,GLTFLoader,scene,...profile,assetBaseUrl:'../'});
  const attach=ch.root.getObjectByName('P245_DockingCandidate_HeadAttachment');
  if(!attach?.parent?.isBone||!attach.children.length)throw Error('P245 head is not attached to actual body bone');
  const seam=ch.root.getObjectByName('P245_NeckTransition_Skinned');
  if(!seam?.isSkinnedMesh||seam.geometry.attributes.position.count!==960||!seam.geometry.attributes.skinWeight||!seam.geometry.attributes.skinIndex) throw Error('Actual merged neck bridge is missing or unskinned');
  const seamTopLocal=()=>{const p=seam.getVertexPosition(0,new THREE.Vector3());return attach.worldToLocal(seam.localToWorld(p)).toArray()};
  const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(900,600);renderer.setPixelRatio(1);
  const viewport=document.querySelector('#viewport');viewport.append(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff,0x303030,2.5));
  const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(2,4,5);scene.add(light);
  const camera=new THREE.PerspectiveCamera(36,1.5,.01,100);
  camera.position.set(0,1.15,3.5);camera.lookAt(0,.84,0);
  const state={x:0,z:0,footY:0,yaw:0,moving:false,grounded:true};
  ch.update(state,.1);ch.root.updateMatrixWorld(true);renderer.render(scene,camera);
  window.__candidate={THREE,ch,renderer,scene,camera,state,attach,seam,seamTopLocal,profile,mountWalk3D,importDev2Erindor,json};
  return {bone:attach.parent.name,headChildren:attach.children.length,motionId:ch.getActiveMotionId(),neckVertices:seam.geometry.attributes.position.count,neckSkinBones:seam.skeleton.bones.length,triangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls};
 });
 assert.equal(result.motionId,'MOT-P245-DEV-IDLE');assert.ok(result.triangles<=430000);assert.ok(result.drawCalls<=450);assert.equal(result.neckVertices,960);assert.equal(result.neckSkinBones,2);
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
 const reviewFrames=[{view:'front',sha256:createHash('sha256').update(await page.screenshot({path:'candidate-inspection/front-head.png'})).digest('hex')}];
 for(const [view,angle] of [['side',Math.PI/2],['back',Math.PI]]){
  await page.evaluate(angle=>{
   const {attach,renderer,scene,camera,THREE}=window.__candidate;
   const pos=attach.getWorldPosition(new THREE.Vector3());
   camera.position.set(pos.x+Math.sin(angle)*.65,pos.y+.10,pos.z+Math.cos(angle)*.65);
   camera.lookAt(pos.x,pos.y+.09,pos.z);renderer.render(scene,camera);
  },angle);
  reviewFrames.push({view,sha256:createHash('sha256').update(await page.screenshot({path:'candidate-inspection/'+view+'-head.png'})).digest('hex')});
 }
 await page.evaluate(()=>{
  const {attach,renderer,scene,camera,THREE}=window.__candidate;
  const pos=attach.getWorldPosition(new THREE.Vector3());
  camera.position.set(pos.x,pos.y+.10,pos.z+.65);camera.lookAt(pos.x,pos.y+.09,pos.z);renderer.render(scene,camera);
 });
 const motion=await page.evaluate(()=>{
  const {ch,state,attach,seamTopLocal,renderer,scene,camera}=window.__candidate;
  ch.root.updateMatrixWorld(true);const before=attach.matrixWorld.toArray(),topBefore=seamTopLocal();
  for(let i=0;i<20;i++){ch.update({...state,moving:true},.05);ch.root.updateMatrixWorld(true);}
  const changed=attach.matrixWorld.toArray().some((n,i)=>Math.abs(n-before[i])>1e-6),walk=ch.getActiveMotionId();
  const topWalk=seamTopLocal();
  const attack=ch.attack();ch.update({...state,moving:false},.1);ch.root.updateMatrixWorld(true);const topAttack=seamTopLocal();
  const neckTopDrift=Math.max(...topWalk.map((n,i)=>Math.abs(n-topBefore[i])),...topAttack.map((n,i)=>Math.abs(n-topBefore[i])));
  renderer.render(scene,camera);return {changed,neckTopDrift,walk,attack,attackMotion:ch.getActiveMotionId()};
 });
 assert.ok(motion.changed);assert.ok(motion.neckTopDrift<.0005,'neck rim drifted from animated head bone');assert.equal(motion.walk,'MOT-P245-DEV-WALK');assert.equal(motion.attack,true);assert.equal(motion.attackMotion,'MOT-P245-DEV-SLASH-DOWN');
 console.log('P245_CANDIDATE_MOTION',JSON.stringify(motion));
 reviewFrames.push({view:'attack',sha256:createHash('sha256').update(await page.screenshot({path:'candidate-inspection/attack.png'})).digest('hex')});
 assert.equal(new Set(reviewFrames.map(x=>x.sha256)).size,4);
 console.log('P245_NECK_REVIEW_CAPTURE_PASS',JSON.stringify(reviewFrames));
 // Exercise every registered motion against the actual merged GLB, not only walk/attack.
 const clipAudit=await page.evaluate(async()=>{
  const {THREE,profile,state,renderer,scene,camera}=window.__candidate;
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
  const {loadRegisteredWalkCharacter}=await import('/src/viewer/registered-walk-character.mjs');
  const actor=await loadRegisteredWalkCharacter({THREE,GLTFLoader,scene,...profile,assetBaseUrl:'../',externalActionRuntime:true,sampleGroundY:()=>0});
  const rows=[];
  try{
   for(const motion of profile.motionMasters){
    if(!actor.hasClip(motion.clipName))throw Error('Registered clip missing from real GLB: '+motion.clipName);
    if(!actor.playClip(motion.clipName,{restart:true}))throw Error('Cannot play registered clip '+motion.clipName);
    const before=actor.getActiveMotionPoseSignature();
    actor.update(state,.08);actor.root.updateMatrixWorld(true);
    const after=actor.getActiveMotionPoseSignature();
    renderer.render(scene,camera);
    if(actor.getActiveMotionId()!==motion.id||actor.getActiveMotionSource()!=='embedded-glb')
     throw Error('Not playing registered embedded clip '+motion.clipName);
    rows.push({name:motion.clipName,source:actor.getActiveMotionSource(),poseChanged:before!==after});
   }
  }finally{actor.dispose()}
  return rows;
 });
 assert.equal(clipAudit.length,(await page.evaluate(()=>window.__candidate.profile.motionMasters.length)));
 for(const name of ['swim','swim_tread','dive','drown','fall','land']){
  const row=clipAudit.find(r=>r.name===name);
  assert.ok(row&&row.source==='embedded-glb'&&row.poseChanged,'Real skeletal motion did not advance: '+name);
 }
 console.log('P245_ALL_REGISTERED_CLIPS_REAL_PASS',JSON.stringify({total:clipAudit.length,water:clipAudit.filter(r=>['swim','swim_tread','dive','drown'].includes(r.name))}));
 await verifyP245FallBrowser(page);
 await page.evaluate(async()=>{
  const {ch,renderer,profile,mountWalk3D,importDev2Erindor,json}=window.__candidate;const THREE=window.__candidate.THREE;
  ch.dispose();renderer.dispose();document.querySelector('#viewport').replaceChildren();
  const stage=await json('/data/migration/erindor-test-stage.json');
  const [runtime,uiMaster,eventBindings,bases,sectors,roads,locations,manifest]=await Promise.all(['/design/walk3d-runtime-masters.json','/design/ui-atomic-masters.json','/design/event-program-bindings.json',...['bases','sectors','roads','locations','manifest'].map(k=>'/'+stage.sourceFiles[k])].map(json));
  const data=importDev2Erindor({bases,sectors,roads,locations,manifest});const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
  window.__candidateWalk=await mountWalk3D({characterProfile:profile,GLTFLoader,assetBaseUrl:'../',container:document.querySelector('#viewport'),THREE,stage:{...stage,heightfield:data.heightfield,spawn:data.spawn},runtime,uiMaster,eventBindings,storage:localStorage,onError:e=>{window.__candidateError=e.message},onState:({state,motionId})=>{window.__candidateState={...state,motionId}}});
 });
 await page.waitForFunction(()=>window.__candidateState?.motionId==='MOT-P245-DEV-IDLE',null,{timeout:60000});
 const lever=page.locator('[data-ui-master-id="UI-GAME-LEVER"]'),box=await lever.boundingBox();assert.ok(box);
 const prior=await page.evaluate(()=>window.__candidateState.z);
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2,box.y+box.height*.05);
 await page.waitForFunction(p=>window.__candidateState?.motionId==='MOT-P245-DEV-WALK'&&window.__candidateState.z<p-.2&&window.__candidateState.grounded===true,prior,{timeout:30000});
 await page.screenshot({path:'candidate-inspection/erindor-walk.png'});await page.mouse.up();
 assert.equal(await page.evaluate(()=>window.__candidateError??null),null);
 assert.deepEqual(errors,[]);console.log('P245_DEV_WALK_PASS');
 await page.goto(origin+'/prototype/data-driven/erindor-p245-dev.html');
 await page.waitForFunction(()=>document.querySelector('#viewport').dataset.motionId==='MOT-P245-DEV-IDLE',null,{timeout:60000});
 assert.deepEqual(errors,[]);
 await page.screenshot({path:'candidate-inspection/dev-entry.png'});
 const mobile=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const mobileErrors=[];mobile.on('pageerror',e=>mobileErrors.push(e.message));
 await mobile.goto(origin+'/prototype/data-driven/erindor-p245-dev.html');
 await mobile.waitForFunction(()=>document.querySelector('#viewport').dataset.motionId==='MOT-P245-DEV-IDLE',null,{timeout:60000});
 const mobileLever=await mobile.locator('[data-ui-master-id="UI-GAME-LEVER"]').boundingBox();assert.ok(mobileLever);
 const start=await mobile.evaluate(()=>Number(document.querySelector('#viewport').dataset.actorZ));
 const session=await mobile.context().newCDPSession(mobile);
 const x=mobileLever.x+mobileLever.width/2,y=mobileLever.y+mobileLever.height/2;
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:mobileLever.y+mobileLever.height*.05}]});
 await mobile.waitForFunction(z=>Number(document.querySelector('#viewport').dataset.actorZ)<z-.2&&document.querySelector('#viewport').dataset.motionId==='MOT-P245-DEV-WALK',start,{timeout:30000});
 await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.deepEqual(mobileErrors,[]);await mobile.screenshot({path:'candidate-inspection/dev-mobile.png'});console.log('P245_DEV_MOBILE_TOUCH_PASS');
 
}finally{await browser.close()}

