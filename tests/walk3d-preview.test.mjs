import test from "node:test";
import assert from "node:assert/strict";
import {makeTerrainMesh} from "../src/viewer/walk3d-preview.mjs";
import {buildTerrainLayer1,sampleTerrainHeight} from "../src/core/terrain-layer1.mjs";
class Geometry{setAttribute(k,v){this[k]=v}setIndex(v){this.index=v}computeVertexNormals(){this.normals=true}dispose(){this.disposed=true}}
class Attribute{constructor(array,size){this.array=array;this.size=size}}
class Material{constructor(p){this.p=p}dispose(){this.disposed=true}}
class Mesh{constructor(g,m){this.geometry=g;this.material=m}}
test("renderer uses exact L1 collision triangles and registered material, then disposes",()=>{
 const l=buildTerrainLayer1({baseMaster:{id:"B"},revision:1,heightfield:{width:2,depth:2,heights:[0,1,2,5],cellSizeMeters:2}});
 const {mesh,dispose}=makeTerrainMesh({BufferGeometry:Geometry,BufferAttribute:Attribute,MeshStandardMaterial:Material,Mesh},l,{debugMaterial:{color:123}});
 assert.deepEqual([...mesh.geometry.position.array],l.vertices.flat());assert.deepEqual(mesh.geometry.index,l.triangles.flat());assert.equal(mesh.geometry.normals,true);
 assert.equal(sampleTerrainHeight(l.collider,1,1),1.5);assert.equal(mesh.material.p.color,123);
 dispose();assert.ok(mesh.geometry.disposed&&mesh.material.disposed);
});
