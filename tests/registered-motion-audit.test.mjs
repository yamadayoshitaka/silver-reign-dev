import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditRegisteredMotions} from '../src/core/registered-motion-audit.mjs';
const character=JSON.parse(readFileSync(new URL('../design/p245-dev-viewer-character.json',import.meta.url)));
const actor=JSON.parse(readFileSync(new URL('../design/registered-actor-runtime.json',import.meta.url)));
test('every actor action has explicit motion reference or event-only provenance',()=>{
 const report=auditRegisteredMotions(character,actor);
 assert.equal(report.rows.length,actor.actions.length);
 assert.equal(report.verifiedGlbClipCount,0);
 assert.equal(report.formalPlacementAllowed,false);
 assert.ok(report.rows.every(x=>x.status==='event-only'||x.motionId));
 assert.ok(report.rows.some(x=>x.status==='event-only'));
});
test('missing and mismatched master clips are explicitly reported, not fabricated',()=>{
 const base={...actor,actions:[{role:'test',actionId:'ACT',requestedMotionId:'MISSING',clipName:'missing',transitionOnly:false}]};
 assert.equal(auditRegisteredMotions(character,base).issues[0].reason,'missing-master');
 const motion=character.motionMasters[0];
 base.actions[0].requestedMotionId=motion.id;base.actions[0].clipName='wrong';
 assert.equal(auditRegisteredMotions(character,base).issues[0].reason,'clip-mismatch');
});

test('duplicate action identifiers are rejected without claiming GLB verification',()=>{
 const a=actor.actions[0];const report=auditRegisteredMotions(character,{...actor,actions:[a,{...a}]});
 assert.ok(report.issues.some(x=>x.reason==='invalid-or-duplicate-action'));
 assert.equal(report.verifiedGlbClipCount,0);
 assert.equal(report.formalPlacementAllowed,false);
});

test('malformed null motion and action records are reported instead of crashing',()=>{
 const report=auditRegisteredMotions({...character,motionMasters:[null,...character.motionMasters]},{...actor,actions:[null,...actor.actions]});
 assert.ok(report.issues.some(x=>x.reason==='invalid-or-duplicate-master'));
 assert.ok(report.issues.some(x=>x.reason==='invalid-or-duplicate-action'));
});
