// Test-only actual GLB / registered actor / L1 slope integration.
// The slope is a deterministic QA fixture, not a claim of Eryndor terrain validation.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

export async function verifyP245FallBrowser(page) {
 const prepared=await page.evaluate(async()=>{
  const candidate=window.__candidate;
  const {THREE,renderer,profile,json}=candidate;
  const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
  const {loadRegisteredWalkCharacter}=await import('/src/viewer/registered-walk-character.mjs');
  const {buildTerrainLayer1,sampleTerrainHeight}=await import('/src/core/terrain-layer1.mjs');
  const {terrainSupport}=await import('/src/core/terrain-locomotion.mjs');
  const {createRegisteredActorRuntime}=await import('/src/core/registered-actor-runtime.mjs');
  const [master,{physicsPolicy:policy}]=await Promise.all([json('/design/registered-actor-runtime.json'),json('/design/walk3d-runtime-masters.json')]);
  candidate.ch.dispose(); // Reuse the real renderer, never keep two full GLBs resident.
  const scene=new THREE.Scene();scene.background=new THREE.Color(0x182331);
  scene.add(new THREE.HemisphereLight(0xffffff,0x444444,2.5));
  const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(5,8,3);scene.add(light);
  const camera=new THREE.PerspectiveCamera(40,1.5,.01,300);
  const width=9,depth=9,cellSizeMeters=2,center=8;
  const L1=buildTerrainLayer1({baseMaster:{id:'TEST-P245-SLOPE-QA'},revision:1,
   heightfield:{width,depth,cellSizeMeters,heights:Array.from({length:width*depth},(_,i)=>(i%width*2-center)*.1+(Math.floor(i/width)*2-center)*.08)}});
  const collider=L1.collider,ground=(x,z)=>sampleTerrainHeight(collider,x,z),spawn={x:center,z:center};
  const support=terrainSupport(collider,spawn.x,spawn.z,policy);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(L1.vertices.flat(),3));geometry.setIndex(L1.triangles.flat());geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({color:0x74915b,roughness:.9});
  scene.add(new THREE.Mesh(geometry,material));
  const finished=[];
  const character=await loadRegisteredWalkCharacter({THREE,GLTFLoader,scene,...profile,assetBaseUrl:'../',
   externalActionRuntime:true,candidateMotionRequests:master.actions,sampleGroundY:ground,onMotionFinished:name=>finished.push(name)});
  const physicalClips=[];
  for(const name of ['fall','land','swim','swim_tread','dive','drown']){
   const action=master.actions.find(a=>a.clipName===name);
   const state={...spawn,footY:support.footY,yaw:0,moving:false,grounded:false};
   if(!action||!character.playClip(name,{loop:action.loop,restart:true})||character.getActiveMotionSource()!=='embedded-glb'||character.getActiveMotionId()!==action.requestedMotionId)throw Error('Missing embedded registered physics clip '+name);
   character.update(state,.05);const first=character.getActiveMotionPoseSignature();
   character.update(state,.17);const second=character.getActiveMotionPoseSignature();
   if(!first||!second||first===second)throw Error('Embedded registered physics pose did not vary: '+name);
   physicalClips.push({name,id:action.requestedMotionId,source:character.getActiveMotionSource(),varying:true});
  }
  character.stopClip();finished.length=0;
  let actor,physicsFrames=[],clipFrames={},disposed=false;
  // Bone-weight groups are resolved from actual GLB skin data. Report both groups
  // plus every skinned vertex; a missing anatomical region invalidates the evidence.
  const regions={foot:/^(?:foot|toe)/i,torso:/^(?:spine|pelvis|hips)/i},boneNames={foot:new Set(),torso:new Set()};
  const meshes=[],counts={all:0,foot:0,torso:0};
  character.root.traverse(mesh=>{
   if(!mesh.isSkinnedMesh)return;
   const position=mesh.geometry.attributes.position,indices=mesh.geometry.attributes.skinIndex,weights=mesh.geometry.attributes.skinWeight;
   if(!position||!indices||!weights)throw Error('Actual support mesh is not fully skinned');
   const masks=new Uint8Array(position.count),bits=mesh.skeleton.bones.map(b=>{
    let mask=0;
    if(regions.foot.test(b.name)){mask|=1;boneNames.foot.add(b.name)}
    if(regions.torso.test(b.name)){mask|=2;boneNames.torso.add(b.name)}
    return mask;
   });
   const getters=['getX','getY','getZ','getW'];
   for(let i=0;i<position.count;i++){
    let footWeight=0,torsoWeight=0;
    for(const get of getters){const bit=bits[indices[get](i)],w=weights[get](i);if(bit&1)footWeight+=w;if(bit&2)torsoWeight+=w}
    if(footWeight>=.5){masks[i]|=1;counts.foot++}
    if(torsoWeight>=.5){masks[i]|=2;counts.torso++}
   }
   counts.all+=position.count;meshes.push({mesh,masks});
  });
  if(!counts.all||!counts.foot||!counts.torso)throw Error('Missing foot or torso support skin vertices: '+JSON.stringify({counts,bones:Object.fromEntries(Object.entries(boneNames).map(([k,v])=>[k,[...v]]))}));
  const samplePose=()=>{
   character.root.updateMatrixWorld(true);
   const v=new THREE.Vector3(),output=Object.fromEntries(['all','foot','torso'].map(k=>[k,{minY:Infinity,minClearance:Infinity}]));
   for(const {mesh,masks} of meshes)for(let i=0;i<masks.length;i++){
    mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
    const y=ground(v.x,v.z),clearance=v.y-y;
    if(y===null||![v.y,clearance].every(Number.isFinite))throw Error('Actual skinned pose outside QA L1');
    const update=r=>{r.minY=Math.min(r.minY,v.y);r.minClearance=Math.min(r.minClearance,clearance)};
    update(output.all);if(masks[i]&1)update(output.foot);if(masks[i]&2)update(output.torso);
   }
   return output;
  };
  const measured=()=>{
   const runtime=character.getGroundPoseReport(),correction=character.getGroundCorrectionM(),post=samplePose();
   if(!runtime||runtime.source!=='embedded-glb'||runtime.count!==counts.all||runtime.minClearance+correction < -1e-6||
     Math.abs(post.all.minClearance-runtime.correctedMinClearance)>2e-4||post.all.minClearance< -2e-4||
     Math.abs(post.all.minY-(runtime.minY+correction))>2e-4||correction>profile.characterMaster.groundedPoseSupport.maxCorrectionM)
      throw Error('Actual corrected GLB support mismatch: '+JSON.stringify({runtime,correction,post}));
   const raw=Object.fromEntries(Object.entries(post).map(([k,v])=>[k,{minY:v.minY-correction,minClearance:v.minClearance-correction}]));
   return {motionId:character.getActiveMotionId(),source:runtime.source,correction,raw,post};
  };
  const clipSweep=name=>{
   const state={...spawn,footY:support.footY,yaw:0,moving:false,grounded:true,groundPoseSupportActive:true};
   finished.length=0;
   if(!character.playClip(name,{loop:false,restart:true})||character.getActiveMotionSource()!=='embedded-glb')throw Error('Required embedded clip missing: '+name);
   const frames=[];
   // 30 Hz sampling from time zero through actual mixer completion; correction is
   // independently resampled in world space from the deformed meshes.
   for(let i=0;i<=300;i++){
    character.update(state,i===0?0:1/30);
    frames.push({seconds:i/30,...measured()});
    if(finished.includes(name)){clipFrames[name]=frames;return {frames:frames.length,minimum:Math.min(...frames.map(f=>f.post.all.minClearance)),maxCorrection:Math.max(...frames.map(f=>f.correction)),footMinimum:Math.min(...frames.map(f=>f.raw.foot.minY)),torsoMinimum:Math.min(...frames.map(f=>f.raw.torso.minY))}}
   }
   throw Error('Embedded clip did not complete within 10 seconds: '+name);
  };
  const beginFall=()=>{
   finished.length=0;character.stopClip();
   actor=createRegisteredActorRuntime({collider,policy,master,spawn:{...spawn,footY:support.footY+180},
    faceOffsetM:()=>character.getFaceOffsetM(master.faceWaterSensor),hasMotion:name=>character.hasClip(name),
    playMotion:(name,opts)=>{if(!character.playClip(name,opts))throw Error('Actual actor clip unavailable: '+name)},
    stopMotion:()=>character.stopClip()});
  };
  const render=state=>{
   const focus=state.footY+.8;
   camera.position.set(state.x+3.5,focus+1.7,state.z+3.5);camera.lookAt(state.x,focus,state.z);
   renderer.render(scene,camera);
  };
  const runUntil=async phase=>{
   for(let i=0;i<110;i++){
    const state=await actor.tick({x:0,z:0,dive:false,dt:.1,speedMode:'human'});
    const actualMotion=character.getActiveMotionId(),source=character.getActiveMotionSource();
    if(state.motionMissing||!state.clipName||!source)throw Error('Missing physics action motion: '+JSON.stringify(state));
    if(state.footY<support.footY-1e-7)throw Error('Capsule penetrated QA L1 support');
    character.update(state,.1);
    const report=['down','recover'].includes(state.clipName)?measured():null;
    const row={seconds:state.elapsedSeconds,hp:state.hp,grounded:state.grounded,footY:state.footY,fallSeconds:state.fallSeconds,actionId:state.actionId,clip:state.clipName,actualMotion,source,report};
    physicsFrames.push(row);
    if(state.elapsedSeconds<3-1e-7&&state.hp!==100)throw Error('Premature fall damage');
    if(report&&(!state.grounded||Math.abs(state.footY-support.footY)>1e-7||state.hp>=100))throw Error('Grounded down/recovery support or damage not retained');
    while(finished.length)await actor.motionFinished(finished.shift());
    if((phase==='fall'&&state.clipName==='fall'&&state.footY-support.footY<12&&state.hp<100)||
      (phase==='down'&&state.clipName==='down')||(phase==='recover'&&state.clipName==='recover')||
      (phase==='idle'&&state.clipName==='idle'&&state.grounded&&state.hp<100)){
     render(state);return row;
    }
   }
   throw Error('Actual fall sequence never reached '+phase+'; last '+JSON.stringify(physicsFrames.at(-1)));
  };
  const snapshot=()=>({fixture:L1.baseMasterId,slope:support.slope,supportY:support.footY,counts,
   boneNames:Object.fromEntries(Object.entries(boneNames).map(([k,v])=>[k,[...v].sort()])),clipFrames,physicsFrames});
  const dispose=()=>{if(disposed)return;disposed=true;actor?.dispose();character.dispose();geometry.dispose();material.dispose()};
  window.__p245FallReview={clipSweep,beginFall,runUntil,snapshot,dispose};
  return {counts,slope:support.slope,supportY:support.footY,physicalClips};
 });
 try {
  assert.equal(prepared.physicalClips.length,6);console.log('P245_EMBEDDED_PHYSICS_CLIPS_PASS',JSON.stringify(prepared.physicalClips));
  assert.ok(prepared.counts.foot>0&&prepared.counts.torso>0&&prepared.slope>0);
  const sweeps={};
  for(const clip of ['down','recover'])sweeps[clip]=await page.evaluate(clip=>window.__p245FallReview.clipSweep(clip),clip);
  assert.ok(sweeps.down.frames>1&&sweeps.recover.frames>1);
  await page.evaluate(()=>window.__p245FallReview.beginFall());
  const screenshots=[],phases={};
  for(const phase of ['fall','down','recover','idle']){
   phases[phase]=await page.evaluate(phase=>window.__p245FallReview.runUntil(phase),phase);
   const path='candidate-inspection/p245-fall-'+phase+'.png';
   screenshots.push({phase,path,sha256:createHash('sha256').update(await page.screenshot({path})).digest('hex')});
  }
  assert.equal(phases.fall.source,'embedded-glb');assert.equal(phases.fall.grounded,false);assert.equal(phases.fall.clip,'fall');
  assert.equal(phases.down.source,'embedded-glb');assert.equal(phases.recover.source,'embedded-glb');
  assert.equal(phases.idle.grounded,true);
  assert.ok(phases.idle.hp<100&&phases.idle.hp>0);
  assert.equal(screenshots.length,4);
  assert.equal(new Set(screenshots.map(s=>s.sha256)).size,4,'actual GLB fall/down/recover/idle screenshots must differ');
  for(const phase of ['down','recover']){
   const pose=phases[phase].report;
   assert.ok(pose&&pose.post.all.minClearance>=-2e-4,'actual skinned '+phase+' pose penetrates L1');
   assert.ok(pose.post.foot.minClearance>=-2e-4,'actual foot '+phase+' pose penetrates L1');
   assert.ok(pose.post.torso.minClearance>=-2e-4,'actual torso '+phase+' pose penetrates L1');
  }
  const evidence=await page.evaluate(()=>window.__p245FallReview.snapshot());
  const damage=evidence.physicsFrames.find(f=>f.hp<100);
  assert.ok(damage.seconds>=3-1e-7&&damage.seconds<=3.1+1e-7,'fall damage starts at three seconds');
  assert.ok(evidence.physicsFrames.some(f=>f.clip==='down'&&f.report?.post.all.minClearance>=-2e-4));
  assert.ok(evidence.physicsFrames.some(f=>f.clip==='recover'&&f.report?.post.all.minClearance>=-2e-4));
  writeFileSync('candidate-inspection/p245-fall-pose-report.json',JSON.stringify({...evidence,screenshots},null,2)+'\n');
  console.log('P245_FALL_RECOVER_REAL_PASS',JSON.stringify({fixture:evidence.fixture,slope:evidence.slope,counts:evidence.counts,boneNames:evidence.boneNames,sweeps,fallSource:phases.fall.source,firstDamageSeconds:damage.seconds,finalHp:phases.idle.hp,supportY:evidence.supportY,frames:evidence.physicsFrames.length,screenshots}));
 }finally{await page.evaluate(()=>window.__p245FallReview?.dispose())}
}
