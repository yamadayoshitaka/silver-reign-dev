import test from "node:test";
import assert from "node:assert/strict";
import {loadRegisteredWalkCharacter} from "../src/viewer/registered-walk-character.mjs";

const modelAsset = {id:"TEST-MODEL", qualityStatus:"test-only", assetPath:"assets/migration/registered.glb"};
const characterMaster = {
  id:"TEST-CHARACTER", modelId:modelAsset.id, qualityStatus:"test-only",
  scale:1.5, footOriginY:-0.2, forwardYawRadians:Math.PI, fadeSeconds:0.12,
  motionIds:{idle:"MOTION-IDLE",walk:"MOTION-WALK",attack:"MOTION-ATTACK"}
};
const motionMasters = [
  {id:"MOTION-IDLE",clipName:"actual_idle",loop:true},
  {id:"MOTION-WALK",clipName:"actual_walk",loop:true},
  {id:"MOTION-ATTACK",clipName:"actual_slash",loop:false}
].map(motion=>({...motion,modelId:modelAsset.id,qualityStatus:"test-only",rootMotionPolicy:"in-place"}));

class Group {
  constructor(){
    this.children=[];
    this.position={x:0,y:0,z:0,set:(x,y,z)=>Object.assign(this.position,{x,y,z})};
    this.rotation={y:0};
    this.scale={setScalar:value=>{this.scale.value=value}};
  }
  add(node){this.children.push(node)}
  remove(node){this.children=this.children.filter(x=>x!==node)}
  traverse(fn){fn(this);for(const child of this.children){if(child.traverse)child.traverse(fn);else fn(child)}}
}
class Action {
  constructor(clip){this.clip=clip}
  setLoop(loop,repetitions){this.loop=loop;this.repetitions=repetitions;return this}
  reset(){this.resetCount=(this.resetCount??0)+1;return this}
  setEffectiveTimeScale(value){this.timeScale=value;return this}
  setEffectiveWeight(value){this.weight=value;return this}
  play(){this.played=true;return this}
  crossFadeFrom(previous,seconds,warp){this.fade={previous,seconds,warp};return this}
  stop(){this.stopped=true;return this}
}
class AnimationMixer {
  constructor(root){this.root=root;this.actions=[];this.events=new Map();root.mixer=this}
  clipAction(clip){const action=new Action(clip);this.actions.push(action);return action}
  addEventListener(event,fn){this.events.set(event,fn)}
  removeEventListener(event,fn){if(this.events.get(event)===fn)this.events.delete(event)}
  update(dt){this.dt=dt}
  finish(action){this.events.get("finished")?.({action})}
  stopAllAction(){this.stopped=true}
  uncacheRoot(root){this.uncached=root}
}
class LoadingManager {
  setURLModifier(fn){this.resolveURL=fn}
}
const THREE={Group,AnimationMixer,LoadingManager,LoopRepeat:"repeat",LoopOnce:"once"};
const disposable = value => ({...value,dispose(){this.disposed=true}});
function gltfFixture({skinned=true,nonBoneClips=false}={}) {
  const scene=new Group();
  const bone={isBone:true,name:"Joint",uuid:"bone-uuid"};
  const texture=disposable({isTexture:true});
  const material=disposable({map:texture});
  const geometry=disposable({attributes:skinned?{skinIndex:{},skinWeight:{}}:{}});
  const mesh={isSkinnedMesh:skinned,skeleton:{bones:skinned?[bone]:[]},geometry,material};
  scene.add(mesh);
  const animations=motionMasters.map(motion=>({name:motion.clipName,duration:1,tracks:[{
    name:nonBoneClips?"Face.morphTargetInfluences":"Joint.quaternion",times:new Float32Array([0,1]),values:new Float32Array([0,0,0,1,0,0,0,1])
  }]}));
  return {scene,animations,texture,material,geometry};
}
function setup(gltf=gltfFixture(), extraDependency=null) {
  const scene=new Group(), loaded=[];
  class GLTFLoader {
    constructor(manager){this.manager=manager}
    load(path,resolve,_progress,reject) {
      try {
        loaded.push(this.manager.resolveURL(path));
        if(extraDependency)this.manager.resolveURL(extraDependency);
        resolve(gltf);
      } catch(error){reject(error)}
    }
  }
  return {THREE,GLTFLoader,scene,characterMaster,modelAsset,motionMasters,assetBaseUrl:"../../",gltf,loaded};
}
const state = {x:10,z:20,footY:3,yaw:0.5,moving:true,grounded:true};

