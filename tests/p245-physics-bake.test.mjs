import test from 'node:test';
import assert from 'node:assert/strict';
import {bakePhysicsGLB} from '../scripts/bake-p245-physics-clips.mjs';
import {PHYSICS_MOTIONS} from '../src/core/dev2-physics/animation-master-physics.mjs';
const names=[...new Set(Object.values(PHYSICS_MOTIONS).flatMap(d=>Object.keys(d.bones)))];
function fixture(missing=false){
 const nodes=names.filter(x=>!missing||x!=='spine03').map(name=>({name,rotation:[0,0,0,1]})),json={asset:{version:'2.0'},nodes,skins:[{joints:nodes.map((_,i)=>i)}],buffers:[{byteLength:4}],bufferViews:[],accessors:[],animations:[]};
 const text=Buffer.from(JSON.stringify(json)),n=(text.length+3)&~3,buf=Buffer.alloc(12+8+n+8+4,32);
 buf.writeUInt32LE(0x46546c67,0);buf.writeUInt32LE(2,4);buf.writeUInt32LE(buf.length,8);buf.writeUInt32LE(n,12);buf.writeUInt32LE(0x4e4f534a,16);text.copy(buf,20);buf.writeUInt32LE(4,20+n);buf.writeUInt32LE(0x004e4942,24+n);buf.writeUInt32LE(0x12345678,28+n);
 return buf;
}
test('offline physics bake appends six explicit candidate GLB clips preserving all original buffer bytes',()=>{
 const r=bakePhysicsGLB(fixture());assert.equal(r.added,6);assert.equal(r.clips,6);assert.ok(r.rows.every(x=>x.source==='offline-candidate'&&x.channels>0));
 const n=r.output.readUInt32LE(12),doc=JSON.parse(r.output.subarray(20,20+n).toString());
 assert.equal(r.output.readUInt32LE(28+n),0x12345678);assert.equal(doc.animations.length,6);assert.ok(doc.animations.every(a=>a.extras.formalPlacementAllowed===false));
 const second=bakePhysicsGLB(r.output);assert.equal(second.added,0);assert.deepEqual(second.output,r.output);
});
test('offline physics bake rejects an unmatched exact skeleton without substitution',()=>assert.throws(()=>bakePhysicsGLB(fixture(true)),/missing exact registered joint spine03/));
