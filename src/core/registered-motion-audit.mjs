// Static master reference audit. Candidate clip declarations are not GLB verification.
export function auditRegisteredMotions(character,actor){
 const declared=new Map(),issues=[],actionIds=new Set();
 for(const motion of character?.motionMasters??[]){
  if(!motion?.id||!motion?.clipName||declared.has(motion.id))issues.push({motionId:motion?.id??null,reason:'invalid-or-duplicate-master'});
  else declared.set(motion.id,motion);
 }
 const rows=[];
 for(const action of actor?.actions??[]){
  if(!action?.actionId||actionIds.has(action.actionId))issues.push({actionId:action?.actionId??null,reason:'invalid-or-duplicate-action'});
  else actionIds.add(action.actionId);
  if(!action){rows.push({role:null,actionId:null,status:'invalid-action',motionId:null,clipName:null});continue;}
  if(action.transitionOnly){rows.push({role:action.role,actionId:action.actionId,status:'event-only',motionId:null,clipName:null});continue;}
  const motion=declared.get(action.requestedMotionId);
  const status=!motion?'missing-master':motion.clipName!==action.clipName?'clip-mismatch':'candidate-unverified-glb';
  if(status!=='candidate-unverified-glb')issues.push({role:action.role,motionId:action.requestedMotionId,reason:status});
  rows.push({role:action.role,actionId:action.actionId,motionId:action.requestedMotionId,clipName:action.clipName,status});
 }
 return {modelId:character?.modelAsset?.id??null,modelPath:character?.modelAsset?.assetPath??null,sourceCommit:actor?.sourceCommit??null,rows,issues,verifiedGlbClipCount:0,formalPlacementAllowed:false};
}