test("registered skeleton and exact embedded clips animate independently of authoritative collider transform", async()=>{
  const options=setup();
  const adapter=await loadRegisteredWalkCharacter(options);
  const {root,gltf}=adapter;
  assert.deepEqual(options.loaded,["../../assets/migration/registered.glb"]);
  assert.equal(options.scene.children[0],adapter.root);
  const pivot=adapter.root.children[0];
  assert.equal(pivot.scale.value,1.5);
  assert.ok(Math.abs(pivot.position.y-0.3)<1e-12);
  assert.equal(pivot.rotation.y,-Math.PI);
  const mixer=options.gltf.scene.mixer;
  assert.equal(adapter.getActiveMotionId(),"MOTION-IDLE");
  assert.equal(mixer.actions[0].clip,options.gltf.animations[0]);
  assert.equal(mixer.actions[0].loop,"repeat");
  adapter.update(state,0.016);
  assert.deepEqual([adapter.root.position.x,adapter.root.position.y,adapter.root.position.z,adapter.root.rotation.y],[10,3,20,0.5]);
  assert.equal(adapter.getActiveMotionId(),"MOTION-WALK");
  assert.equal(mixer.actions[1].fade.previous,mixer.actions[0]);
  assert.equal(mixer.dt,0.016);
  assert.equal(adapter.attack(),true);
  assert.equal(adapter.getActiveMotionId(),"MOTION-ATTACK");
  assert.equal(mixer.actions[2].loop,"once");
  assert.equal(adapter.attack(),false); // no invented combo
  adapter.update({...state,moving:false},0.1);
  assert.equal(adapter.getActiveMotionId(),"MOTION-ATTACK");
  mixer.finish(mixer.actions[2]);
  assert.equal(adapter.getActiveMotionId(),"MOTION-IDLE");
  adapter.dispose();
  adapter.dispose();
  assert.equal(options.scene.children.length,0);
  assert.equal(mixer.stopped,true);
  assert.equal(mixer.uncached,options.gltf.scene);
  assert.equal(options.gltf.geometry.disposed,true);
  assert.equal(options.gltf.material.disposed,true);
  assert.equal(options.gltf.texture.disposed,true);
});

test("head-only or morph-only GLB cannot qualify as a walking character",async()=>{
  for(const options of [setup(gltfFixture({skinned:false})),setup(gltfFixture({nonBoneClips:true}))]){
    await assert.rejects(loadRegisteredWalkCharacter(options),/skinned skeleton|non-skeletal GLB clip/);
    assert.equal(options.scene.children.length,0);
    assert.equal(options.gltf.geometry.disposed,true);
  }
});

test("incorrect and ambiguous clip registration is rejected without fallback",async()=>{
  const absent=setup();
  absent.gltf.animations[1].name="different_clip";
  await assert.rejects(loadRegisteredWalkCharacter(absent),/actual_walk/);
  const duplicate=setup();
  duplicate.gltf.animations.push(duplicate.gltf.animations[1]);
  await assert.rejects(loadRegisteredWalkCharacter(duplicate),/actual_walk/);
  const incompatible=setup();
  incompatible.motionMasters=structuredClone(motionMasters);
  incompatible.motionMasters[1].modelId="WRONG-MODEL";
  await assert.rejects(loadRegisteredWalkCharacter(incompatible),/registered walk motion/);
  assert.equal(incompatible.loaded.length,0);
});

test("unregistered attack is unavailable; movement can still use verified clips",async()=>{
  const options=setup();
  options.characterMaster={...characterMaster,motionIds:{idle:"MOTION-IDLE",walk:"MOTION-WALK",attack:null}};
  const runtime=await loadRegisteredWalkCharacter(options);
  assert.equal(runtime.attack(),false);
  runtime.update({...state,grounded:false},0.02);
  assert.equal(runtime.getActiveMotionId(),"MOTION-IDLE");
  assert.throws(()=>runtime.update({...state,footY:NaN},0.01),/physics state/);
  runtime.dispose();
});

test("remote and undeclared dependency paths are rejected before display",async()=>{
  const badPath=setup();
  badPath.modelAsset={...modelAsset,assetPath:"https://external.invalid/model.glb"};
  await assert.rejects(loadRegisteredWalkCharacter(badPath),/registered model path/);
  assert.equal(badPath.loaded.length,0);
  const pathTraversal=setup();
  pathTraversal.modelAsset={...modelAsset,assetPath:"assets/../model.glb"};
  await assert.rejects(loadRegisteredWalkCharacter(pathTraversal),/registered model path/);
  const remoteBase=setup();
  remoteBase.assetBaseUrl="//external.invalid/";
  await assert.rejects(loadRegisteredWalkCharacter(remoteBase),/local model base/);
  const external=setup(gltfFixture(),"https://external.invalid/texture.png");
  await assert.rejects(loadRegisteredWalkCharacter(external),/Unregistered character GLB dependency/);
  const local=setup(gltfFixture(),"unregistered.png");
  await assert.rejects(loadRegisteredWalkCharacter(local),/Unregistered character GLB dependency/);
});

