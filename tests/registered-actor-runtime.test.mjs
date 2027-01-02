import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRegisteredActorRuntime} from '../src/core/registered-actor-runtime.mjs';
import {buildTerrainLayer1} from '../src/core/terrain-layer1.mjs';
import {stepDive} from '../src/core/dev2-physics/terrain-dive.mjs';
import {stepGroundVertical} from '../src/core/dev2-physics/terrain-capsule-physics.mjs';
import {shouldEnterSwimming} from '../src/core/dev2-physics/terrain-swim-transition.mjs';
const master=JSON.parse(fs.readFileSync(new URL('../design/registered-actor-runtime.json',import.meta.url)));
const p={id:'test',speed:3.2,gravity:9.81,radius:.32,height:1.75,skinWidth:.02,maxSlopeDegrees:35,maxStepHeight:.3,snapDistance:.2,maxSubstep:.12,maxFrameSeconds:.1};
const field=(height=0)=>buildTerrainLayer1({baseMaster:{id:'TEST'},heightfield:{width:128,depth:16,cellSizeMeters:2,heights:Array.from({length:128*16},(_,i)=>typeof height==='function'?height(i%128,Math.floor(i/128)):height)},revision:1}).collider;
function create(options={}){const played=[],sounds=[],stops=[];const actor=createRegisteredActorRuntime({collider:field(),policy:p,master,spawn:{x:2,z:4},hasMotion:()=>true,playMotion:(clip,o)=>played.push([clip,o]),stopMotion:()=>stops.push(true),emitAudio:(action,event)=>sounds.push([action,event]),...options});return {actor,played,sounds,stops};}
const frame=(actor,options={})=>actor.tick({x:0,z:0,dive:false,speedMode:'human',dt:.1,...options});
test('source speeds, analog and retained movement during ordered 3-hit combo',async()=>{
 const {actor,played,sounds}=create();
 await frame(actor,{dt:0});
 assert.equal(played.at(-1)[0],'idle');
 assert.equal(await actor.attack(),true);assert.equal(played.at(-1)[0],'slash_down');
 assert.equal(await actor.attack(),true);assert.equal(await actor.attack(),true);assert.equal(await actor.attack(),true);assert.equal(await actor.attack(),false);
 const state=await frame(actor,{x:.5});assert.ok(Math.abs(state.x-2-(32/3*.5*.1))<1e-9);
 assert.equal(state.activeAttack,'weak');
 assert.equal(await actor.motionFinished('fake'),false);
 await actor.motionFinished('slash_down');assert.equal(played.at(-1)[0],'slash_diag');
 await actor.motionFinished('slash_diag');assert.equal(played.at(-1)[0],'thrust');
 await actor.motionFinished('thrust');assert.equal(played.at(-1)[0],'slash_down');
 await actor.motionFinished('slash_down');
 const prior=actor.getState().x;
 const horse=await frame(actor,{x:.5,speedMode:'horse'});
 assert.ok(Math.abs(horse.x-prior-32*.5*.1)<1e-9);
 assert.equal(played.at(-1)[0],'run');assert.ok(sounds.some(([id])=>id==='ACT-DEV2-slash_diag'));
});
test('fall >3 seconds damages HP, stays airborne and down/recovery do not embed',async()=>{
 const {actor,played}=create({spawn:{x:2,z:4,footY:200}});
 let s;for(let i=0;i<29;i++)s=await frame(actor);
 assert.equal(s.hp,100);assert.equal(s.grounded,false);assert.equal(s.clipName,'fall');
 for(let i=0;i<3;i++)s=await frame(actor);
 assert.ok(s.hp<100);assert.equal(s.grounded,false);
 for(let i=0;i<70;i++){s=await frame(actor);assert.ok(s.footY>=p.skinWidth-1e-8)}
 assert.ok(played.some(([clip])=>clip==='down'));assert.ok(played.some(([clip])=>clip==='recover'));assert.equal(s.grounded,true);assert.equal(s.clipName,'idle');
});
test('swim surface breath, dive 25s hp drain and 30s terminal drown; no missing motion substitution',async()=>{
 let {actor}=create({collider:field(-25),spawn:{x:2,z:4,footY:-1.6},waterAt:()=>0});
 let s;for(let i=0;i<100;i++)s=await frame(actor);
 assert.equal(s.swimming,true);assert.equal(s.submerged,false);assert.equal(s.hp,100);assert.equal(s.air,30);
 ({actor}=create({collider:field(-25),waterAt:()=>0,hasMotion:clip=>clip==='idle'}));
 for(let i=0;i<250;i++)s=await frame(actor,{dive:true});
 assert.ok(Math.abs(s.underwaterSeconds-25)<1e-7);assert.ok(s.hp>99.999);assert.equal(s.motionMissing,'MOT-P245-DEV-DIVE');assert.equal(s.clipName,null);
 for(let i=0;i<10;i++)s=await frame(actor,{dive:true});
 assert.ok(s.hp<81&&s.hp>79);assert.equal(s.drowned,false);
 for(let i=0;i<40;i++)s=await frame(actor,{dive:true});
 assert.equal(s.hp,0);assert.equal(s.drowned,true);assert.equal(s.deathCause,'drown');assert.equal(s.motionMissing,'MOT-P245-DEV-DROWN');
 assert.equal(await actor.attack(),false);
});
test('water visible below cliff must not teleport actor to water surface',async()=>{
 const {actor}=create({collider:field(-25),spawn:{x:2,z:4,footY:120},waterAt:()=>0});
 const s=await frame(actor);assert.equal(s.swimming,false);assert.ok(s.footY>119&&s.footY<120);
});
test('registered horizontal sweep blocks movement without altering authoritative support',async()=>{
 const {actor}=create({sweepHorizontal:({x,z})=>({x,z})});
 const state=await frame(actor,{x:1});assert.equal(state.x,2);assert.equal(state.moving,false);assert.ok(state.footY>=p.skinWidth);
});

