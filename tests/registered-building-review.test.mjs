import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {createRegisteredBuildingReview} from '../src/core/registered-building-review.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const master=JSON.parse(read('design/registered-building-review.json')),policy=JSON.parse(read('design/dev2-world-runtime-profile.json')).collision;
test('actual building GLB component identities and measured bounds match common registered collider',()=>{
 const b=read(master.assetPath);assert.equal(b.length,master.bytes);assert.equal(createHash('sha256').update(b).digest('hex'),master.sha256);
 const len=b.readUInt32LE(12),g=JSON.parse(b.toString('utf8',20,20+len));assert.equal(g.nodes.length,7);
 for(const n of g.nodes){const c=master.components.find(x=>x.id===n.name),a=g.accessors[g.meshes[n.mesh].primitives[0].attributes.POSITION];assert.deepEqual(n.translation,c.center);assert.deepEqual(a.max,c.halfExtents);assert.deepEqual(a.min,c.halfExtents.map(x=>-x))}
 const i=createRegisteredBuildingReview({master,policy}),actor={radius:.32,height:1.75};
 assert.equal(i.list().length,7);assert.equal(i.sweep({x:0,z:4,footY:0},{x:0,z:0},actor).blocked,false);
 assert.equal(i.sweep({x:1.3,z:4,footY:0},{x:1.3,z:0},actor).blocked,true);
 assert.equal(i.sweep({x:0,z:0,footY:0},{x:0,z:-4},actor).blocked,true);
 const moved=createRegisteredBuildingReview({master,policy,placement:{...master.reviewPlacement,position:[10,0,20],yaw:Math.PI/2,scale:2}});
 assert.equal(moved.sweep({x:18,z:20,footY:0},{x:10,z:20},actor).blocked,false);
 assert.equal(moved.sweep({x:18,z:17.4,footY:0},{x:10,z:17.4},actor).blocked,true);
});
