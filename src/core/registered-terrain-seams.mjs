// Derived only from the saved scene plan. Shared heightfield/triangle diagonal
// remains the physics authority; material transition changes no placement.
import {sampleTerrainHeight} from './terrain-layer1.mjs';
const finite=Number.isFinite;
const check=(ok,message)=>{if(!ok)throw Error('Registered terrain seam: '+message)};
const axis=(value,span)=>{const n=Math.round(value/span);return Math.abs(value-n*span)<1e-7?[n-1,n]:[Math.floor(value/span)]};
// Each boundary vertex receives both adjacent registered materials; at a corner,
// up to four. Duplicate material IDs are combined. No outside-world sampling.
export function registeredTerrainSurfaceWeights(plan,x,z){
 const {geometry:g,surfaces}=plan,span=g.sectorSizeMeters;
 const ids=new Map();
 for(const sx of axis(x-(g.originX??0),span))for(const sz of axis(z-(g.originZ??0),span)){
  const m=surfaces.get(sx+','+sz);
  if(m)ids.set(m.id,{material:m,count:(ids.get(m.id)?.count??0)+1});
 }
 const total=[...ids.values()].reduce((n,r)=>n+r.count,0);
 return [...ids.values()].sort((a,b)=>a.material.id.localeCompare(b.material.id)).map(r=>({material:r.material,weight:r.count/total}));
}
// All duplicated vertices at material/sector boundaries use the same global
// central-difference normal. One-sided derivative at the world edge.
export function registeredTerrainNormal(collider,x,z){
 const y=sampleTerrainHeight(collider,x,z),step=collider.cellSizeMeters;
 check(finite(y)&&finite(step)&&step>0,'normal outside shared heightfield');
 const x0=Math.max(collider.originX,x-step),x1=Math.min(collider.originX+(collider.width-1)*step,x+step);
 const z0=Math.max(collider.originZ,z-step),z1=Math.min(collider.originZ+(collider.depth-1)*step,z+step);
 const dx=(sampleTerrainHeight(collider,x1,z)-sampleTerrainHeight(collider,x0,z))/(x1-x0);
 const dz=(sampleTerrainHeight(collider,x,z1)-sampleTerrainHeight(collider,x,z0))/(z1-z0);
 const length=Math.hypot(dx,1,dz);
 return [-dx/length,1/length,-dz/length];
}
export function buildRegisteredTerrainBatches(plan){
 const {geometry:g,collider,policy}=plan,span=g.sectorSizeMeters,sub=g.runtimeSubdivisionsPerSector;
 const seam=policy.terrainSeams;
 check(seam?.status==='test-only'&&seam.id&&seam.transition==='shared-grid-vertex'&&seam.maxMaterialsPerTriangle===4,'missing registered seam policy');
 check(Number.isInteger(sub)&&sub>=2&&finite(span)&&span>0&&Math.abs(collider.cellSizeMeters-span/sub)<1e-7,'render/physics grid mismatch');
 const batches=new Map(),vertices=new Map(),width=g.columns*sub+1;
 let mixedTriangles=0,triangles=0;
 const vertex=(ix,iz)=>{
  const id=iz*width+ix;
  if(!vertices.has(id)){
   const x=(g.originX??0)+ix*span/sub,z=(g.originZ??0)+iz*span/sub,y=sampleTerrainHeight(collider,x,z);
   check(finite(y),'saved L1 height missing');
   vertices.set(id,{id,position:[x,y,z],normal:registeredTerrainNormal(collider,x,z),weights:registeredTerrainSurfaceWeights(plan,x,z)});
  }
  return vertices.get(id);
 };
 function triangle(vs,cell){
  const own=plan.surfaces.get(cell.key);
  // A base without L2 remains the registered debug material. Do not fill it
  // from neighboring textures or invent a placement.
  const materials=own?[...new Map(vs.flatMap(v=>v.weights.map(w=>[w.material.id,w.material]))).values()].sort((a,b)=>a.id.localeCompare(b.id)):[];
  check(materials.length<=seam.maxMaterialsPerTriangle&&(!own||materials.some(m=>m.id===own.id)),'unsupported material neighborhood');
  const key=JSON.stringify(materials.length?materials.map(m=>m.id):['debug',cell.baseId]);
  let batch=batches.get(key);
  if(!batch){batch={materials,positions:[],normals:[],uvs:[],weights:[],indices:[],vertexIndices:new Map(),debugColor:cell.debugMaterial?.color};batches.set(key,batch)}
  for(const v of vs){
   if(!batch.vertexIndices.has(v.id)){
    const i=batch.positions.length/3;
    batch.vertexIndices.set(v.id,i);batch.positions.push(...v.position);batch.normals.push(...v.normal);
    const repeat=materials[0]?.profile?.repeatMeters??16;
    check(finite(repeat)&&repeat>0,'invalid registered material repeat');
    batch.uvs.push(v.position[0]/repeat,v.position[2]/repeat);
    const weights=materials.map(m=>v.weights.find(w=>w.material.id===m.id)?.weight??0);
    batch.weights.push(...Array.from({length:4},(_,i)=>weights[i]??0));
   }
   batch.indices.push(batch.vertexIndices.get(v.id));
  }
  triangles++;if(materials.length>1)mixedTriangles++;
 }
 for(const cell of plan.cells){
  for(let j=0;j<sub;j++)for(let i=0;i<sub;i++){
   const ix=cell.sx*sub+i,iz=cell.sz*sub+j;
   const a=vertex(ix,iz),b=vertex(ix+1,iz),c=vertex(ix,iz+1),d=vertex(ix+1,iz+1);
   triangle([a,c,b],cell);triangle([b,c,d],cell);
  }
 }
 return {batches:[...batches.values()].map(({vertexIndices,...batch})=>batch),stats:{policyId:seam.id,triangles,mixedTriangles,sharedVertices:vertices.size,batches:batches.size,transitionMeters:collider.cellSizeMeters}};
}
// A shared cross-section at every road vertex prevents open wedges at bends.
// Limit miter length on sharp bends; preserve endpoints and centreline.
export function registeredRoadCrossSections(centerline,maxMiterFactor){
 check(Array.isArray(centerline)&&centerline.length>=2&&finite(maxMiterFactor)&&maxMiterFactor>=1&&maxMiterFactor<=4,'invalid road join policy');
 const normals=centerline.slice(1).map((b,i)=>{const a=centerline[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);check(finite(len)&&len>0,'zero-length road');return {x:-dz/len,z:dx/len}});
 return centerline.map((_,i)=>{
  if(i===0)return normals[0];if(i===centerline.length-1)return normals.at(-1);
  const a=normals[i-1],b=normals[i],len=Math.hypot(a.x+b.x,a.z+b.z);
  if(len<1e-6)return b;
  const x=(a.x+b.x)/len,z=(a.z+b.z)/len,scale=Math.min(maxMiterFactor,1/Math.max(1e-6,x*b.x+z*b.z));
  return {x:x*scale,z:z*scale};
 });
}
