import test from 'node:test';
import assert from 'node:assert/strict';
import {prefetchRegisteredSceneRegion} from '../src/core/registered-dev2-scene-plan.mjs';
const plan={revisionId:'REV-SAVED-1',geometry:{sectorSizeMeters:10},cells:[{sx:0,sz:0,instanceId:'L1-A'},{sx:1,sz:0,instanceId:'L1-B'}],collider:{type:'heightfield',width:3,depth:2,heights:[1,1,1,1,1,1],cellSizeMeters:10,originX:0,originZ:0}};
test('prefetch includes real saved collider cells before movement',()=>{
 const r=prefetchRegisteredSceneRegion(plan,{x:9,z:5,radiusMeters:2});
 assert.equal(r.revisionId,'REV-SAVED-1');
 assert.deepEqual(r.cells.map(c=>c.instanceId),['L1-A','L1-B']);
 assert.equal(r.collider,plan.collider);
 assert.equal(r.source,'registered-saved-scene-plan');
});
test('prefetch refuses absent or outside registered collider',()=>{
 assert.throws(()=>prefetchRegisteredSceneRegion(plan,{x:50,z:5,radiusMeters:1}),/No saved collider/);
 assert.throws(()=>prefetchRegisteredSceneRegion({...plan,revisionId:null},{x:9,z:5,radiusMeters:2}),/Invalid registered/);
 assert.throws(()=>prefetchRegisteredSceneRegion(plan,{x:9,z:5,radiusMeters:0}),/Invalid registered/);
});

test('prefetch rejects stale, unregistered and out-of-bounds movement regions',()=>{
 const stale={...plan,revisionId:''};
 assert.throws(()=>prefetchRegisteredSceneRegion(stale,{x:5,z:5,radiusMeters:2}),/Invalid registered/);
 assert.throws(()=>prefetchRegisteredSceneRegion(plan,{x:-5,z:-5,radiusMeters:1}),/No saved collider/);
 assert.throws(()=>prefetchRegisteredSceneRegion(plan,{x:5,z:5,radiusMeters:-1}),/Invalid registered/);
});
