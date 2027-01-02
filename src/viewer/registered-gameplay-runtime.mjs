// Connect saved registered scene to actual animated test character and master event dispatch.
import {mountGameplayOverlay} from '../ui/atomic-gameplay-overlay.mjs';
import {mountRegisteredGameplayControls,cameraRelativeInput} from '../ui/registered-gameplay-controls.mjs';
import {loadRegisteredWalkCharacter} from './registered-walk-character.mjs';
import {createRegisteredActorRuntime} from '../core/registered-actor-runtime.mjs';
import {buildRegisteredActorAudio,createRegisteredActorAudio} from '../core/registered-actor-audio.mjs';
import {createEventDispatcher} from '../core/event-dispatcher.mjs';
import {sampleTerrainHeight} from '../core/terrain-layer1.mjs';
import {prefetchRegisteredSceneRegion} from '../core/registered-dev2-scene-plan.mjs';
export async function mountRegisteredGameplay({THREE,GLTFLoader,container,viewport,plan,gameplay,colliderIndex,audio}){
 const {characterProfile,characterRegistry,physicsPolicy,actorMaster,uiMaster,eventBindings,viewMaster}=gameplay;
 const record=characterRegistry.records.find(r=>r.id===characterProfile.characterMaster.id);
 if(!record||record.id!=='CHAR-P245-DOCKED-DEV'||record.modelAssetId!==characterProfile.modelAsset.id||!record.modelAssetPath.includes('P245_SWORDSWOMAN_MERGED.glb')||!characterProfile.modelAsset.assetPath.includes('P245_SWORDSWOMAN_MERGED.glb'))throw Error('結合GLB実体未登録');
 const {scene,camera,controls,renderer}=viewport,cp=viewMaster.camera;
 let actor=null,character=null,overlay=null,viewControls=null,disposed=false,pending=false,audioPending=false,input={x:0,y:0},speedMode=viewMaster.profiles.test.defaultSpeed,dive=false,angle=cp.initialYawRadians;
 const settings=container.ownerDocument.defaultView?.localStorage;
 const qaParams=new URLSearchParams(container.ownerDocument.defaultView.location.search),fallTest=qaParams.get('registeredFallTest')==='1';
 const onError=e=>{container.dataset.gameplayError=e?.message??String(e)};
 try{
  if(!audio){const catalog=buildRegisteredActorAudio({master:gameplay.audioMaster,sourceManifest:gameplay.audioManifest,sourceBindings:gameplay.sourceBindings,actorMaster:gameplay.actorMaster});audio=createRegisteredActorAudio({catalog,rootUrl:new URL('../../',import.meta.url).href,onError});}
  character=await loadRegisteredWalkCharacter({THREE,GLTFLoader,scene,...characterProfile,assetBaseUrl:'../',externalActionRuntime:true,sampleGroundY:(x,z)=>sampleTerrainHeight(plan.collider,x,z),candidateMotionRequests:actorMaster.actions,onMotionFinished:clip=>{if(actor&&!disposed)Promise.resolve(actor.motionFinished(clip)).catch(onError)}});
  // No silently fabricated fallback actor/action. Missing named clips remain visible in state.
  actor=createRegisteredActorRuntime({collider:plan.collider,policy:physicsPolicy,master:actorMaster,spawn:{x:plan.focus.x,z:plan.focus.z,...(fallTest?{footY:sampleTerrainHeight(plan.collider,plan.focus.x,plan.focus.z)+actorMaster.testScenarios.fallProbeHeightMeters}:{})},waterAt:()=>plan.seaLevel,faceOffsetM:()=>character.getFaceOffsetM(actorMaster.faceWaterSensor),hasMotion:name=>character.hasClip(name),playMotion:(name,opts)=>character.playClip(name,opts),stopMotion:()=>character.stopClip(),emitAudio:(actionId,event)=>audio?.emit(actionId,event),onError,
   sweepHorizontal:({x,z,targetX,targetZ,footY,radius,height})=>{
    // Streamed collider indices and visible instance groups switch atomically.
    if(typeof viewport.ensureDetailForMove==='function'){
     const next=viewport.ensureDetailForMove({x,z,targetX,targetZ,radius});
     container.dataset.prefetchReady=String(!!next);container.dataset.detailBoundary=String(!next);
     if(!next){container.dataset.contactCount='0';container.dataset.contactIds='[]';return {x,z}};
     container.dataset.prefetchRevision=plan.revisionId;
     if(!container.dataset.prefetchCells)container.dataset.prefetchCells=String(prefetchRegisteredSceneRegion(plan,{x:targetX,z:targetZ,radiusMeters:Math.max(radius,1)}).cells.length);
     const result=next.sweep({x,z,footY},{x:targetX,z:targetZ},{radius,height});
     container.dataset.contactCount=String(result.contacts.length);container.dataset.contactIds=JSON.stringify(result.contacts.map(c=>({id:c.id,masterId:c.masterId,placementId:c.placementId,componentId:c.componentId})));return result;
    }
    // Standalone fallback remains bounded by its original loaded region.
    const limit=plan.policy.detailRadiusMeters-radius-2;
    if(Math.hypot(targetX-plan.focus.x,targetZ-plan.focus.z)>limit){container.dataset.detailBoundary='true';return {x,z}}
    // Authorize the destination against the exact saved revision before collision movement.
    // This is a synchronous registered-plan prefetch; it does not claim streamed rendering.
    try {
     const ticket=prefetchRegisteredSceneRegion(plan,{x:targetX,z:targetZ,radiusMeters:Math.max(radius,1)});
     if(ticket.revisionId!==plan.revisionId||!ticket.cells.length)throw Error('Stale registered movement region');
     container.dataset.prefetchRevision=ticket.revisionId;
     container.dataset.prefetchCells=String(ticket.cells.length);
     container.dataset.prefetchReady='true';
    }catch(e){container.dataset.prefetchReady='false';container.dataset.prefetchError=e.message;return {x,z}}
    const result=colliderIndex.sweep({x,z,footY},{x:targetX,z:targetZ},{radius,height});
    container.dataset.contactCount=String(result.contacts.length);container.dataset.contactIds=JSON.stringify(result.contacts.map(c=>({id:c.id,masterId:c.masterId,placementId:c.placementId,componentId:c.componentId})));return result;
   }});
  controls.enabled=false;
  // Publish the actual media promise result independently of the physics clock (also
  // required when the isolated deterministic shoreline clock is paused).
  const publishAudio=()=>{if(!disposed){const state=audio?.getState?.();container.dataset.audioUnlocked=String(state?.unlocked??false);container.dataset.bgmId=state?.current??'';}};
  const startAudio=()=>{if(audioPending||audio?.getState?.().unlocked)return;try{audioPending=true;Promise.resolve(audio?.start()).catch(onError).finally(()=>{audioPending=false;publishAudio()})}catch(e){audioPending=false;onError(e);publishAudio()}};
  overlay=mountGameplayOverlay({container,masterConfig:uiMaster,eventBindings,environment:'test',storage:settings,onError,handlers:{
   'movement.analog':({payload})=>{input={x:payload.x,y:payload.y};if(payload.strength>0)startAudio()},
   'combat.attack':()=>{startAudio();return actor.attack()}
  }});
  viewControls=mountRegisteredGameplayControls({container,canvas:renderer.domElement,master:viewMaster,storage:settings,onError,handlers:{
   'gameplay.speed':({payload})=>{if(!['human','horse'].includes(payload.mode))throw Error('未登録速度');speedMode=payload.mode},
   'gameplay.dive':({payload})=>{dive=payload.held===true;if(dive)startAudio()},
   'gameplay.camera':({payload})=>{if(Number.isFinite(payload.deltaPixels))angle-=payload.deltaPixels*cp.radiansPerPixel}
  }});
  const dispatch=createEventDispatcher({...viewMaster.runtimeProgramBindings,handlers:{
   'gameplay.physics':({payload:{dt}})=>actor.tick({...cameraRelativeInput(input,angle),dive,speedMode,dt}),
   'gameplay.motion':({payload:{state,dt}})=>character.update(state,dt)
  }});
  const show=state=>{
   const tx=state.x-Math.sin(angle)*cp.distanceMeters,tz=state.z-Math.cos(angle)*cp.distanceMeters;
   camera.position.set(tx,state.footY+cp.heightMeters,tz);camera.lookAt(state.x,state.footY+cp.targetHeightMeters,state.z);
   Object.assign(container.dataset,{actorX:String(state.x),actorZ:String(state.z),actorMoving:String(state.moving===true),footY:String(state.footY),grounded:String(state.grounded),speedMode,characterId:record.id,motionId:character.getActiveMotionId()??'',clipName:state.clipName??'',activeAttack:state.activeAttack??'',motionSource:character.getActiveMotionSource?.()??'',bonePoseSignature:character.getBonePoseSignature?.()??'',physicsElapsedSeconds:String(state.elapsedSeconds??0),poseGroundCorrection:String(character.getGroundCorrectionM?.()??0),actionId:state.actionId??'',motionMissing:String(state.motionMissing??false),hp:String(state.hp),swimming:String(state.swimming),submerged:String(state.submerged),diving:String(state.diving===true),airSeconds:String(state.air),underwaterSeconds:String(state.underwaterSeconds),measuredFaceOffsetM:String(state.measuredFaceOffsetM??character.getFaceOffsetM(actorMaster.faceWaterSensor)),drowned:String(state.drowned===true),deathCause:state.deathCause??'',attackQueued:String(state.attackQueued??0),cameraYaw:String(angle),bgmId:audio?.getState?.().current??"",audioUnlocked:String(audio?.getState?.().unlocked??false),lastEffectId:audio?.getState?.().lastEffectId??''});
  };
  if(qaParams.get('registeredShoreTest')==='1'||fallTest){
   // Test-only real physics + real embedded GLB driver; never installed in normal gameplay.
   container.__registeredShoreStep=async ({x,z,dive=false,dt=1/30,attack=false,speedMode='human'})=>{
    if(disposed)throw Error('Gameplay disposed');
    const state=await actor.tick({x,z,dive,speedMode,dt});
    character.update(state,dt);show(state);const attackAccepted=attack?await actor.attack():null;return {...state,motionSource:character.getActiveMotionSource?.(),attackAccepted};
   };
  }
  const initial=actor.getState();character.update(initial,0);show(initial);
  container.dataset.candidateMotions=character.candidateClipNames.join(',');container.dataset.gameplayReady='true';
  return {update(dt){if(disposed||pending||container.__registeredShoreStep)return;pending=true;
    dispatch(viewMaster.runtimeProgramBindings.ids.tick,{dt}).then(state=>{if(disposed)return;const current=state??actor.getState();return dispatch(viewMaster.runtimeProgramBindings.ids.pose,{state:current,dt}).then(()=>show(current))}).catch(onError).finally(()=>{pending=false})},
   dispose(){if(disposed)return;disposed=true;delete container.__registeredShoreStep;viewControls?.dispose();overlay?.dispose();actor?.dispose();character?.dispose();audio?.dispose?.()}
  };
 }catch(e){viewControls?.dispose();overlay?.dispose();actor?.dispose();character?.dispose();audio?.dispose?.();controls.enabled=true;throw e}
}
