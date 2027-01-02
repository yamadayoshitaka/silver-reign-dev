import {resolveTestProp} from './registered-test-props.mjs';
// Resolve a saved test map ONLY through registered masters and asset references.
import {sampleTerrainHeight} from './terrain-layer1.mjs';
const need=(ok,s)=>{if(!ok)throw Error('登録済み3D: '+s)};
const parse=(r,field='sourceDefinition')=>{try{return JSON.parse(r[field])}catch{throw Error('定義JSON不正: '+(r.objectId??r.instanceId??r.materialId??r.baseId))}};
const point=(p)=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
export function planRegisteredDev2Scene({store,catalog,revision,focus}){
 need(catalog?.runtimeRegistered&&revision?.state==='saved'&&revision.scopeId===catalog.continentId,'保存済み大陸リビジョンが必要');
 const scope=revision.scopeId,registered=store.find('map-revision',revision.revisionId);
 need(registered&&JSON.stringify(registered)===JSON.stringify(revision),'未保存のリビジョン');
 const objects=new Map(store.list('object').map(x=>[x.objectId,x])),materials=new Map(store.list('material').map(x=>[x.materialId,x])),assets=new Map(store.list('asset').map(x=>[x.assetId,x])),bases=new Map(store.list('base').map(x=>[x.baseId,x]));
 const asset=id=>{const a=assets.get(id);need(a?.path&&a.hash&&/^(assets|data)\/[^\\]+$/.test(a.path)&&!a.path.split('/').some(x=>x==='.'||x==='..'),'アセット未登録: '+id);return a};
 const object=id=>{const o=objects.get(id);need(o?.renderStatus==='test-ready'&&o.environment==='test','表示未許可: '+id);return o};
 const material=id=>{const m=materials.get(id);need(m,'材質未登録: '+id);const d=parse(m);
  need(d.maps&&['baseColor','normal','roughness'].every(k=>m.pbrAssetIds?.includes(d.maps[k])),'PBR参照不足: '+id);
  return {id,profile:d.profile,paths:Object.fromEntries(Object.entries(d.maps).map(([k,v])=>[k,asset(v).path]))};
 };
 const geometry=catalog.geometry,size=geometry.sectorSizeMeters,collider={type:'heightfield',...catalog.imported.heightfield};
 const cells=new Map(),surfaces=new Map(),vegetation=[],roads=[],props=[],seen=new Set();
 const key=(p)=>Math.floor((p.position[0]-geometry.originX)/size)+','+Math.floor((p.position[2]-geometry.originZ)/size);
 const layers=revision.snapshot;
 need(Array.isArray(layers),'2D配置なし');
 for(const p of layers){
  need(!seen.has(p.instanceId)&&p.scopeId===scope&&p.scopeKind==='continent'&&p.position?.length===3&&p.position.every(Number.isFinite),'配置ID・座標不正');seen.add(p.instanceId);
  if(p.layer!==1)continue;
  const b=bases.get(p.masterId);need(p.masterKind==='base'&&b,'ベース未登録 '+p.masterId);asset(b.assetId);const def=parse(b);
  need(def.kind==='heightfield'&&def.coordinateSystem===geometry.coordinateSystem,'ベース形状未対応');
  const k=key(p),[sx,sz]=k.split(',').map(Number);
  need(sx>=0&&sx<geometry.columns&&sz>=0&&sz<geometry.rows&&!cells.has(k)&&p.position[0]===geometry.originX+sx*size&&p.position[2]===geometry.originZ+sz*size&&p.position[1]===0,'共有地形の座標・重複不正 '+k);
  cells.set(k,{key:k,sx,sz,baseId:b.baseId,instanceId:p.instanceId,debugMaterial:def.debugMaterial});
 }
 for(const p of layers){
  if(p.layer===1)continue;
  const o=object(p.masterId),def=parse(o),d=p.conditions?parse(p,'conditions'):{};
  if(def.kind==='road-network'){
   need(p.layer===3&&Array.isArray(d.centerline)&&d.centerline.length>=2&&d.centerline.every(point)&&d.widthM>0&&d.guardrailPitchM>0,'街道定義不正');
   need(Number.isFinite(d.widthM)&&Number.isFinite(d.guardrailPitchM)&&d.centerline.every(v=>Number.isFinite(v.x)&&Number.isFinite(v.z)),'街道寸法不正');
   need(d.centerline.slice(1).every((v,i)=>Math.hypot(v.x-d.centerline[i].x,v.z-d.centerline[i].z)>0),'街道中心線にゼロ長区間');
   const roadGeometry=catalog.renderPolicy?.roadGeometry;
   if(roadGeometry){
    need(Number.isFinite(roadGeometry.segmentLengthMeters)&&roadGeometry.segmentLengthMeters>0&&Number.isSafeInteger(roadGeometry.maxSegmentsPerCenterlineEdge)&&roadGeometry.maxSegmentsPerCenterlineEdge>0,'街道分割マスタ不正');
    need(d.centerline.slice(1).every((v,i)=>Math.hypot(v.x-d.centerline[i].x,v.z-d.centerline[i].z)<=roadGeometry.segmentLengthMeters*roadGeometry.maxSegmentsPerCenterlineEdge),'街道分割上限超過');
   }
   const rail=object(d.guardrailAssetId);need(o.parts?.includes(rail.objectId)&&rail.geometryRef,'街道ASSY参照不正');
   const railDefinition=parse(rail),levels=['near','mid','far'];
   need(Array.isArray(rail.lodAssetIds)&&rail.lodAssetIds.length===3&&new Set(rail.lodAssetIds).size===3&&rail.lodAssetIds[2]===rail.geometryRef,'街道LOD参照不足: '+rail.objectId);
   const railLods=levels.map((level,i)=>{const a=asset(rail.lodAssetIds[i]),source=railDefinition.lodModels?.[level];need(typeof source==='string'&&a.path.endsWith('/'+source.replace(/^dev2-modules\/objects\//,''))&&a.path.endsWith('.glb'),'街道LOD実体不正: '+rail.objectId+'/'+level);return {level,assetId:a.assetId,path:a.path,hash:a.hash}});
   const origin=d.centerline[0],dx=p.position[0]-origin.x,dz=p.position[2]-origin.z;
   const line=d.centerline.map(v=>({x:v.x+dx,z:v.z+dz}));
   need(line.every(v=>cells.has(Math.floor((v.x-geometry.originX)/size)+','+Math.floor((v.z-geometry.originZ)/size))),'街道の接続ベースなし');
   roads.push({id:p.instanceId,centerline:line,width:d.widthM,pitch:d.guardrailPitchM,material:material(o.materialMasterId),railPath:railLods[2].path,railLods,railMasterId:rail.objectId,railDefinition,railPitch:railDefinition.designPitchM});continue;
  }
  const k=key(p);need(cells.has(k),'配置先ベースなし '+p.instanceId);
  if(p.layer===2){
   need(o.materialMasterId&&(!d.face||d.face==='top')&&!surfaces.has(k),'第2層の面・重複不正');
   surfaces.set(k,material(o.materialMasterId)); continue;
  }
  if(p.layer===3){
   if(def.kind==='registered-test-prop'){props.push(resolveTestProp({definition:def,object:o,asset,placement:p,cell:cells.get(k),master:catalog.testProps,collider,sampleHeight:sampleTerrainHeight}));continue}
   const count=d.countCandidates??1,region=d.placementRegionUV??[0,0,1,1],seed=d.seed??0;
   need(Number.isInteger(count)&&count>0&&count<=10000&&Number.isInteger(seed)&&region.length===4&&region.every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&region[0]<=region[2]&&region[1]<=region[3],'第3層配置条件不正 '+p.instanceId);
   const source=def.components??[{assetId:o.objectId,weight:1}];
   need(source.length&&source.every(c=>Number.isFinite(c.weight)&&c.weight>0&&(!def.components||o.parts?.includes(c.assetId))),'ASSY構成不正');
   const total=source.reduce((a,b)=>a+b.weight,0);let done=0,cumulative=0;
   source.forEach((c,i)=>{cumulative+=c.weight;const next=i===source.length-1?count:Math.round(count*cumulative/total);
    const master=object(c.assetId),recipe=parse(master);need(recipe.renderProfile?.startsWith('crossed_alpha_')||recipe.renderProfile==='lowpoly_rock_instanced_v1','第3層未対応レシピ '+c.assetId);
    if(recipe.renderProfile==='lowpoly_rock_instanced_v1'){
     const g=asset(master.geometryRef);need(g.path.endsWith('.glb'),'registered rock GLB missing');recipe.registeredGlb={assetId:g.assetId,path:g.path,hash:g.hash};
    }
    if(next>done)vegetation.push({id:p.instanceId,masterId:master.objectId,componentIndex:i,recipe,cell:cells.get(k),count:next-done,region,seed:(seed+i)>>>0,slopeLimit:d.slopeLimitDeg??40,scale:p.scale[0],rotation:p.rotation[1]});done=next;
   });
   continue;
  }
  need(false,'未対応レイヤー '+p.layer);
 }
 const center=focus??catalog.imported.spawn;need(point(center),'カメラ位置不正');
 need(Number.isFinite(catalog.renderPolicy?.detailRadiusMeters)&&catalog.renderPolicy.detailRadiusMeters>0&&Number.isInteger(catalog.renderPolicy?.maxVegetationInstances)&&catalog.renderPolicy.maxVegetationInstances>0,'詳細描画の半径・配置上限不正');
 validateRegisteredRailLodPolicy(catalog.renderPolicy.guardrailLod);
 const sample=(x,z)=>sampleTerrainHeight(collider,x,z);
 return {scopeId:scope,revisionId:revision.revisionId,cells:[...cells.values()],surfaces,vegetation,roads,props,materialIds:[...materials.keys()],geometry,collider,seaLevel:catalog.imported.seaLevelMeters,focus:{x:center.x,z:center.z,y:sample(center.x,center.z)},policy:catalog.renderPolicy,
  counts:{bases:cells.size,surfaces:surfaces.size,layer3:layers.filter(p=>p.layer===3).length-roads.length,roads:roads.length,registered:layers.length}};
}
export function segmentDistance(x,z,a,b){
 const dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz,t=len?Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/len)):0;
 return Math.hypot(x-(a.x+dx*t),z-(a.z+dz*t));
}
export function generateDetailInstances(plan){
 const {focus,policy,geometry,vegetation,roads,collider,seaLevel}=plan;
 const size=geometry.sectorSizeMeters,originX=geometry.originX??0,originZ=geometry.originZ??0,dist=(x,z)=>Math.hypot(x-focus.x,z-focus.z),radius=policy.detailRadiusMeters;
 if(!Number.isFinite(size)||size<=0||![originX,originZ,focus.x,focus.z,radius,policy.roadClearanceMarginMeters,policy.maxVegetationInstances].every(Number.isFinite)||radius<=0||policy.roadClearanceMarginMeters<0||!Number.isSafeInteger(policy.maxVegetationInstances)||policy.maxVegetationInstances<=0||!Number.isFinite(collider?.cellSizeMeters)||collider.cellSizeMeters<=0)throw Error('Invalid saved detail geometry or budget');
 const h=(x,z)=>sampleTerrainHeight(collider,x,z);
 const segments=roads.flatMap(r=>r.centerline.slice(1).map((b,i)=>({a:r.centerline[i],b,width:r.width,id:r.id}))).filter(s=>segmentDistance(focus.x,focus.z,s.a,s.b)<=radius+size+s.width/2+policy.roadClearanceMarginMeters);
 const biomePolicy=policy.vegetationBiomePolicy;
 const surfacePolicy=policy.vegetationSurfacePolicy;
 if(surfacePolicy&&(!surfacePolicy.allowedSurfaceIdsByMasterId||typeof surfacePolicy.allowedSurfaceIdsByMasterId!=='object'||Array.isArray(surfacePolicy.allowedSurfaceIdsByMasterId)))throw Error('Invalid registered vegetation surface policy');
 if(biomePolicy){
  if(!biomePolicy.cellBiomes||typeof biomePolicy.cellBiomes!=='object'||Array.isArray(biomePolicy.cellBiomes)||!biomePolicy.allowedBiomesByMasterId||typeof biomePolicy.allowedBiomesByMasterId!=='object'||Array.isArray(biomePolicy.allowedBiomesByMasterId))throw Error('Invalid registered vegetation biome policy');
 }
 const entries=new Map();let count=0,skipped=0;
 // A conservative per-cell road index avoids scanning every road for every foliage instance.
 // The half-diagonal bound guarantees no candidate inside the cell loses a road exclusion.
 const roadSegmentsByCell=new Map(),halfDiagonal=size*Math.SQRT2/2;
 // Allocate the finite GPU instance budget to the nearest saved cells first.
 // This prevents distant forest entries from exhausting the cap before nearby grass.
 const orderedVegetation=[...vegetation].sort((a,b)=>{
  const distanceToCell=v=>{
   const minX=originX+v.cell.sx*size,maxX=minX+size,minZ=originZ+v.cell.sz*size,maxZ=minZ+size;
   return Math.hypot(Math.max(minX-focus.x,0,focus.x-maxX),Math.max(minZ-focus.z,0,focus.z-maxZ));
  };
  return distanceToCell(a)-distanceToCell(b)||String(a.id).localeCompare(String(b.id))||a.componentIndex-b.componentIndex;
 });
 for(const v of orderedVegetation){
  // Use saved L2 surface masters as the biome source of truth; never infer a region from coordinates.
  if(surfacePolicy){
   const surface=plan.surfaces.get(v.cell.sx+','+v.cell.sz);
   const allowed=surfacePolicy.allowedSurfaceIdsByMasterId[v.masterId];
   if(!surface||!Array.isArray(allowed)||!allowed.includes(surface.id))continue;
  }
  // Biome eligibility is data-driven; unknown cells fail closed when a biome policy is registered.
  const biomePolicy=policy.vegetationBiomePolicy;
  if(biomePolicy){
   const cellKey=v.cell.sx+','+v.cell.sz;
   const biome=biomePolicy.cellBiomes?.[cellKey];
   const allowed=biomePolicy.allowedBiomesByMasterId?.[v.masterId];
   if(typeof biome!=='string'||!Array.isArray(allowed)||!allowed.includes(biome))continue;
  }
  const {sx,sz}=v.cell,nearX=Math.max(originX+sx*size,Math.min(focus.x,originX+(sx+1)*size)),nearZ=Math.max(originZ+sz*size,Math.min(focus.z,originZ+(sz+1)*size));
  if(dist(nearX,nearZ)>radius)continue;
  const cellKey=sx+','+sz;
  if(!roadSegmentsByCell.has(cellKey)){
   const cx=originX+(sx+.5)*size,cz=originZ+(sz+.5)*size;
   roadSegmentsByCell.set(cellKey,segments.filter(s=>segmentDistance(cx,cz,s.a,s.b)<=halfDiagonal+s.width/2+policy.roadClearanceMarginMeters));
  }
  const localRoadSegments=roadSegmentsByCell.get(cellKey);
  let seed=v.seed;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const distribution=policy.vegetationDistributionByMasterId?.[v.masterId]??{},r=v.region;
  const clustered=distribution.mode==='clustered';
  const minClusters=distribution.minClusters??3,maxClusters=distribution.maxClusters??8,candidatesPerCluster=distribution.candidatesPerCluster??22,clusterRadius=distribution.clusterRadiusUV??.115,centerInset=distribution.clusterCenterInsetUV??.12,scaleMin=distribution.scaleMin??1,scaleMax=distribution.scaleMax??1;
  if(!['clustered','uniform'].includes(distribution.mode??'uniform')||![minClusters,maxClusters,candidatesPerCluster].every(n=>Number.isSafeInteger(n)&&n>0)||maxClusters<minClusters||!Number.isFinite(clusterRadius)||clusterRadius<0||clusterRadius>1||![centerInset,scaleMin,scaleMax].every(Number.isFinite)||centerInset<0||centerInset>=.5||scaleMin<=0||scaleMax<scaleMin)throw Error('Invalid registered vegetation distribution master');
  const groves=clustered?Array.from({length:Math.max(minClusters,Math.min(maxClusters,Math.ceil(v.count/candidatesPerCluster)))},()=>[r[0]+(r[2]-r[0])*(centerInset+(1-2*centerInset)*random()),r[1]+(r[3]-r[1])*(centerInset+(1-2*centerInset)*random())]):[];
  // Size tiers are authored per master; keep the saved 2D placement authoritative.
  // Weighted tiers permit pebbles and boulders to share a registered GLB without
  // adding a dedicated mesh or per-instance draw call for each size.
  const sizeTiers=distribution.sizeTiers??null;
  if(sizeTiers&&(!Array.isArray(sizeTiers)||sizeTiers.length<1||sizeTiers.length>8||sizeTiers.some(t=>!Number.isFinite(t.scale)||t.scale<=0||t.scale>40||!Number.isFinite(t.weight)||t.weight<=0||t.weight>100)))throw Error('Invalid registered vegetation size tiers');
  const tierWeight=sizeTiers?.reduce((n,t)=>n+t.weight,0)??0;
  const chooseTier=()=>{if(!sizeTiers)return 1;let n=random()*tierWeight;for(const tier of sizeTiers){n-=tier.weight;if(n<=0)return tier.scale}return sizeTiers[sizeTiers.length-1].scale};
  const density=policy.detailDensityMultiplier??1;
  if(!Number.isFinite(density)||density<1||density>3)throw Error('Invalid registered detail density multiplier');
  const candidateCount=Math.min(10000,Math.round(v.count*density));
  for(let i=0;i<candidateCount;i++){
   let u,t;
   if(groves.length){const g=groves[i%groves.length],a=random()*Math.PI*2,radius=Math.sqrt(random())*clusterRadius;u=Math.max(r[0],Math.min(r[2],g[0]+Math.cos(a)*radius));t=Math.max(r[1],Math.min(r[3],g[1]+Math.sin(a)*radius))}
   else{u=r[0]+(r[2]-r[0])*random();t=r[1]+(r[3]-r[1])*random()}
   const x=originX+(sx+u)*size,z=originZ+(sz+t)*size, y=h(x,z),scale=v.scale*(scaleMin+(scaleMax-scaleMin)*random())*chooseTier(),rotation=v.rotation+random()*Math.PI*2;
   if(y===null||y<=seaLevel||dist(x,z)>radius||localRoadSegments.some(s=>segmentDistance(x,z,s.a,s.b)<s.width/2+policy.roadClearanceMarginMeters))continue;
   const probeStep=Math.min(1,collider.cellSizeMeters/2),probes=[h(x+probeStep,z),h(x-probeStep,z),h(x,z+probeStep),h(x,z-probeStep)];if(probes.some(p=>p===null)||Math.atan(Math.hypot((probes[0]-probes[1])/(2*probeStep),(probes[2]-probes[3])/(2*probeStep)))*180/Math.PI>v.slopeLimit)continue;
   if(count>=policy.maxVegetationInstances){skipped++;continue}
   if(!entries.has(v.masterId))entries.set(v.masterId,{recipe:v.recipe,instances:[]});
   const variant=v.recipe.visualVariants?.[i%v.recipe.visualVariants.length];entries.get(v.masterId).instances.push({x,y,z,scale:scale*(variant?.scale??1),rotation:rotation+(variant?.rotationY??0),color:variant?.color??'#ffffff',baseId:v.cell.baseId,baseInstanceId:v.cell.instanceId,placementId:v.id,childIndex:JSON.stringify([v.componentIndex,i]),masterId:v.masterId});count++;
  }
 }
 // Explicit test props are not randomized or density-multiplied.
 for(const {recipe,instance} of plan.props??[]){
  if(dist(instance.x,instance.z)>radius)continue;
  if(!entries.has(instance.masterId))entries.set(instance.masterId,{recipe,instances:[]});
  entries.get(instance.masterId).instances.push(instance);count++;
 }
 return {entries,count,skipped};
}

/** Prefetch the next registered terrain tile from the exact saved scene plan. */
export function prefetchRegisteredSceneRegion(plan,{x,z,radiusMeters}={}){
 if(!plan?.revisionId||!Array.isArray(plan.cells)||!plan.collider||!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(radiusMeters)||radiusMeters<=0)throw Error('Invalid registered scene prefetch');
 const size=plan.geometry?.sectorSizeMeters;
 if(!Number.isFinite(size)||size<=0)throw Error('Invalid registered sector size');
 const ox=plan.geometry.originX??0,oz=plan.geometry.originZ??0;
 const sx=Math.floor((x-ox)/size),sz=Math.floor((z-oz)/size);
 const cells=plan.cells.filter(c=>Math.hypot(Math.max(ox+c.sx*size-x,0,x-(ox+(c.sx+1)*size)),Math.max(oz+c.sz*size-z,0,z-(oz+(c.sz+1)*size)))<=radiusMeters);
 if(!cells.some(c=>c.sx===sx&&c.sz===sz)||sampleTerrainHeight(plan.collider,x,z)===null)throw Error('No saved collider in requested scene region');
 return {revisionId:plan.revisionId,focus:{x,z,radiusMeters},cells,collider:plan.collider,source:'registered-saved-scene-plan'};
}

/** Verify the exact saved-region ticket before rendering or building its colliders. */
export function validateRegisteredDetailOwnership(plan,ticket,detail,rails){
 const expected=prefetchRegisteredSceneRegion(plan,{x:plan.focus.x,z:plan.focus.z,radiusMeters:plan.policy.detailRadiusMeters});
 const ids=t=>t.cells.map(c=>JSON.stringify([c.key,c.instanceId,c.baseId])).sort();
 need(ticket?.revisionId===expected.revisionId&&ticket.collider===plan.collider&&
  ticket.focus?.x===expected.focus.x&&ticket.focus?.z===expected.focus.z&&ticket.focus?.radiusMeters===expected.focus.radiusMeters&&
  Array.isArray(ticket.cells)&&JSON.stringify(ids(ticket))===JSON.stringify(ids(expected)),'登録済み領域チケット不一致');
 const owners=new Map(expected.cells.map(c=>[c.instanceId,c.baseId]));
 for(const {instances} of detail.entries.values())for(const item of instances)
  need(owners.get(item.baseInstanceId)===item.baseId&&owners.has(item.baseInstanceId),'領域外の植生所有者');
 for(const rows of rails.values())for(const item of rows)
  need(owners.get(item.baseInstanceId)===item.baseId&&owners.has(item.baseInstanceId),'領域外の街道柵所有者');
 return {revisionId:expected.revisionId,baseCount:owners.size};
}

/**
 * Coordinate a sliding registered detail window. Full terrain remains mounted;
 * renderer instances and collider index are prepared as one payload and switched
 * together. No unprepared destination is authorized, including while I/O runs.
 * Region resources are owned by prepare/release callbacks, never by the planner.
 */
export function createRegisteredDetailStream({plan,initial,prepare,swap,release,onStatus=()=>{},prefetchFraction,lookaheadFraction}){
 const R=plan?.policy?.detailRadiusMeters;
 need(Number.isFinite(R)&&R>0&&initial?.revisionId===plan.revisionId&&point(initial.focus)&&initial.colliderIndex?.revisionId===plan.revisionId,'初期ストリーミング領域不正');
 need(typeof prepare==='function'&&typeof swap==='function'&&typeof release==='function','領域処理未登録');
 need(Number.isFinite(prefetchFraction)&&prefetchFraction>0&&prefetchFraction<1&&Number.isFinite(lookaheadFraction)&&lookaheadFraction>=0&&prefetchFraction+lookaheadFraction<1,'先読み設定不正');
 let active=initial,ready=null,pending=null,closed=false,failedKey=null,serial=0,lastMove={x:initial.focus.x,z:initial.focus.z};
 const {geometry}=plan,size=geometry.sectorSizeMeters,ox=geometry.originX??0,oz=geometry.originZ??0;
 const cellKeys=new Set(plan.cells.map(c=>c.key??c.sx+','+c.sz));
 const valid=(x,z)=>{
  const sx=Math.floor((x-ox)/size),sz=Math.floor((z-oz)/size);
  return cellKeys.has(sx+','+sz)&&sampleTerrainHeight(plan.collider,x,z)!==null;
 };
 const covered=(region,x,z,margin)=>Math.hypot(x-region.focus.x,z-region.focus.z)+margin<R;
 const status=(state,extra={})=>onStatus({state,revisionId:plan.revisionId,activeFocus:{...active.focus},serial,...extra});
 const dropReady=()=>{if(ready){release(ready);ready=null}};
 function request(x,z,dx,dz){
  if(pending||closed)return;
  const n=Math.hypot(dx,dz),shift=R*lookaheadFraction;
  const suggested=n?{x:x+dx/n*shift,z:z+dz/n*shift}:{x,z};
  const focus=valid(suggested.x,suggested.z)?suggested:{x,z};
  const step=R*prefetchFraction/2,key=Math.floor(focus.x/step)+','+Math.floor(focus.z/step);
  if(ready&&Math.hypot(focus.x-ready.focus.x,focus.z-ready.focus.z)<step)return;
  if(key===failedKey)return;
  dropReady();
  let ticket;
  try{ticket=prefetchRegisteredSceneRegion(plan,{...focus,radiusMeters:R})}catch(e){failedKey=key;status('error',{error:e.message});return}
  status('preparing',{targetFocus:focus,cells:ticket.cells.length});
  pending=Promise.resolve().then(()=>prepare({ ...plan,focus:{...focus,y:sampleTerrainHeight(plan.collider,focus.x,focus.z)} },ticket))
   .then(region=>{
    if(closed){if(region)release(region);return}
    if(region?.revisionId!==plan.revisionId||region.colliderIndex?.revisionId!==plan.revisionId||!point(region.focus)||region.focus.x!==focus.x||region.focus.z!==focus.z){if(region)release(region);throw Error('Stale or mismatched registered scene region')}
    ready=region;failedKey=null;status('ready',{targetFocus:focus,cells:ticket.cells.length});
   }).catch(e=>{if(!closed){failedKey=key;status('error',{error:e?.message??String(e)})}}).finally(()=>{pending=null});
 }
 function authorize({x,z,targetX,targetZ,radius}){
  if(closed||![x,z,targetX,targetZ,radius].every(Number.isFinite)||radius<=0)return null;
  if(!valid(targetX,targetZ)){status('blocked',{reason:'no-saved-base'});return null}
  const margin=radius+2,atDistance=Math.hypot(targetX-active.focus.x,targetZ-active.focus.z);
  const vx=targetX-x,vz=targetZ-z;
  lastMove={x,z};
  if(ready&&atDistance>=R*prefetchFraction&&covered(ready,x,z,margin)&&covered(ready,targetX,targetZ,margin)){
   const prev=active,next=ready;swap(next,prev);active=next;ready=null;serial++;
   release(prev);status('active');
  }
  if(Math.hypot(targetX-active.focus.x,targetZ-active.focus.z)>=R*prefetchFraction&&!ready)request(targetX,targetZ,vx,vz);
  else if(ready&&!covered(ready,targetX,targetZ,margin)&&!pending){dropReady();request(targetX,targetZ,vx,vz)}
  if(!covered(active,x,z,margin)||!covered(active,targetX,targetZ,margin)){status('blocked',{reason:'detail-not-prepared'});return null}
  return active.colliderIndex;
 }
 return {authorize,whenPrepared:()=>pending??Promise.resolve(),getState:()=>({activeFocus:{...active.focus},lastMove:{...lastMove},ready:!!ready,pending:!!pending,serial}),dispose(){if(closed)return;closed=true;dropReady();release(active)}};
}

export function validateRegisteredRailLodPolicy(policy){
 need(policy?.status==='test-only'&&Number.isFinite(policy.nearDistanceMeters)&&policy.nearDistanceMeters>0&&Number.isFinite(policy.midDistanceMeters)&&policy.midDistanceMeters>policy.nearDistanceMeters&&Number.isFinite(policy.maxBoundsDeltaMeters)&&policy.maxBoundsDeltaMeters>=0,'登録LOD距離・許容外形不正');
 return policy;
}
/** Exactly one visual level per saved rail row; colliders still use its canonical far geometry. */
export function partitionRegisteredRailLods(rows,camera,policy){
 validateRegisteredRailLodPolicy(policy);need(point(camera)&&Array.isArray(rows),'LODカメラ・配置不正');
 const groups={near:[],mid:[],far:[]};
 const near=policy.nearDistanceMeters**2,mid=policy.midDistanceMeters**2;
 for(const r of rows){need(point(r),'LOD配置座標不正');const d=(r.x-camera.x)**2+(r.z-camera.z)**2;groups[d<near?'near':d<mid?'mid':'far'].push(r)}
 return groups;
}
/** Measurements are actual transformed GLB bounds, not source metadata alone. */
export function validateRegisteredRailLodBounds(byLevel,policy){
 validateRegisteredRailLodPolicy(policy);const axes=['spanX','spanY','spanZ'];
 const canonical=byLevel?.far;
 for(const level of ['near','mid','far'])for(const axis of axes){
  const n=byLevel?.[level]?.[axis];need(Number.isFinite(n)&&n>0&&Number.isFinite(canonical?.[axis])&&Math.abs(n-canonical[axis])<=policy.maxBoundsDeltaMeters,'登録LOD外形差不正: '+level+'/'+axis);
 }
 return canonical;
}

/** Release a streamed detail region without disposing shared registered GLB geometry/material. */
export function releaseRegisteredDetailRegion(region){
 if(!region?.group||!Array.isArray(region.group.children))throw Error('Invalid registered detail region');
 const group=region.group;
 group.removeFromParent();
 let meshes=0;
 const releaseChildren=parent=>{
  for(const child of [...parent.children]){
   if(Array.isArray(child.children)&&child.children.length)releaseChildren(child);
   child.removeFromParent();
   // InstancedMesh.dispose frees its per-instance GPU buffers; geometry/material
   // belong to the bounded master caches and must survive a region swap.
   if(child.isInstancedMesh){child.dispose();meshes++}
  }
 };
 releaseChildren(group);
 region.railLodBatches=[];
 return {releasedInstances:meshes};
}

/** Locate a traversable land-to-sea crossing in the actual saved L1 heightfield. */
export function findRegisteredShoreline(plan,{stride=1,minimumWaterDepth=1.8}={}){
 const {collider,seaLevel}=plan??{};
 if(collider?.type!=='heightfield'||!Number.isFinite(seaLevel)||!Number.isInteger(stride)||stride<1||!Number.isFinite(minimumWaterDepth)||minimumWaterDepth<=0)throw Error('Invalid saved shoreline search');
 const {width,depth,cellSizeMeters,originX,originZ}=collider;
 let best=null;
 for(let z=2;z<depth-2;z+=stride)for(let x=2;x<width-2;x+=stride){
  const land={x:originX+x*cellSizeMeters,z:originZ+z*cellSizeMeters};
  const landY=sampleTerrainHeight(collider,land.x,land.z);
  if(landY===null||landY<seaLevel+.15||landY>seaLevel+1.4)continue;
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const water={x:land.x+dx*cellSizeMeters*2,z:land.z+dz*cellSizeMeters*2};
   const waterY=sampleTerrainHeight(collider,water.x,water.z);
   if(waterY===null||waterY>seaLevel-minimumWaterDepth)continue;
   const midpoint=sampleTerrainHeight(collider,land.x+dx*cellSizeMeters,land.z+dz*cellSizeMeters);
   if(midpoint===null||midpoint>landY+.3)continue;
   const candidate={land,water,landY,waterTerrainY:waterY,seaLevel,source:'registered-saved-L1',revisionId:plan.revisionId};
   if(!best||landY<best.landY)best=candidate;
  }
 }
 return best;
}
