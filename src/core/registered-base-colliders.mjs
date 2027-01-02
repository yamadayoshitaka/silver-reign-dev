// Derived collision data for the NEW DEV saved registered 2D revision.
// DEV2 source: layer3-contact-runtime.mjs and guardrail-terrain-support.mjs (pinned in runtime profile).
// Colliders share exactly the same placement rows as the renderer; no independent decorative map.
import {sampleTerrainHeight} from './terrain-layer1.mjs';
import {segmentDistance} from './registered-dev2-scene-plan.mjs';
const finite=Number.isFinite;
const require=(ok,msg)=>{if(!ok)throw Error('Base collider: '+msg)};
const nonempty=x=>typeof x==='string'&&x.length>0;
export function generateRegisteredRailInstances(plan,policy){
 require(plan?.revisionId&&policy?.id,'saved revision and policy required');
 const {focus,geometry,collider,seaLevel}=plan,size=geometry.sectorSizeMeters,h=(x,z)=>sampleTerrainHeight(collider,x,z);
 const cells=new Map(plan.cells.map(c=>[c.key,c])),byPath=new Map();
 const radius=plan.policy.detailRadiusMeters;
 for(const r of plan.roads){
  require(r.railDefinition?.id===r.railMasterId&&r.railDefinition.placementReady,'rail master missing '+r.id);
  const rows=byPath.get(r.railPath)??[];byPath.set(r.railPath,rows);
  for(let i=1;i<r.centerline.length;i++){
   const a=r.centerline[i-1],b=r.centerline[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
   if(!len||segmentDistance(focus.x,focus.z,a,b)>radius)continue;
   const nx=-dz/len*r.width/2,nz=dx/len*r.width/2,endpoint=Math.max(policy.guardrailEndpointClearanceMeters,r.width);
   for(let d=r.pitch/2,k=0;d<len;d+=r.pitch,k++)for(const side of [-1,1]){
    if(d<endpoint||len-d<endpoint)continue;
    const x=a.x+dx*d/len+nx*side*policy.guardrailSideOffsetFactor,z=a.z+dz*d/len+nz*side*policy.guardrailSideOffsetFactor;
    const y=h(x,z),pitch=r.railPitch??r.pitch;
    if(y===null||y<=seaLevel||Math.hypot(x-focus.x,z-focus.z)>radius||rows.length>=plan.policy.maxRailInstances)continue;
    if(plan.roads.some(other=>other.id!==r.id&&other.centerline.slice(1).some((end,j)=>segmentDistance(x,z,other.centerline[j],end)<other.width*policy.guardrailOtherRoadClearanceFactor)))continue;
    const c=cells.get(Math.floor((x-geometry.originX)/size)+','+Math.floor((z-geometry.originZ)/size));
    require(c,'rail has no base '+r.id);
    const front=h(x+dx/len*pitch/2,z+dz/len*pitch/2),back=h(x-dx/len*pitch/2,z-dz/len*pitch/2);
    if(front===null||back===null)continue;
    const support=y+Math.min(policy.guardrailMaxLiftMeters,Math.max(0,front-y,back-y));
    rows.push({x,y:support,z,yaw:Math.atan2(-dz,dx),pitch,baseId:c.baseId,baseInstanceId:c.instanceId,placementId:r.id,masterId:r.railMasterId,childIndex:JSON.stringify([i,k,side]),definition:r.railDefinition});
   }
  }
 }
 return byPath;
}
function enterGrid(x,z,size){return Math.floor(x/size)+','+Math.floor(z/size)}
function horizontalRadius(c){return c.shape==='cylinder'?c.radius:Math.hypot(c.halfX,c.halfZ)}
function penetration(c,x,z,footY,radius,height){
 if(footY>=c.maxY||footY+height<=c.minY)return 0;
 const dx=x-c.x,dz=z-c.z;
 if(c.shape==='cylinder')return Math.max(0,c.radius+radius-Math.hypot(dx,dz));
 const cos=Math.cos(c.yaw),sin=Math.sin(c.yaw),lx=cos*dx-sin*dz,lz=sin*dx+cos*dz;
 const ox=Math.abs(lx)-c.halfX,oz=Math.abs(lz)-c.halfZ;
 return Math.max(0,radius-(Math.hypot(Math.max(0,ox),Math.max(0,oz))+Math.min(0,Math.max(ox,oz))));
}
/** Base-indexed solids plus independent component IDs; supports selective component removal. */
export function createRegisteredColliderIndex({revisionId,cells,policy,terrain}){
 require(nonempty(revisionId)&&Array.isArray(cells)&&finite(policy?.cellSizeMeters)&&policy.cellSizeMeters>0&&finite(policy.maxSubstepMeters)&&policy.maxSubstepMeters>0&&finite(policy.maxSweepMeters)&&policy.maxSweepMeters>0,'invalid scene policy');
 require(new Set(cells.map(c=>c.instanceId)).size===cells.length&&cells.every(c=>nonempty(c.instanceId)&&nonempty(c.baseId)),'duplicate or invalid base');
 const byBase=new Map(cells.map(c=>[c.instanceId,new Set()])),baseMasters=new Map(cells.map(c=>[c.instanceId,c.baseId])),rows=new Map(),grid=new Map(),coverage=new Map();
 const size=policy.cellSizeMeters;
 function register(row){
  require(row&&['baseId','baseInstanceId','placementId','masterId','componentId','materialId'].every(k=>nonempty(row[k]))&&baseMasters.get(row.baseInstanceId)===row.baseId&&(Number.isSafeInteger(row.childIndex)||nonempty(row.childIndex))&&[row.x,row.z,row.minY,row.maxY].every(finite)&&row.maxY>row.minY&&['cylinder','box'].includes(row.shape),'invalid component/owner');
  require(row.shape==='cylinder'?finite(row.radius)&&row.radius>0:[row.halfX,row.halfZ,row.yaw].every(finite)&&row.halfX>0&&row.halfZ>0,'invalid collider dimensions');
  require(nonempty(row.sourceMaterialId??row.materialId),'missing source material');
  const id=JSON.stringify([row.baseInstanceId,row.placementId,row.masterId,row.childIndex,row.componentId]);
  require(!rows.has(id),'duplicate collider '+id);
  const reach=horizontalRadius(row);require(finite(reach)&&reach>0&&reach<=100,'collider bounds too large');
  require(Math.abs(row.x)<=1e9&&Math.abs(row.z)<=1e9,'collider position out of bounds');
  const item=Object.freeze({...row,id}),keys=[];
  for(let a=Math.floor((row.x-reach)/size);a<=Math.floor((row.x+reach)/size);a++)
   for(let b=Math.floor((row.z-reach)/size);b<=Math.floor((row.z+reach)/size);b++){
    const key=a+','+b;if(!grid.has(key))grid.set(key,new Set());grid.get(key).add(id);keys.push(key);
   }
  rows.set(id,item);coverage.set(id,keys);byBase.get(row.baseInstanceId).add(id);return id;
 }
 function removeComponent(id){
  const row=rows.get(id);if(!row)return false;
  for(const key of coverage.get(id)){const bucket=grid.get(key);bucket.delete(id);if(!bucket.size)grid.delete(key)}
  byBase.get(row.baseInstanceId).delete(id);coverage.delete(id);rows.delete(id);return true;
 }
 // Remove every collider belonging to one placed object, while retaining other placements on the same base.
 function removePlacement(baseInstanceId,placementId){
  require(nonempty(baseInstanceId)&&nonempty(placementId),'invalid placement removal');
  let removed=0;
  for(const id of [...(byBase.get(baseInstanceId)??[])]){
   if(rows.get(id)?.placementId===placementId&&removeComponent(id))removed++;
  }
  return removed;
 }
 // Clear only the selected saved base, including all of its registered placements.
 function clearBase(baseInstanceId){
  require(nonempty(baseInstanceId),'invalid base removal');
  let removed=0;
  for(const id of [...(byBase.get(baseInstanceId)??[])])if(removeComponent(id))removed++;
  return removed;
 }
 // Inspect the collision components owned by one placement for registered editing/debug views.
 function forPlacement(baseInstanceId,placementId){
  require(nonempty(baseInstanceId)&&nonempty(placementId),'invalid placement query');
  return [...(byBase.get(baseInstanceId)??[])].map(id=>rows.get(id)).filter(row=>row.placementId===placementId);
 }
 // Replace a saved placement atomically: validate all incoming solids before removing the old ones.
 function replacePlacement(baseInstanceId,placementId,replacements){
  require(nonempty(baseInstanceId)&&nonempty(placementId)&&Array.isArray(replacements),'invalid placement replacement');
  const previous=forPlacement(baseInstanceId,placementId);
  require(replacements.every(r=>r&&r.baseInstanceId===baseInstanceId&&r.placementId===placementId),'replacement owner mismatch');
  const staged=createRegisteredColliderIndex({revisionId,cells:cells.filter(c=>c.instanceId===baseInstanceId),policy,terrain});
  // Validate dimensions, ownership and duplicate canonical component IDs in isolation.
  // Keep childIndex unchanged so editing does not invalidate action/component references.
  for(const row of replacements)staged.register(row);
  const inserted=[];
  for(const row of previous)removeComponent(row.id);
  try{
   for(const row of staged.list())inserted.push(register(row));
  }catch(error){
   for(const id of inserted)removeComponent(id);
   for(const row of previous)register(row);
   throw error;
  }
  return inserted;
 }
 // Atomically refresh every registered collider on a saved base after a 2D edit.
 // Stage and validate the entire replacement before mutating the live spatial grid.
 function replaceBase(baseInstanceId,replacements){
  require(nonempty(baseInstanceId)&&byBase.has(baseInstanceId)&&Array.isArray(replacements),'invalid base replacement');
  require(replacements.every(r=>r&&r.baseInstanceId===baseInstanceId&&r.baseId===baseMasters.get(baseInstanceId)),'base replacement owner mismatch');
  const staged=createRegisteredColliderIndex({revisionId,cells:cells.filter(c=>c.instanceId===baseInstanceId),policy,terrain});
  for(const row of replacements)staged.register(row);
  const previous=[...byBase.get(baseInstanceId)].map(id=>rows.get(id));
  const inserted=[];
  for(const row of previous)removeComponent(row.id);
  try{
   for(const row of staged.list())inserted.push(register(row));
  }catch(error){
   for(const id of inserted)removeComponent(id);
   for(const row of previous)register(row);
   throw error;
  }
  return inserted;
 }
 // Apply a whole saved-2D edit batch atomically, rather than exposing partial base updates.
 function replaceBases(changes){
  require(Array.isArray(changes)&&changes.length>0,'invalid base change batch');
  const ids=new Set(),staged=createRegisteredColliderIndex({revisionId,cells,policy,terrain});
  for(const change of changes){
   const id=change?.baseInstanceId;
   require(nonempty(id)&&byBase.has(id)&&!ids.has(id)&&Array.isArray(change.replacements),'invalid or duplicate base batch owner');
   ids.add(id);
   require(change.replacements.every(row=>row&&row.baseInstanceId===id&&row.baseId===baseMasters.get(id)),'base batch owner mismatch');
   for(const row of change.replacements)staged.register(row);
  }
  const previous=[...ids].flatMap(id=>[...byBase.get(id)].map(key=>rows.get(key)));
  const inserted=[];
  for(const row of previous)removeComponent(row.id);
  try{
   for(const row of staged.list())inserted.push(register(row));
  }catch(error){
   for(const id of inserted)removeComponent(id);
   for(const row of previous)register(row);
   throw error;
  }
  return inserted;
 }
 function nearby(x,z,radius){
  require([x,z,radius].every(finite)&&radius>=0&&radius<=policy.maxSweepMeters,'invalid nearby query');
  const ids=new Set();
  for(let a=Math.floor((x-radius)/size);a<=Math.floor((x+radius)/size);a++)
   for(let b=Math.floor((z-radius)/size);b<=Math.floor((z+radius)/size);b++)
    for(const id of grid.get(a+','+b)??[])ids.add(id);
  return [...ids].map(id=>rows.get(id));
 }
 function sweep(from,to,actor){
  const {radius,height}=actor,endY=to.footY??from.footY;require([from.x,from.z,from.footY,to.x,to.z,endY,radius,height].every(finite)&&radius>0&&height>=2*radius,'invalid sweep');
  const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);
  require(length<=policy.maxSweepMeters,'movement too long');
  require(Math.abs(from.x)<=1e9&&Math.abs(from.z)<=1e9&&Math.abs(to.x)<=1e9&&Math.abs(to.z)<=1e9,'movement outside supported world');
  const n=Math.max(1,Math.ceil(length/Math.min(policy.maxSubstepMeters,radius/2))),sx=dx/n,sz=dz/n;
  let x=from.x,z=from.z,y=from.footY;const hits=new Set();
  const canMove=(xx,zz,yy)=>{
   for(const c of nearby(xx,zz,radius)){
    const next=penetration(c,xx,zz,yy,radius,height);
    const old=penetration(c,x,z,y,radius,height);
    if(next>1e-8&&next>=old-1e-8){hits.add(c.id);return false}
   }
   x=xx;z=zz;y=yy;return true;
  };
  for(let j=0;j<n;j++){const yy=from.footY+(endY-from.footY)*(j+1)/n;if(!canMove(x+sx,z+sz,yy)){if(sx)canMove(x+sx,z,yy);if(sz)canMove(x,z+sz,yy)}}
  return {x,z,contacts:[...hits].map(id=>rows.get(id)),blocked:hits.size>0};
 }
 return {revisionId,terrain,register,removeComponent,removePlacement,clearBase,forPlacement,replacePlacement,replaceBase,replaceBases,sweep,list:()=>[...rows.values()],forBase:id=>[...(byBase.get(id)??[])].map(k=>rows.get(k)),nearby};
}
// Three.js Y rotation maps local (x,z) to (cos*x+sin*z, -sin*x+cos*z).
function componentTransform(r,c,unit){
 const offset=c.centerOffsetXZ??[0,0],localYaw=c.localYawRad??0;
 require(Array.isArray(offset)&&offset.length===2&&offset.every(finite)&&finite(localYaw),'invalid component offset or yaw');
 const [x,z]=offset.map(v=>v*unit*r.scale),cos=Math.cos(r.rotation),sin=Math.sin(r.rotation);
 require([x,z].every(finite),'component offset overflow');
 return {x:r.x+cos*x+sin*z,z:r.z-sin*x+cos*z,yaw:r.rotation+localYaw};
}
/** Build from shared rendered instances. Material IDs are checked against registered master IDs. */
export function buildRegisteredBaseColliders({plan,detail,rails,policy,materialIds,railBoundsByPath}){
 require(plan&&detail?.entries instanceof Map&&rails instanceof Map&&materialIds instanceof Set&&railBoundsByPath instanceof Map,'invalid registered collider inputs');
 const index=createRegisteredColliderIndex({revisionId:plan.revisionId,cells:plan.cells,policy,terrain:plan.collider});
 const resolveMaterial=id=>{require(nonempty(id),'missing component material');const mapped=policy.materialAliases?.[id]??id;require(materialIds.has(mapped),'unregistered material '+id);return mapped};
 const add=(row,component,shape)=>index.register({baseId:row.baseId,baseInstanceId:row.baseInstanceId,placementId:row.placementId,masterId:row.masterId,childIndex:row.childIndex,componentId:component.componentId,sourceMaterialId:component.materialId,materialId:resolveMaterial(component.materialId),...shape});
 for(const {recipe,instances} of detail.entries.values())for(const r of instances){
  const components=recipe.collisionComponents;
  require(Array.isArray(components),'missing solid/non-solid declaration '+r.masterId);
  require(finite(r.scale)&&r.scale>0&&finite(r.rotation)&&[r.x,r.y,r.z].every(finite),'invalid registered instance transform');
  const override=policy.collisionComponentOverrides?.[r.masterId];
  require(override===undefined||Array.isArray(override),'invalid collider override '+r.masterId);
  const activeComponents=override??components;
  for(const c of activeComponents){
   if(c.shape==='registered_trunk_radius'){
    add(r,c,{shape:'cylinder',x:r.x,z:r.z,minY:r.y,maxY:r.y+recipe.dimensions.height_m*policy.treeTrunkHeightFactor*r.scale,radius:recipe.dimensions.trunk_diameter_m*r.scale/2});
   }else if(c.shape==='registered_box'){
    // Exactly one local-space dimension representation: absolute metres or recipe-height factors.
    // Offsets and local yaw are transformed using the same Y rotation as the rendered object.
    const relative=c.halfExtentsHeightFactors!==undefined;
    require(relative?c.halfExtentsM===undefined&&c.centerHeightM===undefined:c.centerHeightFactor===undefined,'ambiguous registered box component');
    const [hx,hy,hz]=(relative?c.halfExtentsHeightFactors:c.halfExtentsM)??[];
    const center=relative?c.centerHeightFactor:c.centerHeightM;
    const unit=relative?recipe.dimensions?.height_m:1;
    require([hx,hy,hz,unit].every(v=>finite(v)&&v>0)&&finite(center),'invalid registered box component');
    const transform=componentTransform(r,c,unit),s=unit*r.scale;
    const low=(center-hy)*s;
    add(r,c,{shape:'box',x:transform.x,z:transform.z,yaw:transform.yaw,halfX:hx*s,halfZ:hz*s,minY:r.y+(c.clampAtGround===true?Math.max(0,low):low),maxY:r.y+(center+hy)*s});
   }else if(c.shape==='registered_cylinder'){
    require(finite(c.radiusM)&&c.radiusM>0&&finite(c.heightM)&&c.heightM>0&&finite(c.baseHeightM??0),'invalid registered cylinder component');
    const transform=componentTransform(r,c,1);
    add(r,c,{shape:'cylinder',x:transform.x,z:transform.z,minY:r.y+(c.baseHeightM??0)*r.scale,maxY:r.y+((c.baseHeightM??0)+c.heightM)*r.scale,radius:c.radiusM*r.scale});
   }else require(false,'unsupported registered vegetation collider '+c.shape);
  }
  const extra=override===undefined?policy.supplementalColliders?.[r.masterId]:null;
  if(extra){const d=recipe.dimensions.height_m*r.scale,[hx,hy,hz]=extra.halfExtentsFactors;
   add(r,extra,{shape:'box',x:r.x,z:r.z,yaw:r.rotation,halfX:hx*d,halfZ:hz*d,minY:r.y+Math.max(0,(extra.centerHeightFactor-hy)*d),maxY:r.y+(extra.centerHeightFactor+hy)*d});
  }
 }
 for(const [path,rows] of rails){
  if(!rows.length)continue;
  // Use measured bounds from the actual loaded GLB, matching its rendered normalization.
  const bounds=railBoundsByPath.get(path);
  require(bounds&&[bounds.spanX,bounds.spanY,bounds.spanZ].every(v=>finite(v)&&v>0),'missing measured rail bounds');
  for(const r of rows){
   require(finite(r.pitch)&&r.pitch>0,'invalid rail pitch');
   const s=r.pitch/bounds.spanX;
   const components=r.definition.collisionComponents,post=components?.find(c=>c.shape==='registered_guardrail_post_radius'),bar=components?.find(c=>c.shape==='registered_guardrail_crossbar_radius');
   require(post&&bar,'registered rail components missing');
   add(r,post,{shape:'cylinder',x:r.x,z:r.z,minY:r.y,maxY:r.y+bounds.spanY*s,radius:post.radiusM});
   // Conservative full-height registered crossbar contact over rendered segment; no gap from sampled circles.
   add(r,bar,{shape:'box',x:r.x,z:r.z,yaw:r.yaw,halfX:r.pitch/2,halfZ:Math.max(bar.radiusM,bounds.spanZ*s/2),minY:r.y,maxY:r.y+bounds.spanY*s});
  }
 }
 return index;
}