test('physics rejects inverted water surfaces and invalid capsule movement bounds',async()=>{
 const {sweepCapsule}=await import('../src/core/dev2-physics/terrain-capsule-physics.mjs');
 const {shouldEnterSwimming}=await import('../src/core/dev2-physics/terrain-swim-transition.mjs');
 const {stepDive}=await import('../src/core/dev2-physics/terrain-dive.mjs');
 const base={x:0,z:0,targetX:1,targetZ:0,height:()=>0};
 for(const patch of [{radius:0},{maxSlopeDeg:90},{stepM:-1},{targetX:Infinity}]){
  assert.throws(()=>sweepCapsule({...base,...patch}),/invalid capsule sweep parameters/);
 }
 assert.equal(shouldEnterSwimming({waterY:-1,terrainY:0,avatarY:0,neckHeightM:1}),false);
 assert.throws(()=>stepDive({y:0,terrainY:0,waterY:-1,neckHeightM:1,dt:.016,diving:true,swimming:true}),/invalid dive state/);
});

test('DEV2 slope and support provenance stays tied to pinned source and L1 triangles',async()=>{
 const {terrainSupport}=await import('../src/core/terrain-locomotion.mjs');
 const {readFileSync}=await import('node:fs');
 const source=JSON.parse(readFileSync(new URL('../data/migration/dev2-erindor/source-manifest.json',import.meta.url)));
 assert.equal(master.sourceCommit,source.source.commitSha);
 assert.equal(source.worldGeometry.triangleDiagonal,'NE-SW');
 const collider=field(0),a=terrainSupport(collider,2,2,p);
 assert.ok(a&&Math.abs(a.slope)<1e-9);
 assert.equal(a.footY,p.skinWidth);
 assert.equal(p.maxSlopeDegrees,35);
});

test('saved 2D L1 collider is authoritative for water depth and dry terrain',async()=>{
 const {resolveRegisteredWaterDepth}=await import('../src/core/dev2-physics/terrain-swim-transition.mjs');
 const collider=field(2);
 assert.deepEqual(resolveRegisteredWaterDepth({collider,x:4,z:4,waterY:5}),{terrainY:2,waterY:5,depth:3,wet:true});
 assert.deepEqual(resolveRegisteredWaterDepth({collider,x:4,z:4,waterY:1}),{terrainY:2,waterY:1,depth:0,wet:false});
 assert.deepEqual(resolveRegisteredWaterDepth({collider,x:4,z:4,waterY:null}),{terrainY:2,waterY:null,depth:0,wet:false});
 assert.equal(resolveRegisteredWaterDepth({collider,x:-1,z:4,waterY:5}),null);
 assert.throws(()=>resolveRegisteredWaterDepth({collider,x:4,z:4,waterY:NaN}));
});

