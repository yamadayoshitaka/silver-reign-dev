// Saved-map collider cache. 2D and registered masters remain the sole authority.
// Derived base rows can be reused across revisions only if *all* collision inputs
// (transforms, recipes, rail geometry, registration and policy) match exactly.
import {buildRegisteredBaseColliders,createRegisteredColliderIndex,generateRegisteredRailInstances} from './registered-base-colliders.mjs';
import {generateDetailInstances,validateRegisteredRailLodBounds,prefetchRegisteredSceneRegion,validateRegisteredDetailOwnership} from './registered-dev2-scene-plan.mjs';
const need=(v,m)=>{if(!v)throw Error('Registered collider derivation: '+m)};
const version=1;
const utf8=new TextEncoder();
const digest=async value=>Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',utf8.encode(JSON.stringify(value)))),x=>x.toString(16).padStart(2,'0')).join('');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// One record per base of a scope (not per revision or region): bounded storage.
// Old rows can never authorize movement: only a new index for the active revision can.
export function createRegisteredColliderStorage(idb=globalThis.indexedDB){
 if(!idb)return null;
 let opening;
 const db=()=>opening??=new Promise((resolve,reject)=>{
  const req=idb.open('silver-reign:registered-test-colliders-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('base',{keyPath:'key'});
  req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result)};
  req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Collider cache blocked'));
 });
 async function run(mode,fn){
  const database=await db();
  return new Promise((resolve,reject)=>{
   const tx=database.transaction('base',mode),out=fn(tx.objectStore('base'));
   tx.oncomplete=()=>resolve(out);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??Error('Collider transaction aborted'));
  });
 }
 return {
  async getMany(keys){return run('readonly',store=>{const records=new Map();for(const key of keys){const req=store.get(key);req.onsuccess=()=>{if(req.result)records.set(key,req.result)}}return records})},
  async putMany(records){if(records.length)await run('readwrite',store=>{for(const record of records)store.put(record)})},
  async close(){if(opening)try{(await opening).close()}catch{}}
 };
}
function groupInputs({plan,detail,rails,railBoundsByPath}){
 const groups=new Map(),cells=new Map(plan.cells.map(c=>[c.instanceId,c]));
 const get=id=>{const cell=cells.get(id);need(cell,'unknown base '+id);if(!groups.has(id))groups.set(id,{cell,detail:new Map(),rails:new Map(),bounds:new Map()});return groups.get(id)};
 for(const [id,{recipe,instances}] of detail.entries)for(const row of instances){
  const g=get(row.baseInstanceId);if(!g.detail.has(id))g.detail.set(id,{recipe,instances:[]});g.detail.get(id).instances.push(row);
 }
 for(const [path,rows] of rails)for(const row of rows){
  const g=get(row.baseInstanceId);if(!g.rails.has(path))g.rails.set(path,[]);g.rails.get(path).push(row);g.bounds.set(path,railBoundsByPath.get(path));
 }
 return groups;
}
export async function deriveRegisteredRegionColliders({plan,detail,rails,policy,materialIds,railBoundsByPath,storage=null}){
 need(plan?.scopeId&&plan.revisionId,'saved scope/revision required');
 const index=createRegisteredColliderIndex({revisionId:plan.revisionId,cells:plan.cells,policy,terrain:plan.collider});
 const groups=groupInputs({plan,detail,rails,railBoundsByPath}),policyKey=await digest([version,policy,[...materialIds].sort()]);
 const entries=await Promise.all([...groups].map(async([id,g])=>{
  const key=JSON.stringify([version,plan.scopeId,id]);
  const input=await digest([policyKey,g.cell,[...g.detail],[...g.rails],[...g.bounds]]);
  return {key,input,g};
 }));
 let records=new Map(),cacheStatus=storage?'persistent':'disabled';
 if(storage)try{records=await storage.getMany(entries.map(e=>e.key))}catch{cacheStatus='unavailable'}
 const updates=[];let reused=0,derived=0,rejected=0;
 for(const {key,input,g} of entries){
  const prior=records.get(key);let rows=null;
  if(prior?.input===input){
   try{
    need(Array.isArray(prior.rows)&&prior.payload===await digest(prior.rows),'cache integrity');
    const staging=createRegisteredColliderIndex({revisionId:plan.revisionId,cells:[g.cell],policy,terrain:plan.collider});
    for(const r of prior.rows){need(materialIds.has(r.materialId),'unregistered cached material');staging.register(r)}
    rows=staging.list();reused++;
   }catch{rejected++}
  }
  if(!rows){
   const sub=buildRegisteredBaseColliders({plan:{...plan,cells:[g.cell]},detail:{entries:g.detail},rails:g.rails,policy,materialIds,railBoundsByPath:g.bounds});
   rows=sub.list();derived++;
   if(storage&&cacheStatus==='persistent')updates.push({key,input,revisionId:plan.revisionId,rows,payload:await digest(rows)});
  }
  // A fresh revision index contains ONLY rows belonging to its current rendered subset.
  // Deleted objects/bases in a previous cache can never enter this index.
  for(const row of rows)index.register(row);
 }
 if(storage&&updates.length)try{await storage.putMany(updates)}catch{cacheStatus='unavailable'}
 return {index,stats:{revisionId:plan.revisionId,scopeId:plan.scopeId,bases:groups.size,reused,derived,rejected,cacheStatus,components:index.list().length}};
}
// GLB accessor min/max are the actual registered POSITION bounds; use float32
// values (like Three's BufferGeometry). Refuse transforms the registered format
// doesn't support here rather than guess. The live renderer additionally checks
// this against its measured loaded mesh.
export async function verifyRegisteredRailBytes(buffer,hash){
 const data=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer);need(typeof hash==='string'&&/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(hash),'invalid registered rail hash');
 let bytes=data,algorithm='SHA-256';
 if(hash.length===40){const header=utf8.encode('blob '+data.byteLength+'\0');bytes=new Uint8Array(header.byteLength+data.byteLength);bytes.set(header);bytes.set(data,header.byteLength);algorithm='SHA-1'}
 const got=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest(algorithm,bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 need(got===hash,'registered rail binary mismatch');return data;
}
export function registeredRailAccessorBounds(buffer){
 const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 need(bytes.length>=20&&view.getUint32(0,true)===0x46546c67&&view.getUint32(4,true)===2&&view.getUint32(8,true)===bytes.length&&view.getUint32(16,true)===0x4e4f534a,'invalid rail GLB');
 const len=view.getUint32(12,true);need(20+len<=bytes.length,'rail JSON extent');
 const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+len)));
 need(doc.nodes?.length&&doc.nodes.every(n=>n.mesh!==undefined&&!n.children&&!n.translation&&!n.rotation&&!n.scale&&!n.matrix),'unsupported rail hierarchy');
 const pos=doc.meshes.flatMap(m=>m.primitives.map(p=>doc.accessors[p.attributes.POSITION]));
 need(pos.length&&pos.every(a=>a?.componentType===5126&&a.type==='VEC3'&&a.min?.length===3&&a.max?.length===3&&[...a.min,...a.max].every(Number.isFinite)),'rail position bounds unavailable');
 const span=i=>Math.max(...pos.map(a=>Math.fround(a.max[i])))-Math.min(...pos.map(a=>Math.fround(a.min[i])));
 const result={spanX:span(0),spanY:span(1),spanZ:span(2)};need(Object.values(result).every(v=>v>0&&Number.isFinite(v)),'invalid rail span');return result;
}
export async function prepareRegisteredSavedRegion({plan,policy,readRailBytes,storage}){
 const detail=generateDetailInstances(plan),rails=generateRegisteredRailInstances(plan,policy),railBoundsByPath=new Map();
 validateRegisteredDetailOwnership(plan,prefetchRegisteredSceneRegion(plan,{...plan.focus,radiusMeters:plan.policy.detailRadiusMeters}),detail,rails);
 for(const [path,rows] of rails){
  if(!rows.length)continue;
  const owners=plan.roads.filter(r=>r.railPath===path),lods=owners[0]?.railLods;
  need(lods?.length===3&&owners.every(r=>same(r.railLods,lods)),'rail LOD references inconsistent');
  const levels=await Promise.all(lods.map(async l=>[l.level,registeredRailAccessorBounds(await verifyRegisteredRailBytes(await readRailBytes(l.path),l.hash))]));
  railBoundsByPath.set(path,validateRegisteredRailLodBounds(Object.fromEntries(levels),plan.policy.guardrailLod));
 }
 return deriveRegisteredRegionColliders({plan,detail,rails,policy,materialIds:new Set(plan.materialIds),railBoundsByPath,storage});
}
