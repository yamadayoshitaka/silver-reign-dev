// Offline candidate animation export. This appends GLB animations only: all original
// buffer offsets, materials, meshes, skin/node indices and original clips are preserved.
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {PHYSICS_MOTIONS,motionFactor} from '../src/core/dev2-physics/animation-master-physics.mjs';
const targets=['fall','land','swim','swim_tread','dive','drown'];
const digest=x=>createHash('sha256').update(x).digest('hex');
const fail=(ok,msg)=>{if(!ok)throw Error(msg)};
const finite=Number.isFinite;
const mul=(a,b)=>[
 a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],
 a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],
 a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],
 a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]];
const eulerXYZ=([x,y,z])=>{
 const a=x/2,b=y/2,c=z/2, sx=Math.sin(a),sy=Math.sin(b),sz=Math.sin(c),cx=Math.cos(a),cy=Math.cos(b),cz=Math.cos(c);
 return [sx*cy*cz+cx*sy*sz,cx*sy*cz-sx*cy*sz,cx*cy*sz+sx*sy*cz,cx*cy*cz-sx*sy*sz];
};
function chunk(type,bytes,pad){
 const n=(bytes.length+3)&~3,b=Buffer.alloc(n+8,pad);b.writeUInt32LE(n,0);b.writeUInt32LE(type,4);bytes.copy(b,8);return b;
}
export function bakePhysicsGLB(input,{fps=30}={}){
 fail(Buffer.isBuffer(input)&&input.length>=28&&input.readUInt32LE(0)===0x46546c67&&input.readUInt32LE(4)===2&&input.readUInt32LE(8)===input.length,'invalid GLB header');
 fail(Number.isInteger(fps)&&fps>=1&&fps<=120,'invalid animation fps');
 const jlen=input.readUInt32LE(12),binStart=20+jlen;
 fail(input.readUInt32LE(16)===0x4e4f534a&&binStart+8<=input.length&&input.readUInt32LE(binStart+4)===0x004e4942,'missing GLB chunks');
 const binLen=input.readUInt32LE(binStart);
 fail(binStart+8+binLen===input.length,'unexpected GLB extra chunks');
 const json=JSON.parse(input.subarray(20,binStart).toString('utf8'));
 fail(json.buffers?.length===1&&!json.buffers[0].uri&&json.buffers[0].byteLength<=binLen&&binLen-json.buffers[0].byteLength<=3,'requires one internal GLB buffer');
 const original=input.subarray(binStart+8,binStart+8+binLen),nodes=json.nodes??[],joints=new Set((json.skins??[]).flatMap(s=>s.joints));
 fail(joints.size>0,'registered model has no skinned joints');
 const byName=new Map();
 for(const i of joints){const n=nodes[i];fail(n,'skin joint out of range');if(!byName.has(n.name))byName.set(n.name,[]);byName.get(n.name).push(i)}
 const parts=[original],rows=[];let offset=original.length,added=0;
 json.animations??=[];json.bufferViews??=[];json.accessors??=[];
 const addAccessor=(array,type,count,time=false)=>{
  const bytes=Buffer.alloc(array.length*4);
  array.forEach((n,i)=>{fail(finite(n),'non-finite candidate key');bytes.writeFloatLE(n,i*4)});
  const view=json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length})-1;parts.push(bytes);offset+=bytes.length;
  return json.accessors.push({bufferView:view,componentType:5126,count,type,...(time?{min:[array[0]],max:[array.at(-1)]}:{})})-1;
 };
 for(const name of targets){
  const def=PHYSICS_MOTIONS[name],definitionSha256=digest(JSON.stringify({name,def,fps,motionFactor:motionFactor.toString()}));
  const existing=json.animations.filter(a=>a.name===name);fail(existing.length<=1,'duplicate clip '+name);
  if(existing.length){
   const a=existing[0];fail(a.channels?.some(c=>joints.has(c.target?.node)&&['rotation','translation','scale'].includes(c.target.path)),'existing clip has no actual skin joint '+name);
   if(a.extras?.source==='DEV2_PHYSICS_CANDIDATE_OFFLINE')fail(a.extras.definitionSha256===definitionSha256,'existing baked candidate differs; rebuild from original source');
   rows.push({name,source:a.extras?.source==='DEV2_PHYSICS_CANDIDATE_OFFLINE'?'offline-candidate':'original-embedded',channels:a.channels.length,definitionSha256});continue;
  }
  const frames=Math.ceil(def.duration*fps),times=Array.from({length:frames+1},(_,i)=>def.duration*i/frames),inputAccessor=addAccessor(times,'SCALAR',times.length,true);
  const samplers=[],channels=[];
  for(const [bone,angles] of Object.entries(def.bones)){
   const ids=byName.get(bone);fail(ids?.length,'missing exact registered joint '+bone+' for '+name);
   for(const id of ids){
    const n=nodes[id];fail(!n.matrix,'non-TRS skin joint '+bone);
    const base=n.rotation??[0,0,0,1],values=[];
    fail(base.length===4&&base.every(finite)&&Math.abs(Math.hypot(...base)-1)<.001,'invalid rest quaternion '+bone);
    for(const t of times){
     const q=mul(base,eulerXYZ(angles.map(v=>v*motionFactor(name,t)))),length=Math.hypot(...q);
     values.push(...q.map(v=>v/length));
    }
    const output=addAccessor(values,'VEC4',times.length);
    const sampler=samplers.push({input:inputAccessor,output,interpolation:'LINEAR'})-1;
    channels.push({sampler,target:{node:id,path:'rotation'}});
   }
  }
  json.animations.push({name,channels,samplers,extras:{source:'DEV2_PHYSICS_CANDIDATE_OFFLINE',definitionSha256,qualityStatus:'test-only',formalPlacementAllowed:false}});
  rows.push({name,source:'offline-candidate',channels:channels.length,frames:times.length,definitionSha256});added++;
 }
 if(!added)return {output:input,rows,added};
 json.buffers[0].byteLength=offset;
 const jc=chunk(0x4e4f534a,Buffer.from(JSON.stringify(json)),0x20),bc=chunk(0x004e4942,Buffer.concat(parts),0);
 const h=Buffer.alloc(12);h.writeUInt32LE(0x46546c67,0);h.writeUInt32LE(2,4);h.writeUInt32LE(12+jc.length+bc.length,8);
 const output=Buffer.concat([h,jc,bc]);
 return {output,rows,added,clips:json.animations.length,originalPayloadBytes:original.length};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [inputPath,reportPath]=process.argv.slice(2);fail(inputPath&&reportPath,'usage: bake-p245-physics-clips.mjs <model.glb> <report.json>');
 const input=readFileSync(inputPath),r=bakePhysicsGLB(input),report={schemaVersion:1,qualityStatus:'test-only',formalPlacementAllowed:false,inputSha256:digest(input),outputSha256:digest(r.output),bytes:r.output.length,added:r.added,rows:r.rows};
 if(r.added){writeFileSync(inputPath+'.physics-tmp',r.output);renameSync(inputPath+'.physics-tmp',inputPath)}
 writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 console.log('P245_PHYSICS_BAKE',JSON.stringify(report));
}