test('cliff entry fires once only after actual immersion, never teleports',async()=>{
 const {actor,sounds}=create({collider:field(-25),spawn:{x:2,z:4,footY:5},waterAt:()=>0});
 let s=await frame(actor);
 assert.equal(s.swimming,false);
 assert.ok(s.footY<5&&s.footY>4);
 for(let i=0;i<40;i++)s=await frame(actor);
 assert.equal(s.swimming,true);
 assert.equal(sounds.filter(([id])=>id==='ACT-NEWDEV-ENTERWATER').length,1);
 for(let i=0;i<20;i++)await frame(actor);
 assert.equal(sounds.filter(([id])=>id==='ACT-NEWDEV-ENTERWATER').length,1);
});
test('walkable L1 slope advances but steep rising L1 is collision blocked',async()=>{
 const slope=field((x)=>x*.1),walk=create({collider:slope,spawn:{x:2,z:4}});
 const before=walk.actor.getState().x;
 for(let i=0;i<5;i++)await frame(walk.actor,{x:1});
 assert.ok(walk.actor.getState().x>before);
 const cliff=field((x)=>x>=3?15:0),blocked=create({collider:cliff,spawn:{x:2,z:4}});
 for(let i=0;i<10;i++)await frame(blocked.actor,{x:1});
 assert.ok(blocked.actor.getState().x<6);
 assert.ok(blocked.actor.getState().footY<15);
});

test('saved policy controls ground snap threshold without hardcoded step value',async()=>{
 const {stepGroundVertical}=await import('../src/core/dev2-physics/terrain-capsule-physics.mjs');
 const base={y:1,velocity:0,fallStartY:null,fallSeconds:0,supportY:.65,dt:.1,hp:100};
 const strict=stepGroundVertical({...base,stepM:.2});
 const lenient=stepGroundVertical({...base,stepM:.5});
 assert.equal(lenient.y,.65);
 assert.equal(lenient.fallStartY,null);
 assert.notEqual(strict.fallStartY,null);
 const {actor}=create({policy:{...p,maxStepHeight:.5}});
 const state=await frame(actor);
 assert.ok(state.footY>=p.skinWidth);
});

test('capsule sweep passes low ledge and blocks tall ledge with same master step allowance',async()=>{
 const {sweepCapsule}=await import('../src/core/dev2-physics/terrain-capsule-physics.mjs');
 const height=(x)=>x>=3?0.3:0;
 const low=sweepCapsule({x:2,z:4,y:0,targetX:4,targetZ:4,height,stepM:.5,maxSlopeDeg:35,radius:.3});
 const high=sweepCapsule({x:2,z:4,y:0,targetX:4,targetZ:4,height:(x)=>x>=3?2:0,stepM:.5,maxSlopeDeg:35,radius:.3});
 assert.equal(low.x,4);
 assert.ok(high.x<3);
 assert.ok(high.supportY<2);
});

test('saved 2D sloped terrain drives footprint elevation without hovering or penetration',async()=>{
 const collider=field((x,z)=>x*.08+z*.025);
 const {actor}=create({collider,spawn:{x:4,z:6}});
 const {terrainSupport}=await import('../src/core/terrain-locomotion.mjs');
 let prev=actor.getState().x;
 for(let i=0;i<24;i++){
  const state=await frame(actor,{x:1,z:0});
  const contact=terrainSupport(collider,state.x,state.z,p);
  assert.ok(contact,'actor stays within saved L1');
  assert.ok(state.x>=prev,'actor never moves backwards');
  assert.ok(Math.abs(state.footY-contact.footY)<.03,'feet track saved 2D L1 within skin');
  prev=state.x;
 }
 assert.ok(prev>4);
});

test('saved L1 contact, step and fall regression use one registered physics source',async()=>{
 const collider=field((x)=>x>=8?-3:x*.04);
 const {actor}=create({collider,spawn:{x:3,z:4}});
 const {terrainSupport}=await import('../src/core/terrain-locomotion.mjs');
 let grounded=0;
 for(let i=0;i<35;i++){
  const s=await frame(actor,{x:1});
  const contact=terrainSupport(collider,s.x,s.z,p);
  assert.ok(contact);
  if(s.grounded){grounded++;assert.ok(s.footY>=contact.footY-.03)}
 }
 assert.ok(grounded>0);
 // Falling is checked from an explicit above-ground spawn, rather than assuming
 // the walking avatar reaches a distant ledge in a fixed number of frames.
 const drop=create({collider,spawn:{x:9,z:4,footY:3}});
 const falling=await frame(drop.actor);
 const floor=terrainSupport(collider,falling.x,falling.z,p);
 assert.ok(floor);
 assert.equal(falling.grounded,false);
 assert.ok(falling.footY>floor.footY);
});

