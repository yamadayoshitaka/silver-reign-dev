// Candidate preview only. Never writes placements or bypasses saved-2D approval.
const assert=(ok,msg)=>{if(!ok)throw Error('Registered biome: '+msg)};
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h};
const rand=seed=>{let state=seed>>>0;return()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)};
export function deriveRegisteredBiomeCandidates(savedMap,registry,{densityPerCell=3}={}){
 assert(Number.isSafeInteger(savedMap?.revision)&&savedMap.revision>0,'saved revision required');
 assert(registry?.status==='test-only'&&registry.formalPlacementAllowed===false&&registry.sourceOfTruth==='persisted-2d-stage-map','isolated candidate registry required');
 assert(Number.isSafeInteger(densityPerCell)&&densityPerCell>=0&&densityPerCell<=12,'invalid density');
 assert(Array.isArray(savedMap.cells)&&Array.isArray(registry.biomePatterns),'invalid saved cells or patterns');
 const patternsBySurface=new Map();
 for(const p of registry.biomePatterns){
  assert(typeof p.id==='string'&&Array.isArray(p.surfaceMasterIds),'invalid biome master');
  for(const surface of p.surfaceMasterIds){assert(typeof surface==='string'&&surface.length>0&&!patternsBySurface.has(surface),'duplicate or invalid surface master');patternsBySurface.set(surface,p)}
 }
 assert(Array.isArray(registry.modelAssets),'registered model assets required');
 const registered=new Set(registry.modelAssets.map(a=>a.id));
 const existingIds=registry.existingRegisteredMasterIds??[];
 assert(Array.isArray(existingIds)&&existingIds.every(id=>typeof id==='string'&&id.length>0),'invalid registered master IDs');
 const knownLegacy=new Set(existingIds);
 // Index validated LOD0 variants once; avoid scanning 160 GLB masters per instance.
 const variantsByMaster=new Map();
 for(const asset of registry.modelAssets){
  if(asset.variantOf&&asset.lod===0&&asset.qualityStatus==='test-only'&&asset.formalPlacementAllowed===false){
   if(!variantsByMaster.has(asset.variantOf))variantsByMaster.set(asset.variantOf,[]);
   variantsByMaster.get(asset.variantOf).push(asset.id);
  }
 }
 for(const ids of variantsByMaster.values())ids.sort();
 const out=[];
 const seenCells=new Set();
 const savedCellsByPosition=new Map();
 for(const cell of savedMap.cells){assert(Number.isSafeInteger(cell?.x)&&Number.isSafeInteger(cell?.z),'invalid cell coordinate');const key=cell.x+':'+cell.z;assert(!savedCellsByPosition.has(key),'duplicate saved cell');savedCellsByPosition.set(key,cell)}
 const exclusions=new Set(registry.placementExclusions?.surfaceMasterIds??[]);
 assert([...exclusions].every(id=>typeof id==='string'&&id.length>0),'invalid exclusion master');
 const maximumSlope=registry.placementExclusions?.maxSlopeDegrees??45;
 assert(Number.isFinite(maximumSlope)&&maximumSlope>=0&&maximumSlope<=90,'invalid slope threshold');
 const maxCandidates=registry.previewRenderPolicy?.maxCandidates??120000;
 assert(Number.isSafeInteger(maxCandidates)&&maxCandidates>=0&&maxCandidates<=1000000,'invalid candidate budget');
 for(const cell of savedMap.cells){
  assert(Number.isSafeInteger(cell.x)&&Number.isSafeInteger(cell.z),'invalid cell coordinate');
  const cellKey=cell.x+':'+cell.z;
  assert(!seenCells.has(cellKey),'duplicate saved cell');seenCells.add(cellKey);
  if(exclusions.has(cell.surfaceMasterId)||cell.placementBlocked===true)continue;
  if(cell.slopeDegrees!==undefined){assert(Number.isFinite(cell.slopeDegrees)&&cell.slopeDegrees>=0&&cell.slopeDegrees<=90,'invalid saved slope');if(cell.slopeDegrees>maximumSlope)continue}
  // Unmeasured slopes cannot pass the eventual formal placement gate. Preview only.
  const pattern=patternsBySurface.get(cell.surfaceMasterId);
  if(!pattern)continue;
  assert(Array.isArray(pattern.objects)&&pattern.objects.length>0&&pattern.objects.every(o=>(registered.has(o.masterId)||knownLegacy.has(o.masterId))&&Number.isFinite(o.weight)&&o.weight>0),'unregistered object or invalid weight');
  // Unchanged saved 2D cells keep their candidate placements across revision bumps.
  const total=pattern.objects.reduce((s,o)=>s+o.weight,0),rng=rand(hash([cell.x,cell.z,cell.surfaceMasterId,pattern.id].join(':')));
  const density=pattern.densityPerCell??densityPerCell;
  assert(Number.isSafeInteger(density)&&density>=0&&density<=12,'invalid biome density');
  assert(out.length+density<=maxCandidates,'candidate budget exceeded');
  for(let i=0;i<density;i++){
   let threshold=rng()*total,selected=pattern.objects.at(-1);
   for(const o of pattern.objects){threshold-=o.weight;if(threshold<=0){selected=o;break}}
   const placement=pattern.placement??{};
   const tiers=selected.scaleTiers??[1];assert(Array.isArray(tiers)&&tiers.length>0&&tiers.length<=8&&tiers.every(v=>Number.isFinite(v)&&v>0&&v<=40),'invalid scale tiers');
   const scale=tiers[Math.floor(rng()*tiers.length)];
   const inset=placement.cellEdgeInset??0.08;
   assert(Number.isFinite(inset)&&inset>=0&&inset<0.5,'invalid cell edge inset');
   const scaleVariation=placement.scaleJitter??0;
   assert(Number.isFinite(scaleVariation)&&scaleVariation>=0&&scaleVariation<=0.5,'invalid scale jitter');
   const finalScale=scale*(1+(rng()*2-1)*scaleVariation);
   const yawRadians=rng()*Math.PI*2;
   let x=cell.x+inset+rng()*(1-2*inset),z=cell.z+inset+rng()*(1-2*inset);
   const shoreInset=registry.previewRenderPolicy?.waterRoadEdgeInsetFraction??0;
   assert(Number.isFinite(shoreInset)&&shoreInset>=0&&shoreInset<.5,'invalid water/road edge inset');
   if(shoreInset>0){const blocked=(dx,dz)=>{const n=savedCellsByPosition.get((cell.x+dx)+':'+(cell.z+dz));return n&&(exclusions.has(n.surfaceMasterId)||n.placementBlocked===true)};
    if(blocked(-1,0))x=Math.max(x,cell.x+shoreInset);
    if(blocked(1,0))x=Math.min(x,cell.x+1-shoreInset);
    if(blocked(0,-1))z=Math.max(z,cell.z+shoreInset);
    if(blocked(0,1))z=Math.min(z,cell.z+1-shoreInset);
   }
   // Select only variants explicitly present in the registered asset master.
   // Cycle deterministically and avoid adjacent repeated variants where possible.
   const variantIds=variantsByMaster.get(selected.masterId)??[];
   let resolvedMasterId=selected.masterId;
   if(variantIds.length){const offset=((hash(pattern.id+':'+selected.masterId)%variantIds.length)+cell.x+3*cell.z+variantIds.length*100000)%variantIds.length;resolvedMasterId=variantIds[(offset+i)%variantIds.length]}
   out.push({candidateId:pattern.id+':'+cell.x+':'+cell.z+':'+i,patternId:pattern.id,masterId:resolvedMasterId,variantOf:resolvedMasterId===selected.masterId?null:selected.masterId,x,z,scale:finalScale,yawRadians,sourceRevision:savedMap.revision,sourceSurfaceMasterId:cell.surfaceMasterId,slopeReviewRequired:cell.slopeDegrees===undefined,status:'preview-only',formalPlacementAllowed:false});
  }
 }
 return out;
}
