// Test-only registry overlay. Generated GLBs must exist at their verified paths.
export function mergeLayer3CandidateMasters(registry,generated){
 if(registry?.status!=='test-only'||registry.formalPlacementAllowed!==false)throw Error('Preview registry required');
 if(generated?.status!=='test-only'||generated.formalPlacementAllowed!==false||!Array.isArray(generated.modelAssets))throw Error('Unapproved generated registry');
 const assets=[...(registry.modelAssets??[])],ids=new Set(assets.map(a=>a.id));
 for(const a of generated.modelAssets){
  if(typeof a.id!=='string'||!/^[A-Z0-9_]+_V(0[1-9]|10)_LOD[01]_CANDIDATE$/.test(a.id)||typeof a.variantOf!=='string'||a.qualityStatus!=='test-only'||a.formalPlacementAllowed!==false||!a.path?.endsWith('.glb')||!/^[a-f0-9]{40}$/.test(a.gitBlobSha)||!Number.isSafeInteger(a.bytes)||a.bytes<100||!Number.isSafeInteger(a.triangleCount)||a.triangleCount<1||a.triangleCount>400)throw Error('Invalid generated candidate master: '+a.id);
  if(ids.has(a.id))throw Error('Duplicate candidate master: '+a.id);
  ids.add(a.id);assets.push(a);
 }
 return {...registry,modelAssets:assets,generatedCandidateCount:generated.modelAssets.length,formalPlacementAllowed:false};
}