test('horse action uses exact registered run while moving and returns through attack to run then idle',async()=>{
 const {actor,played}=create();
 const humanStart=actor.getState().x;
 const human=await frame(actor,{x:.5});
 const horse=await frame(actor,{x:.5,speedMode:'horse'});
 assert.ok(Math.abs((horse.x-human.x)/(human.x-humanStart)-3)<1e-8);
 assert.equal(horse.clipName,'run');
 assert.equal(horse.actionId,'ACT-DEV2-run');
 assert.equal(await actor.attack(),true);
 let s=await frame(actor,{x:.5,speedMode:'horse'});
 assert.equal(s.clipName,'slash_down');assert.ok(s.x>horse.x);
 await actor.motionFinished('slash_down');
 assert.equal(actor.getState().clipName,'run');
 s=await frame(actor,{speedMode:'horse'});
 assert.equal(s.clipName,'idle');assert.equal(s.moving,false);
 assert.equal(played.at(-1)[0],'idle');
 assert.ok(Math.abs(s.elapsedSeconds-.4)<1e-8);
});
test('dive release resets breath only after measured face clears surface',async()=>{
 const {actor,sounds}=create({collider:field(-25),spawn:{x:2,z:4,footY:-1.48},waterAt:()=>0});
 let s;for(let i=0;i<40;i++)s=await frame(actor);
 assert.equal(s.clipName,'swim_tread');assert.equal(s.air,30);
 const beforeX=s.x,surfacesBefore=sounds.filter(([id])=>id==='ACT-NEWDEV-SURFACE').length;
 s=await frame(actor,{x:1,speedMode:'horse'});
 assert.equal(s.clipName,'swim');assert.ok(Math.abs(s.x-beforeX-.25)<1e-8);
 for(let i=0;i<20;i++)s=await frame(actor,{dive:true});
 assert.equal(s.clipName,'dive');assert.ok(s.underwaterSeconds>1);
 s=await frame(actor,{dive:false});assert.equal(s.submerged,true);assert.ok(s.air<30);
 for(let i=0;i<100&&s.submerged;i++)s=await frame(actor);
 assert.equal(s.submerged,false);assert.equal(s.air,30);assert.equal(s.underwaterSeconds,0);
 assert.equal(sounds.filter(([id])=>id==='ACT-NEWDEV-SURFACE').length-surfacesBefore,1);
});
test('saved graded shoreline permits swim exit and grounded land return with one event',async()=>{
 const terrain=field(x=>-4+x*.4);
 const {actor,sounds}=create({collider:terrain,spawn:{x:2,z:4,footY:-1.48},waterAt:()=>0});
 const {terrainSupport}=await import('../src/core/terrain-locomotion.mjs');
 let s;for(let i=0;i<30;i++)s=await frame(actor);
 assert.equal(s.swimming,true);
 for(let i=0;i<120;i++){
  s=await frame(actor,{x:1,speedMode:'human'});
  const ground=terrainSupport(terrain,s.x,s.z,p);
  assert.ok(s.footY>=ground.footY-1e-8);
  if(s.grounded&&!s.swimming&&s.x>20)break;
 }
 assert.equal(s.swimming,false);assert.equal(s.grounded,true);assert.equal(s.submerged,false);
 assert.equal(s.clipName,'walk');assert.equal(s.air,30);
 assert.equal(sounds.filter(([id])=>id==='ACT-NEWDEV-EXITWATER').length,1);
});
test('death at thirty submerged seconds rejects all further movement and attacks',async()=>{
 const {actor,sounds}=create({collider:field(-25),waterAt:()=>0});
 let s;for(let i=0;i<300;i++)s=await frame(actor,{dive:true});
 assert.equal(s.hp,0);assert.equal(s.clipName,'drown');assert.equal(s.deathCause,'drown');
 const prior=s;
 for(let i=0;i<10;i++)s=await frame(actor,{x:1,dive:false,speedMode:'horse'});
 assert.equal(s.x,prior.x);assert.equal(s.z,prior.z);assert.equal(s.hp,0);assert.equal(s.drowned,true);
 assert.equal(await actor.attack(),false);assert.equal(sounds.filter(([id])=>id==='ACT-DEV2-drown').length,1);
});
test('sloped support retains landing, down and recovery footprint height after >3s fall',async()=>{
 const terrain=field((x,z)=>x*.1+z*.08),{actor,played}=create({collider:terrain,spawn:{x:2,z:4,footY:180}});
 const {terrainSupport}=await import('../src/core/terrain-locomotion.mjs');
 const ground=terrainSupport(terrain,2,4,p);
 let s,downSeen=false,recoverSeen=false;
 for(let i=0;i<100;i++){
  s=await frame(actor);
  assert.ok(s.footY>=ground.footY-1e-8);
  if(s.clipName==='down'||s.clipName==='recover'){
   assert.ok(s.hp<100);assert.ok(Math.abs(s.footY-ground.footY)<1e-8);
   downSeen||=s.clipName==='down';recoverSeen||=s.clipName==='recover';
  }
  if(s.grounded&&recoverSeen&&s.clipName==='idle')break;
 }
 assert.ok(downSeen&&recoverSeen);assert.ok(played.some(([c])=>c==='down'));assert.equal(s.clipName,'idle');
});

