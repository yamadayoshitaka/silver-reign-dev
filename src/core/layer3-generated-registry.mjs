// Test-only registry overlay. Generated GLBs must exist at their verified paths.
export function mergeLayer3CandidateMasters(registry,generated){
 if(registry?.status!=='test-only'||registry.formalPlacementAllowed!==false)throw Error('Preview registry required');
 if(generated?.status!=='test-only'||generated.formalPlacementAllowed!==false||generated.sourceOfTruth!=='persisted-2d-stage-map'||!Array.isArray(generated.modelAssets))throw Error('Unapproved generated registry');
 const assets=[...(registry.modelAssets??[])],ids=new Set(assets.map(a=>a.id));
 const aliases={CACTUS:'ERD_DESERT_CACTUS_LOW_V1',PALM:'ERD_COAST_PALM_LOW_V1',ROCK:'ERD_FIELD_ROCK_INSTANCED_V1',SHRUB:'ERD_LOW_SHRUB_INSTANCED_V1',GRASS:'ERD_GRASS_TUFT_INSTANCED_V1',FLOWER:'ERD_WILDFLOWER_INSTANCED_V1',BROADLEAF:'ERD_BROADLEAF_V01_LOD0_CANDIDATE',CONIFER:'ERD_CONIFER_V01_LOD0_CANDIDATE'};
 const patternMasters=new Set((registry.biomePatterns??[]).flatMap(p=>(p.objects??[]).map(o=>o.masterId)));
 // Each approved preview pattern selects a legacy master; all ten generated\n // LOD0 variants must share that parent so deterministic placement can use them.\n const reverse=new Map(Object.entries(aliases));
 const seenVariants=new Set();
 const triangleBudgets=new Map();
 for(let a of generated.modelAssets){
  if(typeof a.id!=='string'||!/^[A-Z0-9_]+_V(0[1-9]|10)_LOD[01]_CANDIDATE$/.test(a.id)||typeof a.variantOf!=='string'||a.qualityStatus!=='test-only'||a.formalPlacementAllowed!==false||a.path!=='assets/generated/layer3-candidates/'+a.id+'.glb'||!/^[a-f0-9]{40}$/.test(a.gitBlobSha)||!Number.isSafeInteger(a.bytes)||a.bytes<100||!Number.isSafeInteger(a.triangleCount)||a.triangleCount<1||a.triangleCount>(a.lod===1?200:400)||a.bytes>262144)throw Error('Invalid generated candidate master: '+a.id);
  if(ids.has(a.id))throw Error('Duplicate candidate master: '+a.id);
  const match=/^ERD_([A-Z]+)_V(0[1-9]|10)_LOD([01])_CANDIDATE$/.exec(a.id);
  if(!match||Number(match[2])!==a.variant||Number(match[3])!==a.lod)throw Error('Candidate ID metadata mismatch: '+a.id);
  const legacy=reverse.get(match[1]);
  if(a.lod===0&&legacy&&(patternMasters.has(legacy)||match[1]==='BROADLEAF'||match[1]==='CONIFER')){
   a={...a,variantOf:legacy};
  }
  if(seenVariants.has(a.id))throw Error('Duplicate variant: '+a.id);
  seenVariants.add(a.id);triangleBudgets.set(a.id,a.triangleCount);ids.add(a.id);assets.push(a);
 }
 const kinds=['BROADLEAF','CONIFER','PALM','CACTUS','ROCK','SHRUB','GRASS','FLOWER'];
 for(const kind of kinds)for(let v=1;v<=10;v++)for(let lod=0;lod<=1;lod++){
  const id='ERD_'+kind+'_V'+String(v).padStart(2,'0')+'_LOD'+lod+'_CANDIDATE';
  if(!seenVariants.has(id))throw Error('Missing generated variant: '+id);
  if(lod===1&&triangleBudgets.get(id)>triangleBudgets.get(id.replace('_LOD1_','_LOD0_')))throw Error('LOD1 triangle count exceeds LOD0: '+id);
 }
 if(seenVariants.size!==160)throw Error('Expected exactly 160 generated masters');
 // Add tree families only to the forest biome, never to roads, water or other surfaces.
 // This is an opt-in preview overlay; the persisted 2D map and approved masters remain untouched.
 const biomePatterns=(registry.biomePatterns??[]).map(pattern=>{
  if(!pattern.surfaceMasterIds?.some(id=>id==='forest'||id==='forest_floor'))return pattern;
  const trees=[
   {masterId:aliases.BROADLEAF,weight:.22,scaleTiers:[.65,.9,1.15]},
   {masterId:aliases.CONIFER,weight:.18,scaleTiers:[.7,1,1.2]}
  ];
  return {...pattern,objects:[...pattern.objects,...trees]};
 });
 return {...registry,modelAssets:assets,biomePatterns,generatedCandidateCount:160,formalPlacementAllowed:false};
}
