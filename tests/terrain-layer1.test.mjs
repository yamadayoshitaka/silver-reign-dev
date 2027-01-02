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

test("refined L1 preserves source samples and edge continuity with collider parity",()=>{
 const h={width:3,depth:3,heights:[0,0,0,0,1,0,0,0,0],cellSizeMeters:4};
 const l=buildTerrainLayer1({baseMaster:{id:"BASE-R"},revision:4,heightfield:h,policy:{refineTerrain:true}});
 assert.equal(l.vertices.length,25);
 assert.equal(l.collider.width,5);
 assert.equal(l.collider.cellSizeMeters,2);
 for(let z=0;z<3;z++)for(let x=0;x<3;x++)
   assert.equal(sampleTerrainHeight(l.collider,x*4,z*4),h.heights[z*3+x]);
 for(const v of l.vertices) assert.ok(Math.abs(sampleTerrainHeight(l.collider,v[0],v[2])-v[1])<1e-9);
});

test("L1 contact rejects nonfinite coordinates and parameters, even outside terrain",()=>{
 const l=buildTerrainLayer1({baseMaster:{id:"BASE-SAFE"},revision:1,heightfield:{width:2,depth:2,heights:[0,0,0,0]}});
 for(const overrides of [{x:NaN},{z:Infinity},{footY:NaN},{footY:Infinity},{skinWidth:-1},{maxSnapDown:-1}])
  assert.throws(()=>resolveGroundContact({collider:l.collider,x:100,z:100,footY:0,...overrides}),/Invalid contact parameters/);
 assert.equal(resolveGroundContact({collider:l.collider,x:100,z:100,footY:0}).reason,"outside-heightfield");
});

test("L1 contact validates movement input before attempting collider sampling",()=>{
 assert.throws(()=>resolveGroundContact({collider:null,x:NaN,z:0,footY:0}),/Invalid contact parameters/);
 assert.throws(()=>resolveGroundContact({collider:null,x:0,z:0,footY:Infinity}),/Invalid contact parameters/);
 assert.throws(()=>resolveGroundContact({collider:null,x:0,z:0,footY:0,maxSnapDown:-.1}),/Invalid contact parameters/);
 assert.throws(()=>resolveGroundContact({collider:null,x:0,z:0,footY:0}),/Missing heightfield collider/);
});