test('shoreline exit clears immersion and prevents drowning after prolonged dry travel',async()=>{
 const terrain=field(x=>-4+x*.4);
 const {actor,sounds}=create({collider:terrain,spawn:{x:2,z:4,footY:-1.48},waterAt:()=>0});
 let s;
 for(let i=0;i<30;i++)s=await frame(actor);
 assert.equal(s.swimming,true);
 for(let i=0;i<120;i++){
  s=await frame(actor,{x:1});
  if(s.grounded&&!s.swimming&&s.x>20)break;
 }
 assert.equal(s.swimming,false);
 assert.equal(s.submerged,false);
 assert.equal(s.underwaterSeconds,0);
 for(let i=0;i<300;i++)s=await frame(actor);
 assert.equal(s.hp,100);
 assert.equal(s.drowned,false);
 assert.equal(s.air,30);
 assert.equal(sounds.filter(([id])=>id==='ACT-NEWDEV-EXITWATER').length,1);
});

test('swim/tread/dive select exact registered motion IDs while preserving water speed',async()=>{
 const {actor,played}=create({collider:field(-5),waterAt:()=>0});
 let s=await frame(actor);
 assert.equal(s.swimming,true);
 assert.equal(s.clipName,'swim_tread');
 const tread=played.at(-1);assert.equal(tread[1].motionId,master.actions.find(a=>a.role==='tread').requestedMotionId);
 const x0=s.x;
 s=await frame(actor,{x:1});
 assert.equal(s.clipName,'swim');
 assert.equal(played.at(-1)[1].motionId,master.actions.find(a=>a.role==='swim').requestedMotionId);
 assert.ok(Math.abs(s.x-x0-master.movement.waterMps*.1)<1e-8);
 s=await frame(actor,{dive:true});
 assert.equal(s.clipName,'dive');
 assert.equal(played.at(-1)[1].motionId,master.actions.find(a=>a.role==='dive').requestedMotionId);
 const noFallback=create({collider:field(-5),waterAt:()=>0,hasMotion:clip=>clip!=='swim_tread'});
 const missing=await frame(noFallback.actor);
 assert.equal(missing.motionMissing,master.actions.find(a=>a.role==='tread').requestedMotionId);
 assert.equal(missing.clipName,null);
 assert.equal(noFallback.played.some(([clip])=>clip==='idle'),false);
});

test('down/recover pose support is active only in grounded registered action states',async()=>{
 const terrain=field((x,z)=>x*.1+z*.08);
 const {actor}=create({collider:terrain,spawn:{x:2,z:4,footY:160}});
 let down=false,recover=false,air=false;
 for(let i=0;i<100;i++){
  const s=await frame(actor);
  if(!s.grounded){air=true;assert.equal(s.groundPoseSupportActive,false)}
  if(s.clipName==='down'||s.clipName==='recover'){
   assert.equal(s.groundPoseSupportActive,true);
   const ground=(await import('../src/core/terrain-locomotion.mjs')).terrainSupport(terrain,s.x,s.z,p);
   assert.ok(s.footY>=ground.footY-1e-8);
   down||=s.clipName==='down';recover||=s.clipName==='recover';
  }
  if(recover&&s.clipName==='idle'){assert.equal(s.groundPoseSupportActive,false);break}
 }
 assert.ok(air&&down&&recover);
});

test('dynamic measured face sensor and dive input control actual submerged transition',async()=>{
 let faceHeight=.5;
 const {actor}=create({collider:field(-6),spawn:{x:2,z:4,footY:-.5},waterAt:()=>0,faceOffsetM:()=>faceHeight});
 let s=await frame(actor);
 assert.equal(s.measuredFaceOffsetM,.5);
 assert.equal(s.swimming,true);
 assert.equal(s.submerged,false);
 faceHeight=.2;
 s=await frame(actor,{dive:true});
 assert.equal(s.measuredFaceOffsetM,.2);
 assert.equal(s.diving,true);
 assert.equal(s.clipName,'dive');
 assert.equal(s.submerged,true);
 faceHeight=.5;
 let surfaced=false;
 for(let i=0;i<60;i++){s=await frame(actor,{dive:false});if(!s.submerged){surfaced=true;break}}
 assert.ok(surfaced);
 assert.equal(s.measuredFaceOffsetM,.5);
 assert.equal(s.air,30);
});

