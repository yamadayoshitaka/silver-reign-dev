// Test-only adapter of pinned DEV2 T04/T05 physics and source action IDs.
// The registered 2D-derived L1 collider is the only terrain authority.
import { createEventDispatcher } from './event-dispatcher.mjs';
import { terrainSupport, validateLocomotionPolicy } from './terrain-locomotion.mjs';
import { stepGroundVertical } from './dev2-physics/terrain-capsule-physics.mjs';
import { stepDive } from './dev2-physics/terrain-dive.mjs';
import { shouldEnterSwimming,resolveRegisteredWaterDepth } from './dev2-physics/terrain-swim-transition.mjs';
import { swimFaceState } from './dev2-physics/swim-face-clearance.mjs';
import { stepWaterVitals } from './dev2-physics/water-vitals.mjs';
const finite=Number.isFinite;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function createRegisteredActorRuntime({
 collider,policy,master,spawn,waterAt=()=>null,faceOffsetM=1.6,
 hasMotion=()=>false,playMotion=()=>{},stopMotion=()=>{},emitAudio=()=>{},onError=()=>{},
 sweepHorizontal=({targetX,targetZ})=>({x:targetX,z:targetZ})
}){
 const p=validateLocomotionPolicy(policy),m=master;
 if(m?.qualityStatus!=='test-only'||m.formalPlacementAllowed!==false||m.movement?.horseMps!==m.movement?.humanMps*3||
 ![m.movement.waterMps,m.movement.airborneFactor,m.movement.minMovementThreshold,m.movement.footstepIntervalSeconds].every(v=>finite(v)&&v>0)||
 m.vitals.maxHp!==100||m.vitals.damageStartSeconds!==25||m.vitals.deathSeconds!==30||m.attack.queueLimit!==3||
 m.attack.roles?.length!==3||m.attack.waitForPreviousClip!==true||m.attack.allowMovement!==true)throw Error('Invalid actor runtime master');
 const actions=new Map(),byId=new Map();
 for(const a of m.actions??[]){
  if(!a.role||!a.actionId||actions.has(a.role)||byId.has(a.actionId)||!m.events.some(e=>e.id===a.eventId&&e.parameters?.actionId===a.actionId))throw Error('Invalid actor action registration');
  if(!a.transitionOnly&&(!a.clipName||!a.requestedMotionId||typeof a.loop!=='boolean'))throw Error('Invalid actor motion request');
  actions.set(a.role,a);byId.set(a.actionId,a);
 }
 if(!m.eventIds?.audio||!Array.isArray(m.audioEventTypes)||!['start','footstep','stroke'].every(e=>m.audioEventTypes.includes(e))||new Set(m.audioEventTypes).size!==m.audioEventTypes.length||!m.events.some(e=>e.id===m.eventIds.audio&&m.programs.some(p=>p.id===e.programId&&p.handlerKey==='actor.audio')))throw Error('Missing actor audio event registration');
 const required=['idle','walk','fast','fall','land','down','recover','swim','tread','dive','drown','enterWater','surface','exitWater','fallDamage','waterDamage',...m.attack.roles];
 if(required.some(role=>!actions.has(role)))throw Error('Missing actor action role');
 const start=terrainSupport(collider,spawn.x,spawn.z,p);
 if(!start)throw Error('Invalid registered actor spawn');
 let state={x:spawn.x,z:spawn.z,footY:spawn.footY??start.footY,velocityY:0,yaw:0,moving:false,
 grounded:(spawn.footY??start.footY)<=start.footY, hp:m.vitals.maxHp,stamina:m.vitals.maxStamina,air:m.vitals.deathSeconds,underwaterSeconds:0,
 swimming:false,submerged:false,drowned:false,exhausted:false,deathCause:null,
 fallStartY:null,fallSeconds:0,fallHurt:false,elapsedSeconds:0,speedMode:'human',actionId:null,clipName:null,motionMissing:null,
 attackQueued:0,activeAttack:null,downTimer:0,recoverTimer:0,landingTimer:0};
 if(!finite(state.footY))throw Error('Invalid foot elevation');
 let attackQueue=[],attackStage=0,deferred=false,footstepClock=0,closed=false;
 const snapshot=()=>({...state,groundPoseSupportActive:state.grounded&&!state.swimming&&state.hp>0&&['down','recover'].some(role=>state.actionId===actions.get(role)?.actionId),attackQueued:attackQueue.length+(deferred?1:0)});
 const sound=(actionId,event)=>{if(!closed)dispatch(m.eventIds.audio,{actionId,event}).catch(onError)};
 function applyAudio({payload:{actionId,event}}){if(closed)return false;if(!byId.has(actionId)||!m.audioEventTypes.includes(event))throw Error('Unregistered actor audio event');return emitAudio(actionId,event);}
 const face=()=>{const f=typeof faceOffsetM==='function'?faceOffsetM():faceOffsetM;if(!finite(f)||f<=0)throw Error('Invalid measured face offset');return f;};
 const soundEvent='start';
 async function activate(role,{restart=false,event=soundEvent}={}){
  const a=actions.get(role); if(!a)throw Error('Unknown actor action '+role);
  return dispatch(a.eventId,{restart,event});
 }
 function applyAction({parameters,payload}){
  const a=byId.get(parameters.actionId);if(!a)throw Error('Unregistered actor action');
  if(a.transitionOnly){sound(a.actionId,payload.event);return true;}
  if(state.actionId===a.actionId&&!payload.restart)return !state.motionMissing;
  state.actionId=a.actionId;state.clipName=null;state.motionMissing=null;
  if(!hasMotion(a.clipName)){
   state.motionMissing=a.requestedMotionId;stopMotion();sound(a.actionId,payload.event);return false;
  }
  playMotion(a.clipName,{loop:a.loop,restart:payload.restart===true,actionId:a.actionId,motionId:a.requestedMotionId});
  state.clipName=a.clipName;sound(a.actionId,payload.event);return true;
 }
 const inAttackState=()=>state.hp>0&&!state.swimming&&state.grounded&&state.downTimer<=0&&state.recoverTimer<=0&&state.landingTimer<=0;
 function cancelAttack(){attackQueue=[];attackStage=0;deferred=false;state.activeAttack=null;}
 async function nextAttack(){
  if(!inAttackState()){cancelAttack();return false;}
  if(!attackQueue.length&&deferred){deferred=false;attackStage=1;attackQueue.push(m.attack.roles[0]);}
  if(!attackQueue.length){cancelAttack();await selectMotion();return false;}
  const role=attackQueue.shift();state.activeAttack=role;
  if(!await activate(role,{restart:true})){cancelAttack();await selectMotion();return false;}
  return true;
 }
 async function attackHandler(){
  if(!inAttackState())return false;
  if(!state.activeAttack){
   const first=m.attack.roles[0];if(!hasMotion(actions.get(first).clipName))return false;
   attackStage=1;attackQueue.push(first);return nextAttack();
  }
  if(attackStage>=m.attack.roles.length){if(deferred||m.attack.deferredNextComboLimit<1)return false;deferred=true;return true;}
  const next=m.attack.roles[attackStage];
  if(attackQueue.length>=m.attack.queueLimit||!hasMotion(actions.get(next).clipName))return false;
  attackQueue.push(next);attackStage++;return true;
 }
 async function selectMotion(){
  let role;
  if(state.hp<=0)role=state.deathCause==='drown'?'drown':'down';
  else if(state.swimming)role=state.diving||state.exhausted?'dive':state.moving?'swim':'tread';
  else if(!state.grounded)role='fall';
  else if(state.downTimer>0)role='down';
  else if(state.recoverTimer>0)role='recover';
  else if(state.landingTimer>0)role='land';
  else if(state.activeAttack)return;
  else role=state.moving?(state.speedMode==='horse'?'fast':'walk'):'idle';
  await activate(role);
 }
 async function finishHandler({payload}){
  if(payload.clipName!==state.clipName)return false;
  if(state.activeAttack&&actions.get(state.activeAttack).clipName===payload.clipName){state.activeAttack=null;return nextAttack();}
  // Fall/drown do not exit on the animation clock. Physics owns them.
  if(payload.clipName===actions.get('land').clipName)state.landingTimer=0;
  else if(payload.clipName===actions.get('down').clipName&&state.hp>0){state.downTimer=0;state.recoverTimer=m.transitions.recoverSeconds;}
  else if(payload.clipName===actions.get('recover').clipName)state.recoverTimer=0;
  else return false;
  await selectMotion();return true;
 }
 function move(dx,dz){
  const swept=sweepHorizontal({x:state.x,z:state.z,targetX:state.x+dx,targetZ:state.z+dz,footY:state.footY,radius:p.radius,height:p.height});
  if(!swept||![swept.x,swept.z].every(finite)||Math.hypot(swept.x-state.x,swept.z-state.z)>Math.hypot(dx,dz)+1e-6)throw Error('Invalid registered collider sweep');
  const contact=terrainSupport(collider,swept.x,swept.z,p);if(!contact)return false;
  const rise=contact.footY-state.footY;
  // Rising ground must never tunnel through the feet. Going off an edge is allowed.
  if(state.swimming ? rise>p.maxStepHeight : state.grounded ? (rise>p.maxStepHeight||(contact.slope>p.maxSlopeDegrees&&rise>p.skinWidth)) : rise>0)return false;
  state.x=swept.x;state.z=swept.z;return true;
 }
 async function physicsHandler({payload}){
  const {x,z,dive=false,speedMode='human',dt}=payload??{};
  if(![x,z,dt].every(finite)||dt<0||dt>p.maxFrameSeconds||!['human','horse'].includes(speedMode))throw Error('Invalid actor physics frame');
  state.speedMode=speedMode;state.diving=Boolean(dive);const startX=state.x,startZ=state.z;state.moving=false;
  const n=Math.hypot(x,z),scale=n>m.movement.minMovementThreshold?1/Math.max(1,n):0;
  const movementSpeed=()=>state.swimming?m.movement.waterMps:m.movement[speedMode+'Mps']*(state.grounded?1:m.movement.airborneFactor);
  // Bound substeps for either mode, including shore entry/exit during this frame.
  const maxDistance=Math.max(Math.max(m.movement.waterMps,m.movement[speedMode+'Mps'])*dt,Math.abs(state.velocityY)*dt+22*dt*dt);
  const steps=Math.max(1,Math.ceil(maxDistance/p.maxSubstep),Math.ceil(dt*60)),h=dt/steps;
  const actionEvents=new Set();
  for(let i=0;i<steps;i++){
   if(state.hp>0&&state.downTimer<=0&&state.recoverTimer<=0&&scale){
    const speed=movementSpeed(),dx=x*scale*speed*h,dz=z*scale*speed*h;
    if(dx||dz){if(!move(dx,dz)){if(dx)move(dx,0);if(dz)move(0,dz);}}
   }
   const ground=terrainSupport(collider,state.x,state.z,p);
   if(!ground)throw Error('Actor left registered terrain');
   const oldSwim=state.swimming,oldSub=state.submerged,oldHP=state.hp,oldFall=state.fallStartY;
   const registeredWater=resolveRegisteredWaterDepth({collider,x:state.x,z:state.z,waterY:waterAt(state.x,state.z)});
   if(!registeredWater)throw Error('Water query outside saved L1 terrain');
   const {waterY,terrainY}=registeredWater,faceHeight=face();
   state.measuredFaceOffsetM=faceHeight;
   // Canonical source requires actual neck/face immersion, not only water below avatar.
   if(state.hp>0)state.swimming=finite(waterY)&&shouldEnterSwimming({waterY,terrainY,avatarY:state.footY,neckHeightM:faceHeight,wasSwimming:state.swimming});
   if(state.swimming&&finite(waterY)){
    if(!oldSwim){actionEvents.add('enterWater');state.fallHurt=false;state.downTimer=0;state.recoverTimer=0;state.landingTimer=0;}
    const w=stepDive({y:state.footY,velocity:state.velocityY,terrainY,waterY,neckHeightM:faceHeight,dt:h,diving:state.diving,swimming:true,alive:state.hp>0,exhausted:state.exhausted});
    state.footY=Math.max(w.y,ground.footY);state.velocityY=state.footY>w.y?Math.max(0,w.velocity):w.velocity;state.fallStartY=null;state.fallSeconds=0;state.grounded=false;
   }else{
    if(oldSwim)actionEvents.add('exitWater');
    const r=stepGroundVertical({y:state.footY,velocity:state.velocityY,fallStartY:state.fallStartY,fallSeconds:state.fallSeconds,supportY:ground.footY,dt:h,hp:state.hp,stepM:p.maxStepHeight});
    state.footY=Math.max(r.y,ground.footY);state.velocityY=r.velocity;state.fallStartY=r.fallStartY;state.fallSeconds=r.fallSeconds;state.hp=r.hp;
    state.grounded=state.fallStartY===null&&Math.abs(state.footY-ground.footY)<1e-5;
    if(r.down||state.hp<oldHP){state.fallHurt=true;actionEvents.add('fallDamage');if(!state.hp)state.deathCause='fall';}
    if(r.landed||(oldFall!==null&&state.grounded)){
     if(state.fallHurt&&state.hp>0)state.downTimer=m.transitions.downSeconds;
     else if(state.hp>0)state.landingTimer=m.transitions.landSeconds;
     state.fallHurt=false;
     // Land sound/event must be emitted even if down owns the visible motion.
     if(state.downTimer>0)sound(actions.get('land').actionId,'start');
    }
   }
   const actualSub=finite(waterY)&&swimFaceState({feetY:state.footY,faceOffsetM:faceHeight,waterY,diving:state.diving}).submerged;
   // Only an active registered swimming state may advance the drowning clock.
   // A shore/land transition must clear residual face immersion immediately.
   state.submerged=state.swimming&&actualSub;
   const hpBeforeWater=state.hp;
   Object.assign(state,stepWaterVitals(state,{dt:h,swimming:state.swimming,submerged:state.submerged,rules:m.vitals}));
   if(state.hp<hpBeforeWater)actionEvents.add('waterDamage');
   if(state.hp<=0&&state.deathCause===null)state.deathCause=state.drowned?'drown':'other';
   // A death on land cannot retroactively become a drowning event.
   if(state.deathCause&&state.deathCause!=='drown')state.drowned=false;
   if(oldSub&&!state.submerged&&state.swimming)actionEvents.add('surface');
   if(state.grounded&&state.hp>0){
    const oldDown=state.downTimer;state.downTimer=Math.max(0,state.downTimer-h);
    if(oldDown>0&&state.downTimer===0)state.recoverTimer=m.transitions.recoverSeconds;
    else state.recoverTimer=Math.max(0,state.recoverTimer-h);
    state.landingTimer=Math.max(0,state.landingTimer-h);
   }
  }
  state.elapsedSeconds+=dt;
  const dx=state.x-startX,dz=state.z-startZ;state.moving=Math.hypot(dx,dz)>1e-7;if(state.moving)state.yaw=Math.atan2(dx,dz);
  if(!inAttackState()&&state.activeAttack)cancelAttack();
  for(const role of actionEvents)await activate(role);
  await selectMotion();
  // Physical displacement drives real action sound; no fabricated timer while stationary or swimming.
  if(state.moving&&state.grounded&&state.hp>0){footstepClock+=dt;if(footstepClock>=m.movement.footstepIntervalSeconds){footstepClock%=m.movement.footstepIntervalSeconds;sound(actions.get(state.speedMode==='horse'?'fast':'walk').actionId,'footstep');}}
  else if(state.moving&&state.swimming&&!state.diving&&state.hp>0){footstepClock+=dt;if(footstepClock>=m.movement.footstepIntervalSeconds){footstepClock%=m.movement.footstepIntervalSeconds;sound(actions.get('swim').actionId,'stroke');}}
  else footstepClock=0;
  return snapshot();
 }
 const dispatch=createEventDispatcher({events:m.events,programs:m.programs,handlers:{
  'actor.physics':physicsHandler,'actor.attack':attackHandler,'actor.finished':finishHandler,'actor.action':applyAction,'actor.audio':applyAudio
 }});
 return {
  tick(payload){if(closed)throw Error('Actor runtime disposed');return dispatch(m.eventIds.tick,payload);},
  attack(){if(closed)throw Error('Actor runtime disposed');return dispatch(m.eventIds.attack);},
  motionFinished(clipName){if(closed)return Promise.resolve(false);return dispatch(m.eventIds.motionFinished,{clipName});},
  getState:snapshot,
  dispose(){if(closed)return;closed=true;cancelAttack();stopMotion();}
 };
}
