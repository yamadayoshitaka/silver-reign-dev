import test from "node:test";
import assert from "node:assert/strict";
import {buildTerrainLayer1,sampleTerrainHeight,resolveGroundContact} from "../src/core/terrain-layer1.mjs";
test("L1 mesh and collider use identical triangle interpolation on a slope",()=>{
 const l=buildTerrainLayer1({baseMaster:{id:"BASE-T"},revision:3,heightfield:{width:2,depth:2,heights:[0,0,0,10],cellSizeMeters:2}});
 assert.equal(l.triangles.length,2);assert.equal(l.vertices.length,4);
 assert.equal(sampleTerrainHeight(l.collider,1,1),0);
 assert.equal(sampleTerrainHeight(l.collider,1.5,1.5),5);
 const c=resolveGroundContact({collider:l.collider,x:1.5,z:1.5,footY:3});
 assert.equal(c.grounded,true);assert.equal(c.footY,5.02);
 assert.equal(resolveGroundContact({collider:l.collider,x:1.5,z:1.5,footY:8}).grounded,false);
});
test("L1 rejects corrupt heightfields and out of bounds contact",()=>{
 assert.throws(()=>buildTerrainLayer1({baseMaster:{id:"X"},revision:1,heightfield:{width:2,depth:2,heights:[0]}}));
 const l=buildTerrainLayer1({baseMaster:{id:"X"},revision:1,heightfield:{width:2,depth:2,heights:[0,0,0,0]}});
 assert.equal(sampleTerrainHeight(l.collider,100,100),null);
 assert.equal(resolveGroundContact({collider:l.collider,x:100,z:100,footY:0}).grounded,false);
});