test('saved L1 inclined terrain retains capsule support through fall damage, down and recovery',async()=>{
 const {terrainSupport}=await import('../src/core/terrain-locomotion.mjs');
 const slope=field((x,z)=>.08*x+.05*z);
 const {actor,played}=create({collider:slope,spawn:{x:8,z:8,footY:165}});
 let sawFall=false,sawDown=false,sawRecover=false,sawDamage=false;
 for(let i=0;i<125;i++){
  const s=await frame(actor);
  const support=terrainSupport(slope,s.x,s.z,p);
  assert.ok(support,'saved L1 support must exist');
  assert.ok(s.footY>=support.footY-1e-7,'capsule cannot penetrate registered sloped L1 support');
  if(s.clipName==='fall')sawFall=true;
  if(s.hp<100)sawDamage=true;
  if(s.clipName==='down'){
   sawDown=true;assert.equal(s.grounded,true);assert.equal(s.groundPoseSupportActive,true);
   assert.ok(Math.abs(s.footY-support.footY)<1e-5);
  }
  if(s.clipName==='recover'){
   sawRecover=true;assert.equal(s.grounded,true);assert.equal(s.groundPoseSupportActive,true);
   assert.ok(Math.abs(s.footY-support.footY)<1e-5);
  }
  if(sawRecover&&s.clipName==='idle'){
   assert.equal(s.groundPoseSupportActive,false);
   assert.equal(s.grounded,true);
   break;
  }
 }
 assert.ok(sawFall&&sawDamage&&sawDown&&sawRecover);
 assert.ok(played.some(([clip])=>clip==='down')&&played.some(([clip])=>clip==='recover'));
});

test('saved L1 coastline transitions from land to water, tread, dive and surface without teleporting',async()=>{
 const coast=field((x)=>x<8?1:-6);
 const {actor,played}=create({collider:coast,spawn:{x:4,z:4},waterAt:()=>0,faceOffsetM:()=>.5});
 let s=await frame(actor);
 assert.equal(s.swimming,false);
 let entered=false;
 for(let i=0;i<100;i++){
  s=await frame(actor,{x:1});
  if(s.swimming){entered=true;break}
 }
 assert.ok(entered,'L1 coastline entry must occur');
 assert.ok(s.x>=8,'entry must be over registered submerged terrain');
 // A steep L1 coastal drop may briefly immerse the face on entry; allow buoyancy to settle first.
 let entrySurfaced=!s.submerged;
 for(let i=0;i<100&&!entrySurfaced;i++){s=await frame(actor);entrySurfaced=!s.submerged}
 assert.ok(entrySurfaced,'surface buoyancy must settle after the L1 shoreline drop');
 let diveSeen=false;
 for(let i=0;i<25;i++){s=await frame(actor,{dive:true});if(s.submerged){diveSeen=true;break}}
 assert.ok(diveSeen,'registered dive input must submerge measured face');
 assert.equal(s.clipName,'dive');
 let surfaced=false;
 for(let i=0;i<100;i++){s=await frame(actor);if(!s.submerged){surfaced=true;break}}
 assert.ok(surfaced,'buoyancy must restore surface breathing');
 assert.equal(s.air,master.vitals.deathSeconds);
 assert.ok(played.some(([clip])=>clip==='dive'));
});

test('registered swim transition validates elevation and deep-water spawn independently of dry L1',async()=>{
 const {shouldEnterSwimming}=await import('../src/core/dev2-physics/terrain-swim-transition.mjs');
 const dry={waterY:0,terrainY:4,neckHeightM:.5};
 assert.equal(shouldEnterSwimming({...dry,avatarY:2}),false);
 assert.throws(()=>shouldEnterSwimming({...dry,avatarY:NaN}),/invalid avatar elevation/);
 assert.throws(()=>shouldEnterSwimming({...dry,avatarY:Infinity}),/invalid avatar elevation/);
 const wet={waterY:0,terrainY:-6,neckHeightM:.5};
 assert.equal(shouldEnterSwimming({...wet,avatarY:null}),true);
 assert.equal(shouldEnterSwimming({...wet,avatarY:undefined}),true);
 assert.equal(shouldEnterSwimming({...wet,avatarY:1}),false);
 assert.equal(shouldEnterSwimming({...wet,avatarY:-.7}),true);
});

test('shallow registered L1 water clamps surface buoyancy above seabed and rejects corrupt actor elevation',async()=>{
 const {stepDive}=await import('../src/core/dev2-physics/terrain-dive.mjs');
 const args={terrainY:-.3,waterY:0,neckHeightM:1.6,dt:.1,diving:false,swimming:true};
 let y=.5,velocity=0;
 for(let i=0;i<200;i++){
  const next=stepDive({...args,y,velocity});
  assert.ok(next.y>=args.terrainY+.15-1e-9,'shallow water must never push actor below saved L1 seabed');
  assert.ok(Number.isFinite(next.velocity));
  y=next.y;velocity=next.velocity;
 }
 assert.ok(y>=args.terrainY+.15);
 assert.throws(()=>stepDive({...args,y:NaN}),/invalid dive elevation/);
 assert.throws(()=>stepDive({...args,y:Infinity}),/invalid dive elevation/);
 assert.ok(Number.isFinite(stepDive({...args,y:null}).y));
});

