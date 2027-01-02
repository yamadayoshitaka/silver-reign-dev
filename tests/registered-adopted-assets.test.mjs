import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRegisteredProximityAudio} from '../src/viewer/registered-test-prop-three.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url)),m=JSON.parse(read('design/registered-test-props.json'));
test('all adopted nature LODs, original building and original flow OGG retain exact registered bytes',()=>{
 assert.equal(m.formalPlacementAllowed,false);assert.equal(m.approvedForDevelopmentTest,true);
 for(const o of m.objects)for(const l of o.lods){
  const b=read(l.localPath);
  assert.equal(b.length,l.bytes);assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(createHash('sha256').update(b).digest('hex'),l.sha256);
  if(l.gitBlobSha)assert.equal(createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),l.gitBlobSha);
 }
 const b=read(m.ambient.path);assert.equal(b.toString('ascii',0,4),'OggS');assert.equal(b.length,m.ambient.bytes);
 assert.equal(createHash('sha256').update(b).digest('hex'),m.ambient.sha256);
});
test('distance audio does not create a voice before unlock, de-duplicates pending playback, and stops outside radius',async()=>{
 let voices=[],resolve;const a=createRegisteredProximityAudio({asset:{...m.ambient,hash:m.ambient.sha256},position:[10,0,10],radius:20,volume:.4,audioFactory:()=>{const v={plays:0,pauses:0,play(){this.plays++;return new Promise(r=>resolve=r)},pause(){this.pauses++}};voices.push(v);return v}});
 a.update({x:10,z:10,unlocked:false});assert.equal(voices.length,0);
 a.update({x:10,z:10,unlocked:true});a.update({x:10,z:10,unlocked:true});assert.equal(voices.length,1);assert.equal(voices[0].plays,1);
 resolve();await Promise.resolve();assert.equal(a.getState().playing,true);
 a.update({x:20,z:10,unlocked:true});assert.equal(a.getState().volume,.1);
 a.update({x:35,z:10,unlocked:true});assert.equal(a.getState().playing,false);assert.equal(voices[0].pauses,1);
 a.dispose();
});
