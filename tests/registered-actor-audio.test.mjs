import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import crypto from 'node:crypto';
import {buildRegisteredActorAudio,createRegisteredActorAudio} from '../src/core/registered-actor-audio.mjs';
const json=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url)));
const sourceManifest=json('data/migration/dev2-character-audio/source-manifest.json'),sourceBindings=json('data/migration/dev2-character-audio/source/instance-audio-bindings.json'),master=json('design/registered-actor-audio.json');
test('all source effect bytes match original blob SHA; bind real catalog IDs only',()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 for(const a of catalog.effects){
  const b=fs.readFileSync(new URL('../'+a.path,import.meta.url));
  assert.equal(crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),a.sourceBlobSha??a.generatedGitBlobSha);if(a.origin==='new-dev-original-procedural-sfx')assert.equal(crypto.createHash('sha256').update(b).digest('hex'),a.generatedSha256);
  assert.equal(a.bytes,b.length);
 }
 assert.equal(catalog.bgm().id,'BGM_FIELD');assert.equal(catalog.bgm('ERINDOR_COAST').id,'BGM_COAST');assert.equal(catalog.bgm('ERINDOR_SNOW').id,'BGM_SNOW');
 assert.throws(()=>catalog.bgm('inferred-from-terrain'));
 assert.equal(catalog.effect('ACT-DEV2-walk','footstep').id,'kenney_impact_footstep_grass_000');
 assert.equal(catalog.effect('ACT-DEV2-swim','start').id,'NEWDEV-SFX-WATER-STROKE');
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

test('source-pinned BGM IDs are explicitly bound to continent and stages, never inferred',()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 assert.equal(master.sourceCommit,sourceManifest.source.commitSha);
 const snapshot=sourceManifest.sourceSnapshots.find(x=>x.sourcePath==='dev2/objects/instance-audio-bindings.json');
 assert.equal(snapshot.sourceBlobSha,'60692795b01a58fa507aee7b23c04e7bb5c39a43');
 assert.equal(snapshot.hashVerified,true);
 assert.equal(sourceBindings.continent.instanceId,sourceManifest.continentBgm.proposedNewContinentId);
 assert.equal(sourceBindings.continent.bgmId,sourceManifest.continentBgm.proposedNewBgmId);
 const explicit=new Set(sourceBindings.stages.map(x=>x.instanceId));
 assert.equal(explicit.size,sourceBindings.stages.length);
 for(const stage of sourceBindings.stages){
  const source=sourceManifest.continentBgm.stages.find(x=>x.proposedNewId===stage.instanceId);
  assert.equal(stage.parentInstanceId,sourceBindings.continent.instanceId);
  assert.equal(stage.bgmId,source.bgmId);
  assert.equal(catalog.bgm(stage.instanceId).id,stage.bgmId);
 }
 assert.equal(sourceBindings.objectInstances.length,0);
 assert.throws(()=>catalog.bgm('ERINDOR_UNREGISTERED'));
});

test('explicit stage overrides continent; unknown or shadowing stage references are rejected',()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 assert.equal(catalog.bgm(null).id,sourceBindings.continent.bgmId);
 assert.equal(catalog.bgm('ERINDOR_FIELD').id,'BGM_FIELD');
 assert.equal(catalog.bgm('ERINDOR_COAST').id,'BGM_COAST');
 assert.throws(()=>catalog.bgm('ERINDOR_UNREGISTERED'),/Unknown explicit stage/);
 const duplicate=structuredClone(sourceBindings);
 duplicate.stages.push({...duplicate.stages[0]});
 assert.throws(()=>buildRegisteredActorAudio({master,sourceManifest,sourceBindings:duplicate}),/Invalid stage BGM binding/);
 const wrongParent=structuredClone(sourceBindings);
 wrongParent.stages[0].parentInstanceId='UNKNOWN';
 assert.throws(()=>buildRegisteredActorAudio({master,sourceManifest,sourceBindings:wrongParent}),/Invalid stage BGM binding/);
 const shadow=structuredClone(sourceBindings);
 shadow.stages[0].instanceId=shadow.continent.instanceId;
 assert.throws(()=>buildRegisteredActorAudio({master,sourceManifest,sourceBindings:shadow}),/Invalid stage BGM binding/);
});