test('registered drowning rules reject zero damage interval and invalid stamina budgets',async()=>{
 const {stepWaterVitals,SWIM_RULES}=await import('../src/core/dev2-physics/water-vitals.mjs');
 const state={stamina:100,hp:100,underwaterSeconds:24.9,air:5.1};
 const args={dt:.1,swimming:true,submerged:true};
 assert.throws(()=>stepWaterVitals(state,{...args,rules:{...SWIM_RULES,deathSeconds:25,damageStartSeconds:25}}),/invalid registered water vitals rules/);
 assert.throws(()=>stepWaterVitals(state,{...args,rules:{...SWIM_RULES,maxStamina:0}}),/invalid registered water vitals rules/);
 assert.throws(()=>stepWaterVitals(state,{...args,rules:{...SWIM_RULES,drainPerSecond:-1}}),/invalid registered water vitals rules/);
 const valid=stepWaterVitals(state,{...args,rules:SWIM_RULES});
 assert.ok(valid.hp<=100&&valid.hp>=0);
 assert.ok(valid.underwaterSeconds>state.underwaterSeconds);
});

test('dive spawn and zero-delta frames never leave feet below registered seabed',()=>{
 const args={terrainY:-10,waterY:0,neckHeightM:1.6,diving:true,swimming:true};
 const atSpawn=stepDive({...args,y:-50,dt:0});
 assert.equal(atSpawn.y,-9.85);
 const paused=stepDive({...args,y:-50,dt:0,swimming:false});
 assert.equal(paused.y,-9.85);
 const advancing=stepDive({...args,y:-50,dt:.1});
 assert.ok(advancing.y>=-9.85);
});

test('zero-depth registered water cannot trigger swimming even with a submerged avatar',()=>{
 assert.equal(shouldEnterSwimming({waterY:0,terrainY:0,avatarY:-2,neckHeightM:1.6}),false);
 assert.equal(shouldEnterSwimming({waterY:0,terrainY:0,avatarY:-2,neckHeightM:1.6,wasSwimming:true}),false);
});

test('seabed contact clears stale downward momentum without suppressing ascent',()=>{
 const args={terrainY:-10,waterY:0,neckHeightM:1.6,diving:true,swimming:true,dt:0};
 assert.equal(stepDive({...args,y:-20,velocity:-5}).velocity,0);
 assert.equal(stepDive({...args,y:-9.85,velocity:-2}).velocity,0);
 assert.equal(stepDive({...args,y:-9.85,velocity:1}).velocity,1);
});

test('paused underwater simulation preserves positive momentum and clamps seabed',()=>{
 const args={terrainY:-10,waterY:0,neckHeightM:1.6,diving:true,swimming:true,dt:0};
 const paused=stepDive({...args,y:-5,velocity:2});
 assert.equal(paused.y,-5);assert.equal(paused.velocity,2);
 const floor=stepDive({...args,y:-20,velocity:-3});
 assert.equal(floor.y,-9.85);assert.equal(floor.velocity,0);
});

test('swimming buoyancy cannot launch avatar above registered waterline',()=>{
 const args={terrainY:-10,waterY:0,neckHeightM:1.6,diving:false,swimming:true,dt:1};
 const ascent=stepDive({...args,y:-0.01,velocity:3});
 assert.ok(ascent.y<=0);
 assert.ok(ascent.velocity<=0 || ascent.y<0);
 const diving=stepDive({...args,y:-3,velocity:-2,diving:true});
 assert.ok(diving.y>=-9.85);
});

test('paused grounded physics preserves falling velocity and elapsed time',()=>{
 const s=stepGroundVertical({y:5,velocity:-2,fallStartY:8,fallSeconds:2.5,supportY:0,dt:0,hp:75});
 assert.deepEqual(s,{y:5,velocity:-2,fallStartY:8,fallSeconds:2.5,hp:75,landed:false,down:false});
});

test('ground physics rejects invalid elapsed time and collision support',()=>{
 const state={y:4,velocity:-1,fallStartY:5,fallSeconds:2,supportY:0,dt:.1,hp:90};
 for(const patch of [{dt:-.1},{dt:NaN},{dt:1.5},{supportY:Infinity},{fallSeconds:-1},{hp:-1}])
  assert.throws(()=>stepGroundVertical({...state,...patch}),/invalid ground vertical state/);
});

