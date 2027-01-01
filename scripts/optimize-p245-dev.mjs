import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import {statSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [input,output,reportPath]=process.argv.slice(2);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
await MeshoptSimplifier.ready;
const doc=await io.read(input);
const root=doc.getRoot();
const stats=()=>({triangles:root.listMeshes().flatMap(m=>m.listPrimitives()).reduce((n,p)=>n+(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3,0),clips:root.listAnimations().map(a=>a.getName()).sort(),skins:new Set(root.listNodes().map(n=>n.getSkin()).filter(Boolean)).size});
const before=stats();let hair=0;
for(const mesh of root.listMeshes()){
 if(!mesh.getName().startsWith('Wig_'))continue;
 for(const p of mesh.listPrimitives()){
  if(p.listTargets().length||!p.getIndices()||!p.getAttribute('POSITION'))continue;
  const index=p.getIndices(),pos=p.getAttribute('POSITION');
  if(index.getCount()<1200)continue;
  const [reduced]=MeshoptSimplifier.simplify(new Uint32Array(index.getArray()),new Float32Array(pos.getArray()),3,Math.floor(index.getCount()*.15/3)*3,.01);
  if(!reduced.length||reduced.length>=index.getCount())continue;
  const mapping=new Map(),oldIds=[],newIndex=new Uint32Array(reduced.length);
  for(let i=0;i<reduced.length;i++){const v=reduced[i];if(!mapping.has(v)){mapping.set(v,oldIds.length);oldIds.push(v)}newIndex[i]=mapping.get(v)}
  p.setIndices(index.clone().setArray(oldIds.length<65536?new Uint16Array(newIndex):newIndex));
  for(const semantic of p.listSemantics()){
   const accessor=p.getAttribute(semantic),source=accessor.getArray(),stride=accessor.getElementSize(),dest=new source.constructor(oldIds.length*stride);
   for(let i=0;i<oldIds.length;i++)dest.set(source.subarray(oldIds[i]*stride,(oldIds[i]+1)*stride),i*stride);
   p.setAttribute(semantic,accessor.clone().setArray(dest));
  }
  hair++;
 }
}
await doc.transform(prune({keepAttributes:true,keepLeaves:true}));
const after=stats();
assert.deepEqual(after.clips,before.clips);assert.equal(after.skins,before.skins);assert.ok(hair>=5);
assert.ok(after.triangles<=430000,JSON.stringify({before:before.triangles,after:after.triangles}));
await io.write(output,doc);
const result={inputBytes:statSync(input).size,outputBytes:statSync(output).size,beforeTriangles:before.triangles,afterTriangles:after.triangles,hairPrimitivesSimplified:hair,clips:after.clips.length,skins:after.skins,maxTriangles:430000};
assert.ok(result.outputBytes<result.inputBytes);
writeFileSync(reportPath,JSON.stringify(result,null,2));console.log('P245_DEV_OPTIMIZATION',JSON.stringify(result));
