import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import {buildRegisteredActorAudio,createRegisteredActorAudio} from '../src/core/registered-actor-audio.mjs';
const json=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const sourceManifest=json('data/migration/dev2-character-audio/source-manifest.json'),sourceBindings=json('data/migration/dev2-character-audio/source/instance-audio-bindings.json'),master=json('design/registered-actor-audio.json');
test('all source effect bytes match original blob SHA; bind real catalog IDs only',()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 for(const a of catalog.effects){
  const b=fs.readFileSync(new URL('../'+a.path,import.meta.url));
  assert.equal(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),a.sourceBlobSha);
  assert.equal(a.bytes,b.length);
 }
 assert.equal(catalog.bgm().id,'BGM_FIELD');assert.equal(catalog.bgm('ERINDOR_COAST').id,'BGM_COAST');assert.equal(catalog.bgm('ERINDOR_SNOW').id,'BGM_SNOW');
 assert.throws(()=>catalog.bgm('inferred-from-terrain'));
 assert.equal(catalog.effect('ACT-DEV2-walk','footstep').id,'kenney_impact_footstep_grass_000');
 assert.equal(catalog.effect('ACT-DEV2-swim','start'),null);
});
test('gesture starts BGM then action effects use distinct local players, dispose all',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const made=[];const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/dev/',audioFactory:()=>{const a={paused:false,plays:0,play(){this.plays++;return Promise.resolve()},pause(){this.paused=true},addEventListener(){},load(){}};made.push(a);return a}});
 assert.equal(await audio.emit('ACT-DEV2-walk','footstep'),null);
 const start=audio.start();assert.equal(made[0].plays,1);await start;
 assert.equal(made[0].loop,true);assert.ok(made[0].src.endsWith('/forest.ogg'));
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),'kenney_rpg_knifeSlice');
 assert.equal(made[1].loop,false);assert.ok(made[1].src.endsWith('/kenney_rpg_knifeSlice.ogg'));
 await audio.start('ERINDOR_SNOW');assert.equal(made[0].paused,true);assert.ok(made[2].src.endsWith('/snow.mp3'));
 audio.dispose();assert.ok(made.every(x=>x.paused));
});
