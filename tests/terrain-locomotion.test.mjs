import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildTerrainLayer1} from "../src/core/terrain-layer1.mjs";
import {spawnTerrainActor,stepTerrainActor,terrainSupport} from "../src/core/terrain-locomotion.mjs";
const p=JSON.parse(readFileSync(new URL("../design/walk3d-runtime-masters.json",import.meta.url))).physicsPolicy;
const terrain=fn=>buildTerrainLayer1({baseMaster:{id:"BASE-TEST"},revision:1,heightfield:{width:9,depth:9,cellSizeMeters:1,heights:Array.from({length:81},(_,i)=>fn(i%9,Math.floor(i/9)))}}).collider;
test("support stays above triangle geometry while moving uphill and downhill across cell seams",()=>{
 const c=terrain(x=>x*0.4);let a=spawnTerrainActor(c,{x:2,z:3},p);
 for(const direction of [1,-1])for(let i=0;i<20;i++){
  a=stepTerrainActor(c,a,{x:direction,y:0},0.05,p);
  assert.ok(a.footY>=terrainSupport(c,a.x,a.z,p).footY-1e-8);assert.ok(a.grounded);
 }
 assert.ok(Math.abs(a.x-2)<1e-8);
});
test("steep ascent is blocked; footprint never leaves registered heightfield",()=>{
 const c=terrain(x=>Math.max(0,x-3)*2);let a=spawnTerrainActor(c,{x:2,z:3},p);
 for(let i=0;i<60;i++)a=stepTerrainActor(c,a,{x:1,y:0},0.05,p);
 assert.ok(a.x<=3.01);assert.ok(a.footY>=terrainSupport(c,a.x,a.z,p).footY-1e-8);
 for(let i=0;i<60;i++)a=stepTerrainActor(c,a,{x:-1,y:0},0.05,p);
 assert.ok(a.x>=p.radius);
});
test("airborne actor falls under gravity instead of snapping to the ground",()=>{
 const c=terrain(()=>0);let a={...spawnTerrainActor(c,{x:3,z:3},p),footY:4,velocityY:0,grounded:false};
 a=stepTerrainActor(c,a,{x:0,y:0},0.05,p);assert.ok(a.footY>3.9);assert.equal(a.grounded,false);
 for(let i=0;i<30;i++)a=stepTerrainActor(c,a,{x:0,y:0},0.05,p);
 assert.equal(a.footY,p.skinWidth);assert.equal(a.grounded,true);
});
test("input diagonal speed bounded; invalid physics data fails safe",()=>{
 const c=terrain(()=>0), a=spawnTerrainActor(c,{x:4,z:4},p);
 const b=stepTerrainActor(c,a,{x:2,y:2},0.05,p);
 assert.ok(Math.hypot(b.x-a.x,b.z-a.z)<=p.speed*0.05+1e-8);
 assert.throws(()=>stepTerrainActor(c,a,{x:0,y:0},1,p));
 assert.throws(()=>spawnTerrainActor(c,{x:0,z:0},p));
});
