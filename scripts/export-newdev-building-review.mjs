// Original development-only building, exact per-component mesh and box geometry.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const path='design/registered-building-review.json',m=JSON.parse(readFileSync(path,'utf8'));
if(m.formalPlacementAllowed!==false||m.scope!=='isolated-building-review')throw Error('Wrong scope');
const d={asset:{version:'2.0',generator:'New DEV original component building'},scene:0,scenes:[{nodes:[]}],nodes:[],meshes:[],materials:[{name:m.materialId,pbrMetallicRoughness:{baseColorFactor:[.32,.33,.36,1],metallicFactor:0,roughnessFactor:.9}}],buffers:[{byteLength:0}],bufferViews:[],accessors:[]};
const chunks=[];let offset=0;
for(const c of m.components){
 const [x,y,z]=c.halfExtents,v=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]];
 const faces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]];
 const pos=[],norm=[];
 for(const f of faces){const a=v[f[0]],b=v[f[1]],e=v[f[2]],u=b.map((n,i)=>n-a[i]),w=e.map((n,i)=>n-a[i]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...n);for(const q of [f[0],f[1],f[2],f[0],f[2],f[3]]){pos.push(...v[q]);norm.push(...n.map(k=>k/l))}}
 const add=(arr,bounds)=>{const b=Buffer.from(new Float32Array(arr).buffer),i=d.bufferViews.length;d.bufferViews.push({buffer:0,byteOffset:offset,byteLength:b.length,target:34962});chunks.push(b);offset+=b.length;const j=d.accessors.length;d.accessors.push({bufferView:i,componentType:5126,count:arr.length/3,type:'VEC3',...bounds});return j};
 const p=add(pos,{min:[-x,-y,-z],max:[x,y,z]}),n=add(norm,{});
 d.scenes[0].nodes.push(d.nodes.length);d.nodes.push({name:c.id,mesh:d.meshes.length,translation:c.center});d.meshes.push({name:c.id,primitives:[{attributes:{POSITION:p,NORMAL:n},material:0}]});
}
const bin=Buffer.concat(chunks);d.buffers[0].byteLength=bin.length;let j=Buffer.from(JSON.stringify(d));j=Buffer.concat([j,Buffer.alloc((4-j.length%4)%4,32)]);
const h=Buffer.alloc(20);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(28+j.length+bin.length,8);h.writeUInt32LE(j.length,12);h.writeUInt32LE(0x4e4f534a,16);
const b=Buffer.alloc(8);b.writeUInt32LE(bin.length,0);b.writeUInt32LE(0x004e4942,4);
const glb=Buffer.concat([h,j,b,bin]);writeFileSync(m.assetPath,glb);
m.sha256=createHash('sha256').update(glb).digest('hex');m.bytes=glb.length;writeFileSync(path,JSON.stringify(m,null,2)+'\n');
