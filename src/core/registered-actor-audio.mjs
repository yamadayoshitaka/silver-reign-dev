// Audio access only through local, approved-source, test-registered assets.
const finite=Number.isFinite;
const local=p=>typeof p==='string'&&/^assets\/migration\/dev2-character-audio\/(?:effects\/)?[A-Za-z0-9_-]+\.(?:ogg|mp3)$/.test(p);
const validVolume=v=>finite(v)&&v>=0&&v<=1;
const validId=v=>typeof v==='string'&&v.trim().length>0;
export function buildRegisteredActorAudio({master,sourceManifest,sourceBindings,actorMaster=null}){
 if(master?.status!=='test-only'||master.formalPlacementAllowed!==false||sourceManifest?.formalPlacementAllowed!==false||
 !validVolume(master?.policy?.effectVolume)||!validVolume(master?.policy?.bgmVolume)||!Number.isInteger(master?.policy?.maxVoices)||master.policy.maxVoices<1||master.policy.maxVoices>24)throw Error('Invalid test audio master');
 const effects=new Map(),tracks=new Map(),bindings=new Map();
 const registeredActions=actorMaster?new Set(actorMaster.actions?.map(a=>a.actionId)??[]):null;
 if(actorMaster&&(!actorMaster.actions?.length||registeredActions.size!==actorMaster.actions.length||[...registeredActions].some(id=>!validId(id))))throw Error('Invalid actor master action IDs');
 for(const a of master.effects??[]){
  if(!validId(a.id)||effects.has(a.id)||!local(a.path)||!a.status?.startsWith('test-only-byte-and-decode-verified')||
     !a.sourceRegistry?.licenseVerified||!a.sourceRegistry?.commercialUse||!a.sourceRegistry?.redistributionAllowed||
     a.sourceRegistry?.category!=='effect'||!(a.origin==='new-dev-original-procedural-sfx'?a.formalPlacementAllowed===false&&a.generator==='scripts/generate-newdev-water-sfx.py'&&a.sourceRegistry.license==='original-project-asset'&&/^[a-f0-9]{64}$/.test(a.generatedSha256)&&/^[a-f0-9]{40}$/.test(a.generatedGitBlobSha):/^([a-f0-9]{40})$/.test(a.sourceBlobSha)))throw Error('Invalid imported effect');
  effects.set(a.id,a);
 }
 for(const t of sourceManifest.tracks??[]){
  if(!validId(t.proposedNewId)||tracks.has(t.proposedNewId)||!local(t.localPath)||t.formalPlacementAllowed!==false||
    !t.licenseVerifiedInSourceRegistry||!t.redistributionAllowedInSourceRegistry||!t.verification?.gitBlobMatches||!t.verification?.ffmpegFullDecode)throw Error('Invalid migrated BGM');
  tracks.set(t.proposedNewId,{id:t.proposedNewId,path:t.localPath,sourceBlobSha:t.sourceBlobSha,title:t.title,source:t});
 }
 const root=sourceBindings?.continent;
 if(root?.kind!=='continent'||!validId(root.instanceId)||root.parentInstanceId||!tracks.has(root.bgmId)||
   sourceManifest?.continentBgm?.proposedNewContinentId!==root.instanceId||sourceManifest?.continentBgm?.proposedNewBgmId!==root.bgmId)throw Error('Invalid continent BGM binding');
 const stages=new Map();
 for(const s of sourceBindings.stages??[]){
  if(s.kind!=='stage'||!validId(s.instanceId)||s.instanceId===root.instanceId||s.parentInstanceId!==root.instanceId||stages.has(s.instanceId)||!tracks.has(s.bgmId)||
     !sourceManifest.continentBgm.stages.some(t=>t.proposedNewId===s.instanceId&&t.bgmId===s.bgmId))throw Error('Invalid stage BGM binding');
  stages.set(s.instanceId,s);
 }
 for(const b of master.bindings??[]){
  const k=b.actionId+'::'+b.event;
  if(!validId(b.actionId)||!validId(b.event)||bindings.has(k)||!effects.has(b.audioId)||registeredActions&&(!registeredActions.has(b.actionId)||!actorMaster.audioEventTypes?.includes(b.event)))throw Error('Invalid action audio binding');
  bindings.set(k,b.audioId);
 }
 return {
  effects:[...effects.values()],tracks:[...tracks.values()],bindings:master.bindings,policy:master.policy,
  effect(actionId,event){return effects.get(bindings.get(actionId+'::'+event))??null},
  bgm(stageId=null){
   if(stageId!==null&&!stages.has(stageId))throw Error('Unknown explicit stage instance: '+stageId);
   return tracks.get(stageId===null?root.bgmId:stages.get(stageId).bgmId);
  },
  bgmForConditions({stageId=null,timeOfDay='day'}={}){
   if(!['day','night'].includes(timeOfDay))throw Error('Unregistered time-of-day condition');
   // Pinned DEV2 source has no approved day/night override; retain the exact registered ID.
   return this.bgm(stageId);
  }
 };
}
export function createRegisteredActorAudio({catalog,rootUrl,audioFactory=()=>new Audio(),onError=()=>{}}){
 const voices=new Set(),activeEffects=new Set();let player=null,current=null,disposed=false,unlocked=false,lastEffectId=null;
 function make(path,volume,loop=false){
  if(!local(path))throw Error('Unregistered local audio path');
  const root=new URL(rootUrl);if(!['http:','https:','file:'].includes(root.protocol))throw Error('Invalid audio asset origin');
  const a=audioFactory();a.src=new URL(path,root).href;a.volume=volume;a.loop=loop;a.preload='none';return a;
 }
 const release=a=>{try{a.pause?.()}finally{a.removeAttribute?.('src');a.src='';a.load?.()}};
 function stopBgm(){const previous=player;player=null;current=null;if(previous)release(previous)}
 // Master-driven runtime volume update, applied to all currently playing registered voices.
 function setVolumes({bgmVolume=catalog.policy.bgmVolume,effectVolume=catalog.policy.effectVolume}={}){
  if(disposed||!validVolume(bgmVolume)||!validVolume(effectVolume))throw Error('Invalid registered audio volume');
  if(player)player.volume=bgmVolume;
  for(const voice of voices)voice.volume=effectVolume;
  catalog.policy={...catalog.policy,bgmVolume,effectVolume};
  return {bgmVolume,effectVolume};
 }
 function start(stageId=null,conditions={}){
  if(disposed)return Promise.resolve(false);
  const track=catalog.bgmForConditions({stageId,...conditions});
  // A second gesture during a pending play() must not create a duplicate player.
  if(player&&current===track.id)return Promise.resolve(false);
  // A stage BGM change invalidates transient effects from the previous scene.
  const a=make(track.path,catalog.policy.bgmVolume,true);
  // Prepare the replacement before releasing the active scene's registered audio.
  stopEffects();stopBgm();player=a;current=track.id;
  // Audio.play() invoked synchronously on the caller's physical gesture.
  try{return Promise.resolve(a.play()).then(()=>{
   if(disposed||player!==a){release(a);return false;}unlocked=true;return true;
  },e=>{if(player!==a||disposed){release(a);return false;}stopBgm();onError(e);throw e;});}
  catch(e){if(player!==a||disposed){release(a);return Promise.resolve(false);}stopBgm();onError(e);return Promise.reject(e);}
 }
 async function emit(actionId,event){
  if(disposed)return null;
  const effect=catalog.effect(actionId,event);
  if(disposed||!unlocked||!effect||voices.size>=catalog.policy.maxVoices||activeEffects.has(effect.id))return null;
  const a=make(effect.path,catalog.policy.effectVolume);
  voices.add(a);activeEffects.add(effect.id);
  const done=()=>{if(voices.delete(a)){activeEffects.delete(effect.id);release(a)}};
  a.addEventListener?.('ended',done,{once:true});a.addEventListener?.('error',done,{once:true});
  try{await a.play();if(disposed||!voices.has(a))return null;lastEffectId=effect.id;return effect.id}catch(e){done();if(!disposed)onError(e);return null;}
 }
 // Explicit scene/character transition cleanup; prevent stale effects carrying into a new stage.
 function stopEffects(){let count=0;for(const a of [...voices]){voices.delete(a);release(a);count++;}activeEffects.clear();lastEffectId=null;return count;}
 return {start,emit,stopBgm,stopEffects,setVolumes,getState:()=>({unlocked,current,voices:voices.size,lastEffectId}),dispose(){if(disposed)return;disposed=true;stopBgm();stopEffects();}};
}
