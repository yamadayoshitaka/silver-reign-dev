import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const p=JSON.parse(read('design/dev2-world-runtime-profile.json'));
const id='ERD_FIELD_ROCK_INSTANCED_V1',a=p.registeredGeometryAssets[id];
test('exact registered rock GLB hash, vertex bounds and conservative collision envelope',()=>{
 const bytes=read(a.path);assert.equal(createHash('sha256').update(bytes).digest('hex'),a.sha256);
 assert.equal(bytes.length,a.bytes);assert.equal(bytes.toString('ascii',0,4),'glTF');
 const len=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,20+len)),n=doc.accessors[0].count;
 assert.equal(n/3,a.triangles);
 const bounds={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
 for(let i=0;i<n;i++)for(let k=0;k<3;k++){const value=bytes.readFloatLE(28+len+(i*3+k)*4);bounds.min[k]=Math.min(bounds.min[k],value);bounds.max[k]=Math.max(bounds.max[k],value)}
 assert.deepEqual(bounds,a.bounds);
 const c=p.collision.collisionComponentOverrides[id][0],h=a.sourceHeightM;
 for(const k of [0,2])assert.ok(Math.abs(c.halfExtentsHeightFactors[k]*h-bounds.max[k])<1e-6);
 assert.ok(Math.abs((c.centerHeightFactor+c.halfExtentsHeightFactors[1])*h-bounds.max[1])<1e-6);
 assert.ok(a.meshVolumeM3>0&&a.obbVolumeM3>a.meshVolumeM3);
});
