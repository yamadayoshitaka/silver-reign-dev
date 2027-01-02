// DD-08/09: data-driven render plan; renderer adapter must resolve actual registered assets.
export class ScenePlanError extends Error {constructor(code,message){super(message);this.code=code}}
const fail=(code,message)=>{throw new ScenePlanError(code,message)};
export function buildSceneRenderPlan(scene,registry){
 if(!scene||!Number.isSafeInteger(scene.sourceRevision)||scene.sourceRevision<1)fail("UNSAVED_SCENE","saved stage revision required");
 if(!registry||!Array.isArray(registry.records))fail("INVALID_REGISTRY","registry records required");
 const records=new Map(registry.records.map(r=>[r.id,r]));
 if(records.size!==registry.records.length)fail("DUPLICATE_MASTER","duplicate registry master IDs");
 const resolveMaster=(id,expected)=>{
  const record=records.get(id);
  if(!record||record.kind!==expected)fail("MISSING_MASTER",id);
  return record;
 };
 const instanceIds=new Set();
 const objects=(scene.objects??[]).map(p=>{
  const object=resolveMaster(p.masterId,"object");
  if(typeof p.instanceId!=="string"||!p.instanceId||instanceIds.has(p.instanceId))fail("INVALID_INSTANCE","unique instance ID required");
  instanceIds.add(p.instanceId);
  if(!p.transform||!["x","z","rotation","elevation"].every(k=>typeof p.transform[k]==="number"&&Number.isFinite(p.transform[k])))fail("INVALID_TRANSFORM","finite saved transform required");
  if(object.qualityStatus!=="approved")fail("UNAPPROVED_MASTER",object.id);
  const refs=(object.references??[]).map(r=>records.get(typeof r==="string"?r:r.targetId));
  if(refs.some(x=>!x))fail("BROKEN_REFERENCE",object.id);
  const geometry=refs.filter(x=>x.kind==="geometry");
  const materials=refs.filter(x=>x.kind==="material");
  if(!geometry.length||geometry.some(g=>typeof g.assetPath!=="string"||!g.assetPath.endsWith(".glb")))fail("MISSING_GLB",object.id);
  const opticsRefs=refs.filter(x=>x.kind==="water-optics");
  if(opticsRefs.length>1)fail("INVALID_WATER_OPTICS",object.id);
  let waterOpticsMaster;
  if(opticsRefs.length){
   const water=opticsRefs[0];
   if(water.approval!=="approved"||water.qualityStatus!=="approved"||!water.optics||!Number.isSafeInteger(water.sourceRevision)||water.sourceRevision!==scene.sourceRevision)fail("UNAPPROVED_WATER_OPTICS",water.id);
   if(!Array.isArray(p.waterDepthMeters)||!p.waterDepthMeters.length||p.waterDepthMeters.some(v=>!Number.isFinite(v)||v<0))fail("INVALID_WATER_DEPTH",p.instanceId);
   waterOpticsMaster={id:water.id,approval:water.approval,sourceRevision:water.sourceRevision,optics:structuredClone(water.optics),depthMeters:structuredClone(p.waterDepthMeters)};
  }
  return {instanceId:p.instanceId,masterId:object.id,...(waterOpticsMaster?{waterOpticsMaster}:{}),transform:structuredClone(p.transform),geometry:geometry.map(g=>({id:g.id,assetPath:g.assetPath})),materials:materials.map(m=>({id:m.id,pbr:m.pbr??{}}))};
 });
 const terrain=(scene.terrain??[]).map(t=>{
  const master=resolveMaster(t.masterId,"terrain");
  if(!Number.isFinite(t.x)||!Number.isFinite(t.z))fail("INVALID_TERRAIN","saved terrain coordinates required");
  const refs=(master.references??[]).map(r=>records.get(typeof r==="string"?r:r.targetId));
  if(refs.some(x=>!x))fail("BROKEN_REFERENCE",master.id);
  const geometry=refs.filter(x=>x.kind==="geometry");
  if(geometry.some(g=>typeof g.assetPath!=="string"||!g.assetPath.endsWith(".glb")))fail("MISSING_GLB",master.id);
  const materials=refs.filter(x=>x.kind==="material");
  return {x:t.x,z:t.z,masterId:master.id,geometry:geometry.map(g=>({id:g.id,assetPath:g.assetPath})),materials:materials.map(m=>({id:m.id,pbr:m.pbr??{}}))};
 });
 return {stageId:scene.stageId,sourceRevision:scene.sourceRevision,terrain,objects};
}
