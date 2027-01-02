// Candidate preview only. Never writes placements or bypasses saved-2D approval.
const assert=(ok,msg)=>{if(!ok)throw Error('Registered biome: '+msg)};
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h};
const rand=seed=>{let state=seed>>>0;return()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)};
export function deriveRegisteredBiomeCandidates(savedMap,registry,{densityPerCell=3}={}){
 assert(Number.isSafeInteger(savedMap?.revision)&&savedMap.revision>0,'saved revision required');
 assert(registry?.status==='test-only'&&registry.formalPlacementAllowed===false&&registry.sourceOfTruth==='persisted-2d-stage-map','isolated candidate registry required');
 assert(Number.isSafeInteger(densityPerCell)&&densityPerCell>=0&&densityPerCell<=12,'invalid density');
 assert(Array.isArray(savedMap.cells)&&Array.isArray(registry.biomePatterns),'invalid saved cells or patterns');
 const registered=new Set(registry.modelAssets.map(a=>a.id));
 assert(Array.isArray(registry.existingRegisteredMasterIds),'existing master registry required');
 const knownLegacy=new Set(registry.existingRegisteredMasterIds);
 assert(registry.existingRegisteredMasterIds.every(id=>typeof id==='string'&&id.length>0),'invalid registered master ID');
 const out=[];
 for(const cell of savedMap.cells){
  const pattern=registry.biomePatterns.find(p=>p.surfaceMasterIds.includes(cell.surfaceMasterId));
  if(!pattern)continue;
  assert(Number.isSafeInteger(cell.x)&&Number.isSafeInteger(cell.z),'invalid cell coordinate');
  assert(pattern.objects.length>0&&pattern.objects.every(o=>(registered.has(o.masterId)||knownLegacy.has(o.masterId))&&Number.isFinite(o.weight)&&o.weight>0),'unregistered object or invalid weight');
  const total=pattern.objects.reduce((s,o)=>s+o.weight,0),rng=rand(hash([savedMap.revision,cell.x,cell.z,pattern.id].join(':')));
  for(let i=0;i<densityPerCell;i++){
   let threshold=rng()*total,selected=pattern.objects.at(-1);
   for(const o of pattern.objects){threshold-=o.weight;if(threshold<=0){selected=o;break}}
   const tiers=selected.scaleTiers??[1];assert(Array.isArray(tiers)&&tiers.length>0&&tiers.length<=8&&tiers.every(v=>Number.isFinite(v)&&v>0&&v<=40),'invalid scale tiers');
   const scale=tiers[Math.floor(rng()*tiers.length)];
   out.push({candidateId:pattern.id+':'+cell.x+':'+cell.z+':'+i,patternId:pattern.id,masterId:selected.masterId,x:cell.x+rng(),z:cell.z+rng(),scale,sourceRevision:savedMap.revision,status:'preview-only',formalPlacementAllowed:false});
  }
 }
 return out;
}
