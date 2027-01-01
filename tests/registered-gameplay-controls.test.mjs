import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveViewControls,cameraRelativeInput} from '../src/ui/registered-gameplay-controls.mjs';
const master=JSON.parse(readFileSync(new URL('../design/registered-gameplay-view-masters.json',import.meta.url)));
test('additional view controls are master bound and scopes independent',()=>{
 const a=resolveViewControls(master,'test'),b=resolveViewControls(master,'production');
 assert.notEqual(a.profile.storageKey,b.profile.storageKey);assert.equal(a.controls.length,3);
 const corrupt=structuredClone(master);corrupt.events[0].sourceUiMasterId='UI-INVALID';assert.throws(()=>resolveViewControls(corrupt));
});
test('camera-relative input preserves strength and all axes',()=>{
 const forward=cameraRelativeInput({x:0,y:-.5},Math.PI);assert.ok(Math.abs(forward.x)<1e-8);assert.equal(forward.z,-.5);
 const right=cameraRelativeInput({x:1,y:0},Math.PI);assert.equal(right.x,1);
 const orbit=cameraRelativeInput({x:0,y:-1},Math.PI/2);assert.equal(orbit.x,1);
});
