import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {partitionRegisteredRailLods,validateRegisteredRailLodBounds,validateRegisteredRailLodPolicy} from '../src/core/registered-dev2-scene-plan.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url));
const json=path=>JSON.parse(read(path));
const policy=json('design/dev2-registered-test-profile.json').renderPolicy.guardrailLod;
const manifest=json('data/migration/dev2-erindor/runtime-asset-manifest.json');
const levels=['near','mid','far'],root='FIELD_GUARDRAIL_HEWN_MODULAR_V2';
test('actual registered pinned guardrail GLB triangles, bytes, and common physical bounds',()=>{
 const dimensions={},triangles={};
 assert.equal(manifest.sourceCommit,policy.sourceCommit);
 for(const level of levels){
  const f=manifest.files.find(r=>r.sourcePath.endsWith('/'+root+'/'+level+'.glb'));assert.ok(f);
  const b=read(f.localPath);assert.equal(b.length,f.bytes);
  assert.equal(createHash('sha256').update(b).digest('hex'),f.sha256);
  assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),f.blobSha);
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);assert.equal(b.readUInt32LE(8),b.length);
  assert.equal(b.readUInt32LE(16),0x4e4f534a);
  const gltf=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  // All three source models have exactly three identity-transform static meshes/
  // materials, so accessor extrema are their actual model-space bounds.
  assert.equal(gltf.nodes.length,3);assert.equal(gltf.meshes.length,3);assert.equal(gltf.materials.length,3);
  assert.ok(gltf.nodes.every(n=>n.mesh!==undefined&&!n.translation&&!n.rotation&&!n.scale&&!n.matrix));
  let trianglesCount=0,min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const mesh of gltf.meshes)for(const p of mesh.primitives){
   assert.equal(p.mode??4,4);
   trianglesCount+=gltf.accessors[p.indices].count/3;
   const a=gltf.accessors[p.attributes.POSITION];min=min.map((n,i)=>Math.min(n,a.min[i]));max=max.map((n,i)=>Math.max(n,a.max[i]));
  }
  const [spanX,spanY,spanZ]=max.map((n,i)=>n-min[i]);dimensions[level]={spanX,spanY,spanZ};triangles[level]=trianglesCount;
 }
 assert.deepEqual(triangles,{near:784,mid:608,far:352});
 assert.equal(validateRegisteredRailLodBounds(dimensions,policy),dimensions.far);
 const altered=structuredClone(dimensions);altered.near.spanY+=.04;assert.throws(()=>validateRegisteredRailLodBounds(altered,policy),/外形差不正/);
 console.log('REGISTERED_RAIL_LOD_GLBS',JSON.stringify({modelId:root,triangles,dimensions,sourceCommit:manifest.sourceCommit}));
});
test('exact registered 25m/75m boundaries partition each placement once and preserve source rows',()=>{
 const a=policy.nearDistanceMeters,b=policy.midDistanceMeters;
 const rows=[0,a-.001,a,b-.001,b,2*b].map((x,i)=>({x,z:0,placementId:'road',childIndex:String(i)}));
 const p=partitionRegisteredRailLods(rows,{x:0,z:0},policy);
 assert.deepEqual(Object.fromEntries(Object.entries(p).map(([k,v])=>[k,v.map(r=>r.childIndex)])),{near:['0','1'],mid:['2','3'],far:['4','5']});
 assert.equal(new Set(Object.values(p).flat()).size,rows.length);
 const shifted=partitionRegisteredRailLods(rows,{x:b,z:0},policy);
 assert.equal(shifted.near.includes(rows[4]),true);assert.equal(shifted.far.includes(rows[0]),true);
 assert.deepEqual([...Object.values(shifted).flat()].sort((a,b)=>a.childIndex.localeCompare(b.childIndex)),rows);
 assert.throws(()=>partitionRegisteredRailLods(rows,{x:NaN,z:0},policy),/カメラ/);
 assert.throws(()=>validateRegisteredRailLodPolicy({...policy,midDistanceMeters:a}),/LOD距離/);
});
