import test from 'node:test';
import assert from 'node:assert/strict';
import {stepWaterVitals} from '../src/core/dev2-physics/water-vitals.mjs';
import {stepDive} from '../src/core/dev2-physics/terrain-dive.mjs';
import {swimFaceState,SURFACE_FACE_CLEARANCE_M} from '../src/core/dev2-physics/swim-face-clearance.mjs';
import {shouldEnterSwimming} from '../src/core/dev2-physics/terrain-swim-transition.mjs';

const rules={maxStamina:100,drainPerSecond:4,recoverPerSecond:12,damageStartSeconds:25,deathSeconds:30};
const initial=()=>({hp:100,stamina:100,air:30,underwaterSeconds:0,drowned:false,exhausted:false});
test('registered underwater boundary: 25 seconds safe, 30 seconds fatal',()=>{
 let s=initial();
 for(let i=0;i<25;i++)s={...s,...stepWaterVitals(s,{dt:1,swimming:true,submerged:true,rules})};
 assert.equal(s.hp,100);
 assert.equal(s.underwaterSeconds,25);
 s={...s,...stepWaterVitals(s,{dt:1,swimming:true,submerged:true,rules})};
 assert.equal(s.hp,80);
 for(let i=0;i<4;i++)s={...s,...stepWaterVitals(s,{dt:1,swimming:true,submerged:true,rules})};
 assert.equal(s.hp,0);
 assert.equal(s.air,0);
 assert.equal(s.drowned,true);
});
test('surfacing and shore exit reset continuous submersion without phantom damage',()=>{
 let s=initial();
 for(let i=0;i<24;i++)s={...s,...stepWaterVitals(s,{dt:1,swimming:true,submerged:true,rules})};
 s={...s,...stepWaterVitals(s,{dt:1,swimming:true,submerged:false,rules})};
 assert.equal(s.underwaterSeconds,0);
 assert.equal(s.air,30);
 s={...s,...stepWaterVitals(s,{dt:1,swimming:false,submerged:false,rules})};
 assert.equal(s.hp,100);
 assert.equal(s.underwaterSeconds,0);
});
test('swimming entry and buoyancy share measured face clearance',()=>{
 const neckHeightM=1.6,terrainY=-3,waterY=0;
 assert.equal(shouldEnterSwimming({waterY,terrainY,avatarY:-2,neckHeightM}),true);
 const pose=stepDive({y:-2,velocity:0,terrainY,waterY,neckHeightM,dt:1,diving:false,swimming:true});
 const face=swimFaceState({feetY:pose.y,faceOffsetM:neckHeightM,waterY});
 assert.ok(Number.isFinite(face.clearanceM));
 assert.ok(pose.y>=terrainY+0.15);
 assert.ok(SURFACE_FACE_CLEARANCE_M>0);
 assert.equal(shouldEnterSwimming({waterY,terrainY:waterY-neckHeightM-0.1,avatarY:-2,neckHeightM}),false);
});