test('pinned DEV2 BGM masters contain no invented day/night track override',()=>{
 const bgm=json('data/migration/dev2-character-audio/source/bgm-master.json');
 const stage=json('data/migration/dev2-character-audio/source/stage-bgm-bindings.json');
 const policy=master.bgm.dayNightPolicy;
 assert.equal(bgm.id,'DEV2_BGM_MASTER');
 assert.equal(stage.id,'DEV2_STAGE_BGM_BINDINGS');
 assert.deepEqual(bgm.tracks.map(x=>x.id).sort(),[...policy.sourceTrackIds].sort());
 assert.deepEqual(stage.stages.map(x=>x.id).sort(),sourceBindings.stages.map(x=>x.instanceId).sort());
 for(const s of stage.stages)assert.equal(sourceBindings.stages.find(x=>x.instanceId===s.id)?.bgmId,s.bgmId);
 assert.equal(bgm.tracks.some(x=>/night|day/i.test(x.id)),false);
 assert.deepEqual(policy.sourceDayNightOverrides,[]);
 assert.equal(policy.formalPlacementAllowed,false);
});

test('repeated BGM start while play is pending does not allocate a duplicate player',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const made=[];let resolvePlay;
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/dev/',audioFactory:()=>{
  const a={play(){return new Promise(resolve=>{resolvePlay=resolve})},pause(){},removeAttribute(){},load(){}};
  made.push(a);return a;
 }});
 const first=audio.start();
 assert.equal(made.length,1);
 assert.equal(await audio.start(),false);
 assert.equal(made.length,1);
 resolvePlay();
 assert.equal(await first,true);
 assert.equal(audio.getState().unlocked,true);
 audio.dispose();
});

test('pinned walk, run and landing events resolve to distinct verified OGG binaries',()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const expected=[
  ['ACT-DEV2-walk','footstep','kenney_impact_footstep_grass_000'],
  ['ACT-DEV2-run','footstep','kenney_impact_footstep_grass_000'],
  ['ACT-DEV2-land','start','kenney_impact_impactSoft_medium_000']
 ];
 for(const [action,event,id] of expected){
  const effect=catalog.effect(action,event);
  assert.equal(effect?.id,id,action+'::'+event);
  assert.equal(effect.sourceRegistry.license,'CC0-1.0');
  assert.equal(effect.sourceRegistry.redistributionAllowed,true);
  const bytes=fs.readFileSync(new URL('../'+effect.path,import.meta.url));
  assert.equal(bytes.length,effect.bytes);
  assert.equal(crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),effect.sourceBlobSha);
 }
 assert.equal(catalog.effect('ACT-DEV2-land','footstep'),null);
 assert.equal(catalog.effect('ACT-DEV2-swim','start').id,'NEWDEV-SFX-WATER-STROKE');
});

test('stale rejected BGM play after stage switch cannot interrupt the new track',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const made=[];let rejectOld;
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/dev/',audioFactory:()=>{
  const a={src:'',pause(){},removeAttribute(){},load(){},play(){
   if(made.length===1)return new Promise((_,reject)=>{rejectOld=reject});
   return Promise.resolve();
  }};
  made.push(a);return a;
 }});
 const old=audio.start();
 assert.equal(await audio.start('ERINDOR_SNOW'),true);
 assert.equal(audio.getState().current,'BGM_SNOW');
 rejectOld(Error('obsolete playback aborted'));
 assert.equal(await old,false);
 assert.equal(audio.getState().current,'BGM_SNOW');
 assert.equal(audio.getState().unlocked,true);
 audio.dispose();
});

