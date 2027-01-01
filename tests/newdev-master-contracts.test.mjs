import test from 'node:test';
import assert from 'node:assert/strict';
import {auditRepository,auditRegisteredContracts} from '../scripts/audit-newdev-master-contracts.mjs';
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const files=['design/registered-actor-audio.json','design/registered-actor-runtime.json','design/p245-dev-viewer-character.json','design/dev2-world-runtime-profile.json'];
const fixture=()=>{const [audio,actor,character,world]=files.map(read);return {audio,actor,character,world};};
test('ten independent source/master contract checks pass',()=>{
 const result=auditRepository();assert.equal(result.total,10);assert.deepEqual(result.checks.filter(c=>!c.pass),[]);
});
test('reject missing motion and unknown audio asset',()=>{
 const data=fixture();data.actor.actions[0].requestedMotionId='MISSING';data.audio.bindings[0].audioId='MISSING';
 const result=auditRegisteredContracts(data);assert.equal(result.ok,false);
 assert.equal(result.checks.find(x=>x.id==='01-motion-reference').pass,false);
 assert.equal(result.checks.find(x=>x.id==='07-audio-assets').pass,false);
});
test('reject mismatched source provenance and license',()=>{
 const data=fixture();data.world.source.commitSha='UNKNOWN';data.audio.effects[0].sourceRegistry.licenseVerified=false;
 const result=auditRegisteredContracts(data);assert.equal(result.ok,false);
 assert.equal(result.checks.find(x=>x.id==='09-bgm-source').pass,false);
 assert.equal(result.checks.find(x=>x.id==='10-environment-source').pass,false);
 assert.equal(result.checks.find(x=>x.id==='08-audio-license').pass,false);
});
