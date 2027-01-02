// Resolve test gameplay from the same registry store used by CRUD and saved 2D.
// Asset rights/hash provenance are immutable source facts; only bindings change.
const need=(v,m)=>{if(!v)throw Error('Registered gameplay master: '+m)};
export function resolveRegisteredGameplay(store,gameplay){
 const out=structuredClone(gameplay),actor=out.actorMaster,profile=out.characterProfile,audio=out.audioMaster;
 const assetId=profile.modelAsset.id,asset=store.find('asset',assetId);
 need(asset?.environment==='test'&&asset.path===profile.modelAsset.assetPath,'character asset changed without verified registration');
 const allMotion=store.list('motion');
 for(const m of profile.motionMasters){
  const r=allMotion.find(x=>x.motionId===m.id);
  need(r?.assetId===assetId&&r.environment==='test'&&typeof r.clipName==='string'&&r.clipName,'motion ID/asset mismatch '+m.id);
  m.clipName=r.clipName;m.loop=r.loop;
 }
 for(const a of actor.actions){
  const r=store.find('action',a.actionId);need(r?.environment==='test'&&r.eventId&&r.programId,'action missing '+a.actionId);
  a.eventId=r.eventId;
  if(!a.transitionOnly){
   const motion=profile.motionMasters.find(m=>m.id===r.motionId);
   need(motion,'unregistered actor motion '+r.motionId);
   a.requestedMotionId=motion.id;a.clipName=motion.clipName;a.loop=motion.loop;
  }
 }
 const ids=new Set([...Object.values(actor.eventIds),...actor.actions.map(a=>a.eventId)]);
 actor.events=[...ids].map(id=>{
  const r=store.find('event',id);need(r?.environment==='test'&&r.programId,'event missing '+id);
  const parameters=JSON.parse(r.conditions||'{}');
  const action=actor.actions.find(a=>a.eventId===id);
  if(action)need(parameters.actionId===action.actionId&&store.find('action',action.actionId).programId===r.programId,'action/event/program mismatch '+id);
  return {id,programId:r.programId,parameters};
 });
 const handlers=new Set(actor.programs.map(p=>p.handlerKey));
 actor.programs=[...new Set(actor.events.map(e=>e.programId))].map(id=>{
  const r=store.find('program',id);need(r?.environment==='test'&&handlers.has(r.name),'unregistered actor handler '+id);
  return {id,handlerKey:r.name};
 });
 const actions=new Set(actor.actions.map(a=>a.actionId));
 audio.bindings=store.list('audio').filter(r=>r.category==='SE'&&r.targetKind==='action'&&actions.has(r.targetId)).map(r=>{
  const a=store.find('asset',r.assetId);
  const effect=audio.effects.find(e=>a?.path===e.path&&a.hash===(e.sourceBlobSha??e.generatedSha256));
  need(effect&&actor.audioEventTypes.includes(r.context),'unverified sound binding '+r.audioId);
  return {actionId:r.targetId,event:r.context,audioId:effect.id,status:'test-only-registry-resolved'};
 });
 const keys=audio.bindings.map(b=>b.actionId+'::'+b.event);
 need(keys.length===new Set(keys).size,'duplicate audio event binding');
 return out;
}