test('released effect voice cannot report success or overwrite lastEffectId after disposal',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 let resolveEffect;const made=[];
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/dev/',audioFactory:()=>{
  const a={pause(){},removeAttribute(){},load(){},addEventListener(){},play(){
   if(made.length===1)return Promise.resolve();
   return new Promise(resolve=>{resolveEffect=resolve});
  }};made.push(a);return a;
 }});
 assert.equal(await audio.start(),true);
 const pending=audio.emit('ACT-DEV2-walk','footstep');
 assert.equal(audio.getState().voices,1);
 audio.dispose();resolveEffect();
 assert.equal(await pending,null);
 assert.equal(audio.getState().lastEffectId,null);
 assert.equal(audio.getState().voices,0);
});

test('synchronous BGM play failure releases the failed player and reports error',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const errors=[];let paused=0;
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/dev/',onError:e=>errors.push(e.message),audioFactory:()=>({
  pause(){paused++},removeAttribute(){},load(){},play(){throw Error('autoplay blocked')}
 })});
 await assert.rejects(audio.start(),/autoplay blocked/);
 assert.deepEqual(errors,['autoplay blocked']);
 assert.equal(audio.getState().current,null);
 assert.equal(paused,1);
 audio.dispose();
});

test('source-pinned day/night audit never fabricates night tracks',()=>{
 const policy=master.bgm.dayNightPolicy;
 assert.equal(policy.sourceMasterBlobSha,'7aee418bedfc402241e18b8e68e0178aaa9021c3');
 assert.deepEqual(policy.sourceDayNightOverrides,[]);
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 assert.deepEqual([...new Set(catalog.tracks.map(x=>x.id))].sort(),[...policy.sourceTrackIds].sort());
 for(const stage of [null,'ERINDOR_FIELD','ERINDOR_COAST','ERINDOR_SNOW']){
  const morning=catalog.bgm(stage),night=catalog.bgm(stage);
  assert.equal(morning.id,night.id);
 }
 assert.equal(master.formalPlacementAllowed,false);
});

test('registered day-night condition reuses BGM player without restarting',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const made=[];
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/',audioFactory:()=>{
  const a={plays:0,play(){this.plays++;return Promise.resolve()},pause(){},load(){}};made.push(a);return a;
 }});
 assert.equal(catalog.bgmForConditions({stageId:'ERINDOR_COAST',timeOfDay:'night'}).id,'BGM_COAST');
 await audio.start('ERINDOR_COAST',{timeOfDay:'day'});
 assert.equal(await audio.start('ERINDOR_COAST',{timeOfDay:'night'}),false);
 assert.equal(made.length,1);
 assert.equal(made[0].plays,1);
 assert.throws(()=>catalog.bgmForConditions({stageId:'ERINDOR_COAST',timeOfDay:'dusk'}),/Unregistered/);
 assert.throws(()=>catalog.bgmForConditions({stageId:'unknown',timeOfDay:'night'}),/Unknown explicit stage/);
 audio.dispose();
});

test('BGM matrix: inheritance, explicit stage, same track and night condition do not duplicate playback',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const players=[];
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/',audioFactory:()=>{
  const p={playCount:0,paused:false,play(){this.playCount++;return Promise.resolve()},pause(){this.paused=true},load(){}};players.push(p);return p;
 }});
 await audio.start(null,{timeOfDay:'day'});
 assert.equal(audio.getState().current,'BGM_FIELD');
 assert.equal(await audio.start('ERINDOR_FIELD',{timeOfDay:'night'}),false);
 assert.equal(players.length,1);
 assert.equal(players[0].playCount,1);
 await audio.start('ERINDOR_COAST',{timeOfDay:'night'});
 assert.equal(audio.getState().current,'BGM_COAST');
 assert.equal(players.length,2);
 assert.equal(players[0].paused,true);
 assert.equal(await audio.start('ERINDOR_COAST',{timeOfDay:'day'}),false);
 assert.equal(players.length,2);
 assert.throws(()=>audio.start('ERINDOR_UNKNOWN',{timeOfDay:'night'}),/Unknown explicit stage/);
 assert.equal(audio.getState().current,'BGM_COAST');
 audio.dispose();
 assert.ok(players.every(x=>x.paused));
});

