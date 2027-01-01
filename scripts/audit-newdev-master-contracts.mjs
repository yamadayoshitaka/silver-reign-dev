import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
const load=(root,path)=>JSON.parse(readFileSync(resolve(root,path),'utf8'));
export function auditRegisteredContracts({audio,actor,character,world}){
 const checks=[];
 const check=(id,ok,detail)=>checks.push({id,pass:Boolean(ok),detail});
 const actions=actor.actions.filter(a=>!a.transitionOnly),motion=new Map(character.motionMasters.map(m=>[m.id,m]));
 const effects=new Map(audio.effects.map(e=>[e.id,e]));
 const actionIds=new Set(actor.actions.map(a=>a.actionId));
 check('01-motion-reference',actions.every(a=>motion.has(a.requestedMotionId)),'All executable actor actions resolve a registered P245 motion');
 check('02-motion-clip',actions.every(a=>motion.get(a.requestedMotionId)?.clipName===a.clipName),'Action clip names match motion master');
 check('03-motion-model',actions.every(a=>motion.get(a.requestedMotionId)?.modelId===character.modelAsset.id),'Motion masters belong to selected character GLB');
 check('04-action-ids',actionIds.size===actor.actions.length,'No duplicate action IDs');
 check('05-event-ids',new Set(actor.actions.map(a=>a.eventId)).size===actor.actions.length,'No duplicate action event IDs');
 check('06-audio-actions',audio.bindings.every(b=>actionIds.has(b.actionId)),'Audio bindings refer to registered actions');
 check('07-audio-assets',audio.bindings.every(b=>effects.has(b.audioId)),'Audio bindings refer to registered effects');
 check('08-audio-license',audio.bindings.every(b=>effects.get(b.audioId)?.sourceRegistry?.licenseVerified===true),'Bound effects have verified source licenses');
 check('09-bgm-source',audio.bgm?.sourceAudit?.pinnedSourceCommit===actor.sourceCommit&&audio.bgm?.sourceAudit?.pinnedSourceCommit===world.source.commitSha,'BGM and actor/world source commit agree');
 check('10-environment-source',world.environment?.sourceAudit?.sourceCommit===world.source.commitSha&&world.environment?.sourceAudit?.sourceEnvironmentId===world.environment?.sourceEnvironmentId,'Sky configuration is traceable to pinned source');
 return {schemaVersion:1,checks,passed:checks.filter(x=>x.pass).length,total:checks.length,ok:checks.every(x=>x.pass)};
}
export function auditRepository(root=process.cwd()){return auditRegisteredContracts({
 audio:load(root,'design/registered-actor-audio.json'),actor:load(root,'design/registered-actor-runtime.json'),
 character:load(root,'design/p245-dev-viewer-character.json'),world:load(root,'design/dev2-world-runtime-profile.json')
});}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const result=auditRepository();console.log(JSON.stringify(result,null,2));if(!result.ok)process.exitCode=1;
}
