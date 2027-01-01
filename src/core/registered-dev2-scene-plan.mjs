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
 const cells=new Map(),surfaces=new Map(),vegetation=[],roads=[],seen=new Set();
 const key=(p)=>Math.floor((p.position[0]-geometry.originX)/size)+','+Math.floor((p.position[2]-geometry.originZ)/size);
 const layers=revision.snapshot;
 need(Array.isArray(layers),'2D配置なし');
 for(const p of layers){
  need(!seen.has(p.instanceId)&&p.scopeId===scope&&p.scopeKind==='continent'&&p.position?.length===3&&p.position.every(Number.isFinite),'配置ID・座標不正');seen.add(p.instanceId);
  if(p.layer!==1)continue;
  const b=bases.get(p.masterId);need(p.masterKind==='base'&&b,'ベース未登録 '+p.masterId);asset(b.assetId);const def=parse(b);
  need(def.kind==='heightfield'&&def.coordinateSystem===geometry.coordinateSystem,'ベース形状未対応');
  const k=key(p),[sx,sz]=k.split(',').map(Number);
  need(sx>=0&&sx<geometry.columns&&sz>=0&&sz<geometry.rows&&!cells.has(k)&&p.position[0]===sx*size&&p.position[2]===sz*size&&p.position[1]===0,'共有地形の座標・重複不正 '+k);
  cells.set(k,{key:k,sx,sz,baseId:b.baseId,instanceId:p.instanceId,debugMaterial:def.debugMaterial});
 }
 for(const p of layers){
  if(p.layer===1)continue;
  const o=object(p.masterId),def=parse(o),d=p.conditions?parse(p,'conditions'):{};
  if(def.kind==='road-network'){
   need(p.layer===3&&Array.isArray(d.centerline)&&d.centerline.length>=2&&d.centerline.every(point)&&d.widthM>0&&d.guardrailPitchM>0,'街道定義不正');
   const rail=object(d.guardrailAssetId);need(o.parts?.includes(rail.objectId)&&rail.geometryRef,'街道ASSY参照不正');
   const origin=d.centerline[0],dx=p.position[0]-origin.x,dz=p.position[2]-origin.z;
   const line=d.centerline.map(v=>({x:v.x+dx,z:v.z+dz}));
   need(line.every(v=>cells.has(Math.min(geometry.columns-1,Math.floor(v.x/size))+','+Math.min(geometry.rows-1,Math.floor(v.z/size)))),'街道の接続ベースなし');
   roads.push({id:p.instanceId,centerline:line,width:d.widthM,pitch:d.guardrailPitchM,material:material(o.materialMasterId),railPath:asset(rail.geometryRef).path,railMasterId:rail.objectId,railDefinition:parse(rail),railPitch:parse(rail).designPitchM});continue;
  }
  const k=key(p);need(cells.has(k),'配置先ベースなし '+p.instanceId);
  if(p.layer===2){
   need(o.materialMasterId&&(!d.face||d.face==='top')&&!surfaces.has(k),'第2層の面・重複不正');
   surfaces.set(k,material(o.materialMasterId)); continue;
  }
  if(p.layer===3){
   const count=d.countCandidates??1,region=d.placementRegionUV??[0,0,1,1],seed=d.seed??0;
   need(Number.isInteger(count)&&count>0&&count<=10000&&Number.isInteger(seed)&&region.length===4&&region.every(x=>Number.isFinite(x)&&x>=0&&x<=1)&&region[0]<=region[2]&&region[1]<=region[3],'第3層配置条件不正 '+p.instanceId);
   const source=def.components??[{assetId:o.objectId,weight:1}];
   need(source.length&&source.every(c=>Number.isFinite(c.weight)&&c.weight>0&&(!def.components||o.parts?.includes(c.assetId))),'ASSY構成不正');
   const total=source.reduce((a,b)=>a+b.weight,0);let done=0,cumulative=0;
   source.forEach((c,i)=>{cumulative+=c.weight;const next=i===source.length-1?count:Math.round(count*cumulative/total);
    const master=object(c.assetId),recipe=parse(master);need(recipe.renderProfile?.startsWith('crossed_alpha_')||recipe.renderProfile==='lowpoly_rock_instanced_v1','第3層未対応レシピ '+c.assetId);
    if(next>done)vegetation.push({id:p.instanceId,masterId:master.objectId,componentIndex:i,recipe,cell:cells.get(k),count:next-done,region,seed:(seed+i)>>>0,slopeLimit:d.slopeLimitDeg??40,scale:p.scale[0],rotation:p.rotation[1]});done=next;
   });
   continue;
  }
  need(false,'未対応レイヤー '+p.layer);
 }
 const center=focus??catalog.imported.spawn;need(point(center),'カメラ位置不正');
 need(Number.isFinite(catalog.renderPolicy?.detailRadiusMeters)&&catalog.renderPolicy.detailRadiusMeters>0&&Number.isInteger(catalog.renderPolicy?.maxVegetationInstances)&&catalog.renderPolicy.maxVegetationInstances>0,'詳細描画の半径・配置上限不正');
 const sample=(x,z)=>sampleTerrainHeight(collider,x,z);
 return {revisionId:revision.revisionId,cells:[...cells.values()],surfaces,vegetation,roads,materialIds:[...materials.keys()],geometry,collider,seaLevel:catalog.imported.seaLevelMeters,focus:{x:center.x,z:center.z,y:sample(center.x,center.z)},policy:catalog.renderPolicy,
  counts:{bases:cells.size,surfaces:surfaces.size,layer3:layers.filter(p=>p.layer===3).length-roads.length,roads:roads.length,registered:layers.length}};
}
export function segmentDistance(x,z,a,b){
 const dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz,t=len?Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/len)):0;
 return Math.hypot(x-(a.x+dx*t),z-(a.z+dz*t));
}
export function generateDetailInstances(plan){
 const {focus,policy,geometry,vegetation,roads,collider,seaLevel}=plan;
 const size=geometry.sectorSizeMeters,dist=(x,z)=>Math.hypot(x-focus.x,z-focus.z),radius=policy.detailRadiusMeters;
 const h=(x,z)=>sampleTerrainHeight(collider,x,z);
 const segments=roads.flatMap(r=>r.centerline.slice(1).map((b,i)=>({a:r.centerline[i],b,width:r.width,id:r.id}))).filter(s=>segmentDistance(focus.x,focus.z,s.a,s.b)<radius+size);
 const entries=new Map();let count=0,skipped=0;
 for(const v of vegetation){
  const {sx,sz}=v.cell,nearX=Math.max(sx*size,Math.min(focus.x,(sx+1)*size)),nearZ=Math.max(sz*size,Math.min(focus.z,(sz+1)*size));
  if(dist(nearX,nearZ)>radius)continue;
  let seed=v.seed;const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const isTree=v.recipe.renderProfile==='crossed_alpha_foliage_instanced_v1',r=v.region,groves=isTree?Array.from({length:Math.max(3,Math.min(8,Math.ceil(v.count/22)))},()=>[r[0]+(r[2]-r[0])*(.12+.76*random()),r[1]+(r[3]-r[1])*(.12+.76*random())]):[];
  for(let i=0;i<v.count;i++){
   let u,t;
   if(groves.length){const g=groves[i%groves.length],a=random()*Math.PI*2,radius=Math.sqrt(random())*.115;u=Math.max(r[0],Math.min(r[2],g[0]+Math.cos(a)*radius));t=Math.max(r[1],Math.min(r[3],g[1]+Math.sin(a)*radius))}
   else{u=r[0]+(r[2]-r[0])*random();t=r[1]+(r[3]-r[1])*random()}
   const x=(sx+u)*size,z=(sz+t)*size, y=h(x,z),scale=(isTree?.78+.44*random():1)*v.scale,rotation=v.rotation+random()*Math.PI*2;
   if(y===null||y<=seaLevel||dist(x,z)>radius||segments.some(s=>segmentDistance(x,z,s.a,s.b)<s.width/2+policy.roadClearanceMarginMeters))continue;
   const probes=[h(x+1,z),h(x-1,z),h(x,z+1),h(x,z-1)];if(probes.some(p=>p===null)||Math.atan(Math.hypot((probes[0]-probes[1])/2,(probes[2]-probes[3])/2))*180/Math.PI>v.slopeLimit)continue;
   if(count>=policy.maxVegetationInstances){skipped++;continue}
   if(!entries.has(v.masterId))entries.set(v.masterId,{recipe:v.recipe,instances:[]});
   const variant=v.recipe.visualVariants?.[i%v.recipe.visualVariants.length];entries.get(v.masterId).instances.push({x,y,z,scale:scale*(variant?.scale??1),rotation:rotation+(variant?.rotationY??0),color:variant?.color??'#ffffff',baseId:v.cell.baseId,baseInstanceId:v.cell.instanceId,placementId:v.id,childIndex:JSON.stringify([v.componentIndex,i]),masterId:v.masterId});count++;
  }
 }
 return {entries,count,skipped};
}

/** Prefetch the next registered terrain tile from the exact saved scene plan. */
export function prefetchRegisteredSceneRegion(plan,{x,z,radiusMeters}={}){
 if(!plan?.revisionId||!Array.isArray(plan.cells)||!plan.collider||!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(radiusMeters)||radiusMeters<=0)throw Error('Invalid registered scene prefetch');
 const size=plan.geometry?.sectorSizeMeters;
 if(!Number.isFinite(size)||size<=0)throw Error('Invalid registered sector size');
 const cells=plan.cells.filter(c=>Math.hypot(Math.max(c.sx*size-x,0,x-(c.sx+1)*size),Math.max(c.sz*size-z,0,z-(c.sz+1)*size))<=radiusMeters);
 if(!cells.length||sampleTerrainHeight(plan.collider,x,z)===null)throw Error('No saved collider in requested scene region');
 return {revisionId:plan.revisionId,focus:{x,z,radiusMeters},cells,collider:plan.collider,source:'registered-saved-scene-plan'};
}