test("fast motion requires embedded varying skeletal tracks and exact registered ID",async()=>{
  function options(withRun,varying=true){
    const opt=setup();
    opt.externalActionRuntime=true;
    opt.characterMaster={...characterMaster,fastMotionId:"MOTION-RUN"};
    opt.motionMasters=[...motionMasters,{id:"MOTION-RUN",clipName:"run",loop:true,modelId:modelAsset.id,qualityStatus:"test-only",rootMotionPolicy:"in-place"}];
    if(withRun)opt.gltf.animations.push({name:"run",duration:1,tracks:[{
      name:"Joint.quaternion",times:new Float32Array([0,1]),values:new Float32Array(varying?[0,0,0,1,0,0.4,0,0.9165]:[0,0,0,1,0,0,0,1])
    }]});
    const bone=opt.gltf.scene.children[0].skeleton.bones[0];
    Object.assign(bone,{position:{x:0,y:0,z:0},quaternion:{x:0,y:0,z:0,w:1},scale:{x:1,y:1,z:1}});
    return opt;
  }
  await assert.rejects(loadRegisteredWalkCharacter(options(false)),/fast motion missing from embedded GLB/);
  await assert.rejects(loadRegisteredWalkCharacter(options(true,false)),/no varying skeletal track/);
  const opt=options(true),runtime=await loadRegisteredWalkCharacter(opt);
  assert.equal(runtime.hasClip("run"),true);
  assert.equal(runtime.playClip("run",{loop:true}),true);
  assert.equal(runtime.getActiveMotionSource(),"embedded-glb");
  assert.equal(runtime.getActiveMotionId(),"MOTION-RUN");
  const signature=runtime.getBonePoseSignature();
  opt.gltf.scene.children[0].skeleton.bones[0].quaternion.y=.3;
  assert.notEqual(runtime.getBonePoseSignature(),signature);
  runtime.stopClip();
  assert.equal(runtime.getActiveMotionSource(),null);
  assert.equal(runtime.getBonePoseSignature(),null);
  runtime.dispose();
});

test("measured support samples current deformed skinned vertices in terrain world coordinates",async()=>{
  const {measureSkinnedGroundClearance}=await import('../src/viewer/registered-walk-character.mjs');
  const vector={x:0,y:0,z:0,applyMatrix4(m){this.x+=m.x;this.y+=m.y;this.z+=m.z;return this}};
  const geometry={attributes:{position:{count:3}}};
  // getVertexPosition returns current deformed positions, not static bind-pose bounds.
  const vertices=[[0,.1,0],[1,-.2,0],[2,.05,0]];
  const mesh={geometry,matrixWorld:{x:10,y:3,z:7},getVertexPosition(i,out){[out.x,out.y,out.z]=vertices[i];return out;}};
  const result=measureSkinnedGroundClearance({meshes:[mesh],vector,sampleGroundY:(x,z)=>2.95+(x-10)*.1});
  assert.equal(result.count,3);
  assert.ok(Math.abs(result.minY-2.8)<1e-9);
  assert.ok(Math.abs(result.minClearance-(-.25))<1e-9);
  assert.throws(()=>measureSkinnedGroundClearance({meshes:[mesh],vector,sampleGroundY:()=>null}),/outside saved L1/);
});

test("down/recover correction stays visual-only in authoritative L1 world coordinates",async()=>{
 const {resolveRegisteredGroundPoseCorrection}=await import('../src/viewer/registered-walk-character.mjs');
 const report={minClearance:-.12};
 const result=resolveRegisteredGroundPoseCorrection({report,maxCorrectionM:.2,capsuleFootY:1.05,supportFootY:1});
 assert.ok(Math.abs(result.correctionM-.12)<1e-10);
 assert.equal(result.capsuleFootY,1.05);
 assert.ok(Math.abs(result.correctedMinClearance)<1e-10);
 assert.equal(resolveRegisteredGroundPoseCorrection({report:{minClearance:.05},maxCorrectionM:.2,capsuleFootY:1.05,supportFootY:1}).correctionM,0);
 assert.throws(()=>resolveRegisteredGroundPoseCorrection({report,maxCorrectionM:.1,capsuleFootY:1.05,supportFootY:1}),/exceeds registered limit/);
 assert.throws(()=>resolveRegisteredGroundPoseCorrection({report,maxCorrectionM:.2,capsuleFootY:.8,supportFootY:1}),/saved L1 world coordinates/);
 assert.throws(()=>resolveRegisteredGroundPoseCorrection({report:{minClearance:NaN},maxCorrectionM:.2,capsuleFootY:1,supportFootY:1}),/saved L1 world coordinates/);
});