test('water breathing rejects corrupt saved air budget rather than silently normalizing it',async()=>{
 const {stepWaterVitals,SWIM_RULES}=await import('../src/core/dev2-physics/water-vitals.mjs');
 const state={stamina:100,hp:100,underwaterSeconds:0};
 for(const air of [-1,Infinity,NaN,SWIM_RULES.deathSeconds+1])
  assert.throws(()=>stepWaterVitals({...state,air},{dt:.1,swimming:true,submerged:true}),/invalid registered air budget/);
 const recovered=stepWaterVitals({...state,underwaterSeconds:25,air:5},{dt:0,swimming:false,submerged:false});
 assert.equal(recovered.air,30);assert.equal(recovered.underwaterSeconds,0);
});

test('releasing dive clears downward momentum and starts buoyant surfacing',()=>{const initial={y:-3,velocity:-4,terrainY:-10,waterY:0,neckHeightM:1.6,dt:.1,diving:false,swimming:true};const next=stepDive(initial);assert.ok(next.y>initial.y,'surfacing must move upward');assert.ok(next.velocity>0,'stale dive velocity must be cleared');});

test('registered dive release restores breathable face state without carrying an underwater clock',async()=>{
 const {actor}=create({collider:field(-25),spawn:{x:2,z:4,footY:-1.6},waterAt:()=>0});
 let s;
 for(let i=0;i<70;i++)s=await frame(actor,{dive:true});
 assert.equal(s.swimming,true);assert.equal(s.submerged,true);assert.ok(s.underwaterSeconds>0);
 for(let i=0;i<150;i++){s=await frame(actor,{dive:false});if(!s.submerged)break}
 assert.equal(s.swimming,true);assert.equal(s.submerged,false);
 assert.equal(s.underwaterSeconds,0);assert.equal(s.air,30);assert.equal(s.hp,100);
 actor.dispose();
});

test('registered drowned actor cannot translate or attack after the thirty-second threshold',async()=>{
 const {actor}=create({collider:field(-25),spawn:{x:2,z:4,footY:-1.6},waterAt:()=>0});
 let s;
 for(let i=0;i<300;i++)s=await frame(actor,{dive:true});
 assert.equal(s.hp,0);assert.equal(s.deathCause,'drown');
 const at={x:s.x,z:s.z};
 s=await frame(actor,{x:1,z:0,dive:true});
 assert.equal(s.x,at.x);assert.equal(s.z,at.z);assert.equal(s.moving,false);
 assert.equal(s.clipName,'drown');assert.equal(await actor.attack(),false);
 actor.dispose();
});

test('water damage boundaries are exact at 25 and 30 seconds, and surfacing clears breath debt',async()=>{
 const {stepWaterVitals}=await import('../src/core/dev2-physics/water-vitals.mjs');
 const s={stamina:100,hp:100,underwaterSeconds:24.95,air:5.05};
 const at25=stepWaterVitals(s,{dt:.05,swimming:true,submerged:true});
 assert.equal(at25.hp,100);assert.ok(Math.abs(at25.underwaterSeconds-25)<1e-8);
 const after25=stepWaterVitals(at25,{dt:.1,swimming:true,submerged:true});
 assert.ok(after25.hp<100&&after25.hp>97);
 const near30=stepWaterVitals({...after25,underwaterSeconds:29.95,air:.05},{dt:.05,swimming:true,submerged:true});
 assert.equal(near30.hp,0);assert.equal(near30.drowned,true);
 const surfaced=stepWaterVitals({...after25,underwaterSeconds:29.95,air:.05},{dt:0,swimming:true,submerged:false});
 assert.equal(surfaced.underwaterSeconds,0);assert.equal(surfaced.air,30);assert.equal(surfaced.drowned,false);
});

test('shoreline depth hysteresis retains registered swimming across a shallow L1 seam',()=>{
 const f={waterY:-5,neckHeightM:1.6,avatarY:-6.5};
 assert.equal(shouldEnterSwimming({...f,terrainY:-6.80,wasSwimming:false}),false,'new entry requires full face-clearance margin');
 assert.equal(shouldEnterSwimming({...f,terrainY:-6.80,wasSwimming:true}),true,'already-swimming actor must not flip to falling at seam');
 assert.equal(shouldEnterSwimming({...f,terrainY:-6.70,wasSwimming:true}),false,'actual shallow exit must still work');
 assert.equal(shouldEnterSwimming({...f,terrainY:-5,wasSwimming:true}),false,'dry land must never keep swimming');
});
