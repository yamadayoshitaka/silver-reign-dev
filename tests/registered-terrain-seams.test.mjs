import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRegisteredTerrainBatches,registeredTerrainNormal,registeredTerrainSurfaceWeights,registeredRoadCrossSections} from '../src/core/registered-terrain-seams.mjs';
import {sampleTerrainHeight} from '../src/core/terrain-layer1.mjs';
import {createRegisteredTerrainBlendMaterial} from '../src/viewer/registered-terrain-material.mjs';
const mk=(id,repeatMeters)=>({id,profile:{repeatMeters}}), A=mk('grass',2),B=mk('sand',3),C=mk('rock',4),D=mk('forest',2);
const plan={geometry:{originX:10,originZ:20,columns:2,rows:2,sectorSizeMeters:4,runtimeSubdivisionsPerSector:2},policy:{terrainSeams:{id:'registered-seam',status:'test-only',transition:'shared-grid-vertex',maxMaterialsPerTriangle:4}},
 collider:{type:'heightfield',originX:10,originZ:20,width:5,depth:5,cellSizeMeters:2,heights:Array.from({length:25},(_,i)=>Math.sin(i%5)+Math.cos(Math.floor(i/5)))},
 cells:[0,1,2,3].map(i=>({sx:i%2,sz:Math.floor(i/2),key:(i%2)+','+Math.floor(i/2),baseId:'base',debugMaterial:{color:'#888888'}})),
 surfaces:new Map([['0,0',A],['1,0',B],['0,1',C],['1,1',D]])};
test('saved material boundary and four-way corner use only registered adjacent IDs',()=>{
 const weights=(x,z)=>Object.fromEntries(registeredTerrainSurfaceWeights(plan,x,z).map(w=>[w.material.id,w.weight]));
 assert.deepEqual(weights(12,22),{grass:1});
 assert.deepEqual(weights(14,22),{grass:.5,sand:.5});
 assert.deepEqual(weights(14,24),{forest:.25,grass:.25,rock:.25,sand:.25});
 assert.deepEqual(weights(10,20),{grass:1});
 const same={...plan,surfaces:new Map([...plan.surfaces].map(([k])=>[k,A]))};
 assert.deepEqual(registeredTerrainSurfaceWeights(same,14,24),[{material:A,weight:1}]);
});
test('all duplicate render vertices agree in height, shared normal and material weights across batches',()=>{
 const {batches,stats}=buildRegisteredTerrainBatches(plan);
 assert.equal(stats.triangles,32);assert.equal(stats.sharedVertices,25);assert.ok(stats.mixedTriangles>0);assert.equal(stats.transitionMeters,2);
 const vertices=new Map();
 for(const b of batches){
  assert.ok(b.materials.length<=4);
  for(let i=0;i<b.positions.length/3;i++){
   const [x,y,z]=b.positions.slice(i*3,i*3+3),normal=b.normals.slice(i*3,i*3+3),weights=b.weights.slice(i*4,i*4+4);
   assert.equal(y,sampleTerrainHeight(plan.collider,x,z));assert.deepEqual(normal,registeredTerrainNormal(plan.collider,x,z));
   assert.ok(Math.abs(Math.hypot(...normal)-1)<1e-12);assert.ok(normal[1]>0);
   assert.ok(Math.abs(weights.reduce((a,b)=>a+b,0)-1)<1e-12);
   const canonical={y,normal,weights:Object.fromEntries(b.materials.map((m,j)=>[m.id,weights[j]]).filter(([,w])=>w>0))};
   if(vertices.has(x+','+z))assert.deepEqual(canonical,vertices.get(x+','+z));else vertices.set(x+','+z,canonical);
   assert.equal(b.uvs[i*2],x/b.materials[0].profile.repeatMeters);
  }
 }
 assert.equal(vertices.size,25);
 assert.equal(batches.reduce((n,b)=>n+b.indices.length/3,0),stats.triangles);
});
test('road bend cross-section is shared, bounded and preserves width at a right angle',()=>{
 const line=[{x:0,z:0},{x:10,z:0},{x:10,z:10}];
 const joins=registeredRoadCrossSections(line,2);assert.ok(Math.abs(joins[1].x+1)<1e-12&&Math.abs(joins[1].z-1)<1e-12);assert.equal(joins[0].z,1);assert.equal(joins[2].x,-1);
 const sharp=registeredRoadCrossSections([{x:0,z:0},{x:10,z:0},{x:.1,z:.2}],2);
 assert.ok(Math.hypot(sharp[1].x,sharp[1].z)<=2+1e-10);
 assert.throws(()=>registeredRoadCrossSections([line[0],line[0]],2),/zero-length/);
});
test('blend shader uses registered base color, tangent normal and roughness maps and per-material repeat',()=>{
 const THREE={ShaderChunk:{map_fragment:'vec4 x=texture2D( map, vMapUv );',normal_fragment_maps:'vec3 x=texture2D( normalMap, vNormalMapUv ).xyz;',roughnessmap_fragment:'vec4 x=texture2D( roughnessMap, vRoughnessMapUv );'}};
 const materials=[A,B,C,D].map((m,i)=>({map:'color'+i,normalMap:'normal'+i,roughnessMap:'rough'+i,clone(){return {}}}));
 const mat=createRegisteredTerrainBlendMaterial(THREE,materials,[A,B,C,D]);
 const shader={vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>',uniforms:{}};
 mat.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/vRegisteredSeamXZ = position.xz/);
 assert.match(shader.fragmentShader,/registeredSeamSampleNormal\(\)\.xyz/);
 assert.match(shader.fragmentShader,/registeredSeamSampleRough\(\)/);
 assert.equal(shader.uniforms.registeredSeamRepeat1.value,3);
 assert.equal(shader.uniforms.registeredSeamMap3.value,'color3');
 assert.equal(shader.uniforms.registeredSeamNormal2.value,'normal2');
 assert.equal(shader.uniforms.registeredSeamRough0.value,'rough0');
});