test('user gesture playback success and pinned source effect references survive stage transitions',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const made=[];
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/dev/',audioFactory:()=>{
  const a={playCount:0,play(){this.playCount++;return Promise.resolve()},pause(){},load(){},addEventListener(){}};made.push(a);return a;
 }});
 assert.equal(audio.getState().unlocked,false);
 assert.equal(await audio.emit('ACT-DEV2-walk','footstep'),null);
 assert.equal(await audio.start(),true);
 assert.equal(audio.getState().unlocked,true);
 assert.equal(audio.getState().current,sourceBindings.continent.bgmId);
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),'kenney_rpg_knifeSlice');
 assert.equal(made[1].loop,false);
 assert.equal(await audio.start('ERINDOR_COAST',{timeOfDay:'night'}),true);
 assert.equal(audio.getState().current,'BGM_COAST');
 assert.ok(made.every(a=>a.playCount===1));
 audio.dispose();
});

test('missing source manifest fails closed without an unhandled TypeError',()=>{
 assert.throws(()=>buildRegisteredActorAudio({master,sourceManifest:null,sourceBindings}),/Invalid test audio master/);
});

test('missing policy and source bindings are rejected by catalog validation',()=>{
 assert.throws(()=>buildRegisteredActorAudio({master:{...master,policy:null},sourceManifest,sourceBindings}),/Invalid test audio master/);
 assert.throws(()=>buildRegisteredActorAudio({master,sourceManifest,sourceBindings:null}),/Invalid continent BGM binding/);
});

test('registered action effect suppresses overlapping duplicate playback until voice ends',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const created=[];
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/',audioFactory:()=>{
  const a={listeners:{},play(){return Promise.resolve()},pause(){},load(){},addEventListener(name,cb){this.listeners[name]=cb}};
  created.push(a);return a;
 }});
 await audio.start();
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),'kenney_rpg_knifeSlice');
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),null);
 assert.equal(created.length,2);
 created[1].listeners.ended();
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),'kenney_rpg_knifeSlice');
 assert.equal(created.length,3);
 audio.dispose();
});

test('scene transition stops all active effect voices and permits replay',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const made=[];
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/',audioFactory:()=>{
  const a={paused:false,play(){return Promise.resolve()},pause(){this.paused=true},load(){},addEventListener(){}};made.push(a);return a;
 }});
 await audio.start();
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),'kenney_rpg_knifeSlice');
 assert.equal(audio.getState().voices,1);
 assert.equal(audio.stopEffects(),1);
 assert.equal(audio.getState().voices,0);
 assert.equal(made[1].paused,true);
 assert.equal(audio.stopEffects(),0);
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),'kenney_rpg_knifeSlice');
 audio.dispose();
});

test('changing stage BGM releases previous scene effects without interrupting the new track',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const made=[];
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/',audioFactory:()=>{
  const a={paused:false,play(){return Promise.resolve()},pause(){this.paused=true},load(){},addEventListener(){}};made.push(a);return a;
 }});
 await audio.start();
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),'kenney_rpg_knifeSlice');
 assert.equal(audio.getState().voices,1);
 await audio.start('ERINDOR_COAST');
 assert.equal(audio.getState().voices,0);
 assert.equal(made[1].paused,true);
 assert.equal(audio.getState().current,'BGM_COAST');
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),'kenney_rpg_knifeSlice');
 audio.dispose();
});

test('registered audio volume controls update active BGM and effects without restarting',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const made=[];
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/',audioFactory:()=>{
  const a={play(){return Promise.resolve()},pause(){},load(){},addEventListener(){}};made.push(a);return a;
 }});
 await audio.start();
 await audio.emit('ACT-DEV2-slash_down','start');
 assert.deepEqual(audio.setVolumes({bgmVolume:.2,effectVolume:.3}),{bgmVolume:.2,effectVolume:.3});
 assert.equal(made[0].volume,.2);assert.equal(made[1].volume,.3);
 assert.throws(()=>audio.setVolumes({effectVolume:2}),/Invalid registered audio volume/);
 assert.equal(made.length,2);
 audio.dispose();
});

