// CI staging only: update the generated development model's registration from its
// exact baked-byte report. The workflow must complete actual browser gates before push.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {auditRegisteredMotions} from '../src/core/registered-motion-audit.mjs';
const model='assets/migration/dev2-character-audio/P245_SWORDSWOMAN_MERGED.glb';
const profilePath='design/p245-dev-viewer-character.json',registryPath='design/character-management-registry.json',actorPath='design/registered-actor-runtime.json',auditPath='design/registered-motion-reference-audit.json';
const load=p=>JSON.parse(readFileSync(p,'utf8')),write=(p,o)=>writeFileSync(p,JSON.stringify(o,null,2)+'\n');
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const report=load('candidate-inspection/physics-bake.json'),bytes=readFileSync(model);
const sha256=createHash('sha256').update(bytes).digest('hex'),blobSha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
need(report.outputSha256===sha256&&report.bytes===bytes.length&&!report.formalPlacementAllowed&&report.rows.length===6,'bake report mismatch');
const p=load(profilePath),r=load(registryPath),a=load(actorPath),rec=r.records.find(x=>x.id===p.characterMaster.id);
need(rec?.modelAssetId===p.modelAsset.id&&p.modelAsset.assetPath===model,'candidate registry does not resolve exact model');
let changed=false;
for(const row of report.rows){
 const action=a.actions.find(x=>x.clipName===row.name);need(action?.requestedMotionId&&row.channels>0,'unbound physics action '+row.name);
 const master={id:action.requestedMotionId,modelId:p.modelAsset.id,clipName:row.name,qualityStatus:'test-only',loop:action.loop,rootMotionPolicy:'in-place',source:row.source,definitionSha256:row.definitionSha256,formalPlacementAllowed:false};
 const existing=p.motionMasters.find(x=>x.id===master.id);
 if(!existing){need(!p.motionMasters.some(x=>x.clipName===row.name),'duplicate clip binding');p.motionMasters.push(master);changed=true}
 else need(existing.clipName===master.clipName&&existing.modelId===master.modelId&&existing.loop===master.loop,'conflicting physics master');
 if(!rec.motionIds.includes(master.id)){rec.motionIds.push(master.id);changed=true}
}
if(rec.modelBlobSha!==blobSha){changed=true;rec.version=(rec.version??1)+1;Object.assign(rec,{modelBlobSha:blobSha,modelSha256:sha256,modelBytes:bytes.length,generationRunId:process.env.GITHUB_RUN_ID,generationCommit:process.env.GITHUB_SHA,artifactSource:'Generated development asset; candidate physics clips embedded offline and subject to integrated browser verification; formal placement prohibited.'})}
if(changed){
 p.sourceNote='Actual skinned P245/R53 merged development GLB; original source clips preserved. Six physics motions explicitly registered from embedded original or offline authored DEV2 candidate keyframes, test-only; manual visual/rights/physical device review pending.';
 write(profilePath,p);write(registryPath,r);
 const old=load(auditPath),audit=auditRegisteredMotions(p,a);
 old.status='candidate-audit-not-glb-verified';old.rows=audit.rows;old.issues=audit.issues;old.actionCount=audit.rows.length;
 old.missingMasterCount=audit.rows.filter(x=>x.status==='missing-master').length;old.clipMismatchCount=audit.rows.filter(x=>x.status==='clip-mismatch').length;old.unverifiedCandidateCount=audit.rows.filter(x=>x.status==='candidate-unverified-glb').length;old.eventOnlyCount=audit.rows.filter(x=>x.status==='event-only').length;old.verifiedGlbClipCount=0;
 old.missingMotionDisposition=old.missingMotionDisposition.filter(x=>audit.rows.some(y=>y.role===x.role&&y.status==='missing-master'));
 old.auditPolicy.missingRoles=audit.rows.filter(x=>x.status==='missing-master').map(x=>x.role);
 old.auditPolicy.rules[0]='Use exact embedded clips; offline authored DEV2 motion candidates remain test-only, never assumed source-original or promoted to formal placement.';
 write(auditPath,old);
}
console.log('P245_PHYSICS_REGISTRATION_STAGED',JSON.stringify({changed,modelSha256:sha256,blobSha,physicalClips:report.rows.map(x=>x.name)}));
