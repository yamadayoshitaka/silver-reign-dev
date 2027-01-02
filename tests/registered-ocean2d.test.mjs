import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveRegisteredOcean2D,paintRegisteredOcean2D} from '../src/core/registered-ocean2d.mjs';
const master={id:'SURFACE-OCEAN-2D-V1',savedMapRequired:true,layer:'L2',render2D:{fill:'#237b9b',shallowFill:'#55b7c5',deepFill:'#10486d'}};
test('saved 2D ocean cells map to shallow/deep palette without 3D writes',()=>{
 const cells=deriveRegisteredOcean2D({revision:2,cells:[{x:1,z:2,surfaceMasterId:master.id,waterDepthMeters:1},{x:2,z:2,surfaceMasterId:master.id,waterDepthMeters:20},{x:3,z:2,surfaceMasterId:'OTHER'}]},master);
 assert.deepEqual(cells.map(x=>x.color),['#55b7c5','#10486d']);
 const calls=[],ctx={set fillStyle(v){this.color=v},fillRect(...r){calls.push([this.color,...r])}};
 paintRegisteredOcean2D(ctx,cells,{tilePixels:16});assert.equal(calls.length,2);assert.deepEqual(calls[0],['#55b7c5',16,32,16,16]);
});
test('unsaved ocean data is rejected',()=>assert.throws(()=>deriveRegisteredOcean2D({cells:[]},master),/revision/));

test('coastline feathering only paints exposed saved-ocean edges',()=>{const gradients=[],fills=[],ctx={set fillStyle(v){this.color=v},fillRect(...args){fills.push(args)},createLinearGradient(...args){const g={addColorStop(){}};gradients.push(args);return g}};paintRegisteredOcean2D(ctx,[{x:0,z:0,color:'#237b9b'},{x:1,z:0,color:'#237b9b'}],{tilePixels:20});assert.equal(gradients.length,6);assert.equal(fills.length,8)});