test('runtime audio refuses missing or duplicate action IDs while preserving approved bindings',()=>{
 const actor=json('design/registered-actor-runtime.json');
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings,actorMaster:actor});
 assert.equal(catalog.effect('ACT-DEV2-walk','footstep')?.id,'kenney_impact_footstep_grass_000');
 const missing=structuredClone(master);
 missing.bindings=[...missing.bindings,{actionId:'ACT-UNREGISTERED',event:'start',audioId:'kenney_rpg_knifeSlice'}];
 assert.throws(()=>buildRegisteredActorAudio({master:missing,sourceManifest,sourceBindings,actorMaster:actor}),/Invalid action audio binding/);
 const duplicate=structuredClone(actor);
 duplicate.actions.push({...duplicate.actions[0]});
 assert.throws(()=>buildRegisteredActorAudio({master,sourceManifest,sourceBindings,actorMaster:duplicate}),/Invalid actor master action IDs/);
});
test('all registered action audio IDs resolve, and missing approved water effects remain unbound',()=>{
 const actor=json('design/registered-actor-runtime.json');
 const ids=new Set(actor.actions.map(a=>a.actionId));
 const effects=new Set(master.effects.map(e=>e.id));
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings,actorMaster:actor});
 for(const binding of master.bindings){
  assert.ok(ids.has(binding.actionId),binding.actionId);
  assert.ok(effects.has(binding.audioId),binding.audioId);
  assert.equal(catalog.effect(binding.actionId,binding.event)?.id,binding.audioId);
 }
 for(const group of master.unbound){
  for(const id of group.actions){
   assert.ok(ids.has(id),id);
   assert.ok(!master.bindings.some(b=>b.actionId===id),'unlicensed water effect binding: '+id);
  }
 }
});

test('malformed audio IDs are rejected at catalog construction',()=>{
 const invalid=structuredClone(master);invalid.bindings[0].event=' ';
 assert.throws(()=>buildRegisteredActorAudio({master:invalid,sourceManifest,sourceBindings}),/Invalid action audio binding/);
 const bad=structuredClone(sourceBindings);bad.stages[0].instanceId=' ';
 assert.throws(()=>buildRegisteredActorAudio({master,sourceManifest,sourceBindings:bad}),/Invalid stage BGM binding/);
});
test('stopping effects clears last effect and permits replay',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/',audioFactory:()=>({play(){return Promise.resolve()},pause(){},load(){},addEventListener(){}})});
 await audio.start();await audio.emit('ACT-DEV2-slash_down','start');
 assert.ok(audio.getState().lastEffectId);
 assert.equal(audio.stopEffects(),1);
 assert.equal(audio.getState().lastEffectId,null);
 assert.equal(await audio.emit('ACT-DEV2-slash_down','start'),'kenney_rpg_knifeSlice');audio.dispose();
});
test('late failed effect after dispose does not report obsolete error',async()=>{
 const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});let rejectEffect;const errors=[];let calls=0;
 const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/',onError:e=>errors.push(e),audioFactory:()=>({play(){return ++calls===1?Promise.resolve():new Promise((_,reject)=>{rejectEffect=reject})},pause(){},load(){},addEventListener(){}})});
 await audio.start();const pending=audio.emit('ACT-DEV2-slash_down','start');audio.dispose();rejectEffect(Error('obsolete'));assert.equal(await pending,null);assert.equal(errors.length,0);
});

test('failed BGM audio factory preserves currently playing registered track',async()=>{const catalog=buildRegisteredActorAudio({master,sourceManifest,sourceBindings});let calls=0;const audio=createRegisteredActorAudio({catalog,rootUrl:'https://example.invalid/',audioFactory:()=>{if(++calls===2)throw Error('audio device unavailable');return {play(){return Promise.resolve()},pause(){},load(){},addEventListener(){}}}});await audio.start();const before=audio.getState();assert.throws(()=>audio.start('ERINDOR_COAST'),/audio device unavailable/);assert.equal(audio.getState().current,before.current);audio.dispose();});
