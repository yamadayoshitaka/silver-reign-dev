import {registerTestProps} from './registered-test-props.mjs';
// Import the pinned DEV2 copy into the NEW DEV test master registry.
// Source records remain immutable; no source branch write or production approval.
import {buildErindorCatalog} from './erindor-candidate-catalog.mjs';
const need=(ok,msg)=>{if(!ok)throw Error('DEV2 registration: '+msg)};
const row=(key,id,extra)=>({[key]:id,version:1,environment:'test',...extra});
const serial=JSON.stringify;
const assetId=p=>'ASSET-DEV2-'+p.replace(/[^a-zA-Z0-9]+/g,'-').toUpperCase();
const sourceRel=p=>p.replace(/^dev2\/objects\//,'').replace(/^dev2-modules\/objects\//,'');
export function buildRegisteredDev2Catalog(input){
 const {masterAssets,materials,environmentMaster,actionMaster,motionMaster,characterMaster,characterRegistry,characterProfile}=input;
 const catalog=buildErindorCatalog(input),d=catalog.data;
 need(masterAssets.sourceCommit===input.manifest.source.commitSha&&masterAssets.status==='test-only'&&masterAssets.formalPlacementAllowed===false,'asset provenance mismatch');
 for(const k of ['material','rig','action','motion','environment','stage','stage-placement','settings'])d[k]=[];
 const files=new Map();
 for(const f of [...masterAssets.files,...input.manifest.sourceFiles]){
  need(f.localPath&&f.blobSha&&f.sourcePath&&!files.has(sourceRel(f.sourcePath)),'invalid asset entry');
  const id=assetId(f.localPath);
  files.set(sourceRel(f.sourcePath),{...f,id});
  d.asset.push(row('assetId',id,{name:f.sourcePath.split('/').at(-1),category:f.localPath.endsWith('.glb')?'GLB':f.localPath.endsWith('.json')?'data':'image',path:f.localPath,hash:f.blobSha,qualityStatus:'検証中'}));
 }
 const baseSource=files.get('dev2/erindor-natural-base-placements.json');
 need(baseSource,'base geometry source absent');
 d.base[0].assetId=baseSource.id;
 d.base[0].sourceDefinition=serial({kind:'heightfield',coordinateSystem:input.manifest.worldGeometry.coordinateSystem,geometry:input.manifest.worldGeometry,debugMaterial:input.runtime.layer1Master.debugMaterial});
 // Register every source registry row, including unused ones. Only actual copied bytes or
 // a known source-defined procedural recipe are eligible for the isolated test renderer.
 const byObj=new Map(d.object.map(x=>[x.objectId,x]));
 for(const a of input.registry.items){
  const obj=byObj.get(a.id);
  obj.sourceDefinition=serial(a); obj.renderStatus='source-only';
  if(a.components?.length)obj.parts=a.components.map(c=>c.assetId);
  if(a.pbrMaps){
   const maps=Object.fromEntries(Object.entries(a.pbrMaps).map(([k,p])=>[k,files.get(sourceRel(p))?.id]));
   need(Object.values(maps).every(Boolean),'missing copied PBR map '+a.id);
   const mid='MAT-DEV2-PBR-'+a.id;
   const scale=input.terrainMaterialScale;
   if(scale)need(scale.status==='test-only'&&Number.isFinite(scale.repeatMeters)&&scale.repeatMeters>0,'terrain material scale invalid');
   const profile=scale&&a.hdPbrProfile?{...a.hdPbrProfile,repeatMeters:scale.repeatMeters,scaleMasterId:scale.id}:a.hdPbrProfile;
   d.material.push(row('materialId',mid,{name:a.name+' / PBR',assetId:maps.baseColor,pbrAssetIds:Object.values(maps),sourceDefinition:serial({maps,profile,sourceId:a.id})}));
   obj.materialMasterId=mid;obj.renderStatus='test-ready';
  }else if(a.renderProfile&&a.placementReady){obj.renderStatus='test-ready'}
  else if(a.assetType==='composite_assy'&&a.compositeDefinition&&files.has(sourceRel(a.compositeDefinition))){
   obj.definitionAssetId=files.get(sourceRel(a.compositeDefinition)).id;obj.renderStatus='test-ready';
  }else if(a.placementRole==='road_guardrail'){
   const lods=['near','mid','far'].map(level=>typeof a.lodModels?.[level]==='string'?files.get(sourceRel(a.lodModels[level])):undefined);
   if(a.placementReady&&(a.temporaryApproval||a.approved)&&lods.every(f=>f?.localPath.endsWith('.glb'))&&new Set(lods.map(f=>f.id)).size===3){
    obj.lodAssetIds=lods.map(f=>f.id);obj.geometryRef=lods[2].id;obj.renderStatus='test-ready';
   }
  }
 }
 for(const [id,g] of Object.entries(input.worldProfile?.registeredGeometryAssets??{})){
  const obj=byObj.get(id);
  need(obj&&g.sourceMasterId===id&&g.formalPlacementAllowed===false&&g.qualityStatus==='test-only','derived geometry source mismatch');
  d.asset.push(row('assetId',g.assetId,{name:id+' exact GLB',category:'GLB',path:g.path,hash:g.sha256,qualityStatus:'検証中',sourceDefinition:serial(g)}));
  obj.geometryRef=g.assetId;
 }
 // Material physics metadata is registered separately, without inventing mass/density conversions.
 for(const m of materials.items){
  d.material.push(row('materialId','MAT-DEV2-'+m.id,{name:m.name??m.id,sourceDefinition:serial(m)}));
 }
 const roadSurface=input.registry.items.find(a=>a.id===input.roadSurfaceId);
 const railIds=[...new Set(input.roads.roads.map(r=>r.guardrailAssetId))];
 need(roadSurface&&railIds.every(id=>byObj.get(id)?.renderStatus==='test-ready'),'road component unavailable');
 const roadMasterId=input.roadMasterId;
 const roadObj=row('objectId',roadMasterId,{name:'街道・ガードレールASSY（開発検証）',category:'ASSY',parts:[roadSurface.id,...railIds],materialMasterId:byObj.get(roadSurface.id).materialMasterId,renderStatus:'test-ready',sourceDefinition:serial({kind:'road-network',sourceFileId:files.get('dev2/erindor-stage-road-network.json').id})});
 d.object.push(roadObj);byObj.set(roadMasterId,roadObj);
 // Full geometric definitions are held by *saved placement records*, never raw direct draw calls.
 const size=catalog.geometry.sectorSizeMeters;
 const byPlacement=new Map(d.placement.map(p=>[p.instanceId,p]));
 for(const b of input.bases.basePlacements){
  const [x,z]=b.geometry.gridIndex;
  const put=(id,definition)=>{const p=byPlacement.get(id);need(p,'placement '+id);p.position=[x*size,0,z*size];p.conditions=serial({sourceId:id,sectorId:b.sectorId,basePlacementId:b.basePlacementId,coordinateFrame:'WORLD_XZ_METERS',...definition})};
  put(b.basePlacementId,{geometry:b.geometry,sourceBaseDefinitionId:b.baseDefinitionId});
  for(const [face,v] of Object.entries(b.faces))for(const m of v.materials)put(m.materialPlacementId,{face,...m});
  for(const p of b.surfaceObjectPlacements)put(p.placementId,{...p});
 }
 for(const road of input.roads.roads){
  const start=road.centerline[0];
  d.placement.push(row('instanceId',road.id,{scopeKind:'continent',scopeId:catalog.continentId,layer:3,masterKind:'object',masterId:roadMasterId,position:[start.x,0,start.z],rotation:[0,0,0],scale:[1,1,1],conditions:serial({coordinateFrame:'WORLD_XZ_METERS',kind:'road-network',...road})}));
 }
 d['map-revision']=[row('revisionId','ERD-REGISTERED-REVISION-001',{scopeKind:'continent',scopeId:catalog.continentId,state:'saved',snapshot:structuredClone(d.placement),sourceVersion:1})];
 // Junctions are registered as provisional stage anchors (not story locations).
 for(const s of input.roads.stages){
  d.stage.push(row('stageId',s.id,{name:s.name,continentId:catalog.continentId,sourceDefinition:serial(s)}));
  d['stage-placement'].push(row('instanceId','INSTANCE-'+s.id,{stageId:s.id,continentId:catalog.continentId,position:[s.x,0,s.z],rotation:[0,0,0],scale:[1,1,1]}));
 }
 d.environment.push(row('environmentId',environmentMaster.id,{name:'エリンドル環境（DEV2）',hour:environmentMaster.hour,weather:({clear:'晴れ',cloudy:'曇り',rain:'雨',snow:'雪'})[environmentMaster.weather],season:({spring:'春',summer:'夏',autumn:'秋',winter:'冬'})[environmentMaster.season],sourceDefinition:serial(environmentMaster)}));
 // Original archived R53 inspection body is not P245. Only clips known in that actual model are bound below.
 const bodyRig='RIG-DEV2-R53',bodyAsset='ASSET-R53-BODY-SOURCE';
 d.rig.push(row('rigId',bodyRig,{name:'DEV2 R53 検査用身体骨格'}));
 const motionByAction=new Map(motionMaster.motions.map(m=>[m.actionId,m]));
 const requested=new Set(characterMaster.characters[0].requestedActions);
 // The caller passes clip names inspected from the exact archived GLB, not guessed names.
 const clipNames=new Set(input.bodyClips);
 for(const a of actionMaster.actions){
  const actionId='ACT-DEV2-'+a.id,definition=motionByAction.get(a.id),clip=definition?.clipBinding??a.clipBinding;
  const category=a.category==='locomotion'?'movement':a.category.includes('combat')?'combat':a.category==='physics'?'physics':a.category==='environment'?'environment':'interaction';
  const record=row('actionId',actionId,{name:a.label??a.id,category,sourceDefinition:serial(a)});
  if(clip&&requested.has(a.id)&&clipNames.has(clip)){
   const mid='MOT-DEV2-'+a.id;
   d.motion.push(row('motionId',mid,{name:a.label??a.id,category:'character',assetId:bodyAsset,rigId:bodyRig,speed:1,loop:definition?.loop??a.loop??false,clipName:clip,sourceDefinition:serial(definition??a)}));
   record.motionId=mid;
  }
  d.action.push(record);
 }
 d.character=[row('characterId',characterMaster.characters[0].id,{name:'DEV2 R53 女性剣士（元検査用身体）',assetId:bodyAsset,rigId:bodyRig,actionIds:d.action.filter(a=>a.motionId).map(a=>a.actionId),sourceDefinition:serial(characterMaster.characters[0])})];
 // P245 candidate stays distinct, with declared build path and motion bindings.
 for(const rec of characterRegistry.records){
  const rig='RIG-P245-DOCKED-DEV';
  d.rig.push(row('rigId',rig,{name:'P245 結合検証骨格'}));
  d.asset.push(row('assetId',rec.modelAssetId,{name:rec.name,category:'GLB',path:rec.modelAssetPath,...(rec.modelBlobSha?{hash:rec.modelBlobSha}:{}),qualityStatus:'検証中',sourceDefinition:serial({generated:true,artifactSource:rec.artifactSource,formalPlacementAllowed:false})}));
  const actions=[];
  for(const m of characterProfile.motionMasters){
   need(m.modelId===rec.modelAssetId,'P245 model/clip mismatch');
   d.motion.push(row('motionId',m.id,{name:m.clipName,category:'character',assetId:m.modelId,rigId:rig,speed:1,loop:m.loop,clipName:m.clipName,sourceDefinition:serial(m)}));
   const id='ACT-'+m.id;actions.push(id);d.action.push(row('actionId',id,{name:m.clipName,category:m.loop?'movement':'combat',motionId:m.id}));
  }
  d.character.push(row('characterId',rec.id,{name:rec.name,assetId:rec.modelAssetId,rigId:rig,actionIds:actions,sourceDefinition:serial(rec)}));
 }
 // Test management screens expose actual runtime masters and migrated effect files.
 if(input.actorMaster&&input.audioMaster&&input.uiMaster&&input.eventBindings&&input.viewMaster){
  d.event=[];d.program=[];d.ui=[];
  const programs=[...input.actorMaster.programs,...input.eventBindings.programs,...input.viewMaster.programs,...input.viewMaster.runtimeProgramBindings.programs];
  const events=[...input.actorMaster.events,...input.eventBindings.events,...input.viewMaster.events,...input.viewMaster.runtimeProgramBindings.events];
  for(const p of programs)d.program.push(row('programId',p.id,{name:p.handlerKey}));
  for(const e of events)d.event.push(row('eventId',e.id,{name:e.id,trigger:e.sourceUiMasterId??'runtime',programId:e.programId,conditions:serial(e.parameters??{})}));
  for(const c of [...input.uiMaster.atomicMasters,...input.viewMaster.controls]){
   const event=events.find(e=>e.sourceUiMasterId===c.id); need(event,'UI event unresolved '+c.id);
   const g=c.defaults??c;
   d.ui.push(row('uiId',c.id,{name:c.label,eventId:event.id,programId:event.programId,width:g.diameterPx??g.widthPx??0,height:g.diameterPx??g.heightPx??0,x:g.leftPercent??(100-(g.rightPercent??0)),y:g.topPercent??(100-(g.bottomPercent??0)),conditions:serial(c)}));
  }
  const effectAssetId=eff=> (eff.origin==='new-dev-original-procedural-sfx'?'ASSET-SFX-NEWDEV-':'ASSET-SFX-DEV2-')+eff.id;
  for(const eff of input.audioMaster.effects)d.asset.push(row('assetId',effectAssetId(eff),{name:eff.id,category:'audio',path:eff.path,hash:eff.sourceBlobSha??eff.generatedSha256,qualityStatus:'検証中',sourceDefinition:serial(eff)}));
  for(const a of input.actorMaster.actions){
   let r=d.action.find(x=>x.actionId===a.actionId);
   if(!r){r=row('actionId',a.actionId,{name:a.role,category:'physics',sourceDefinition:serial(a)});d.action.push(r)}
   r.eventId=a.eventId;r.programId=events.find(e=>e.id===a.eventId).programId;
   if(!a.transitionOnly){
    const motion=characterProfile.motionMasters.find(m=>m.id===a.requestedMotionId);
    need(motion?.modelId===characterProfile.modelAsset.id&&motion.clipName===a.clipName,
     'actor motion ID/GLB clip mismatch '+a.role);
    need(d.motion.some(m=>m.motionId===motion.id&&m.assetId===motion.modelId),
     'actor motion not registered '+a.role);
    r.motionId=motion.id;
    r.sourceDefinition=serial({actorRole:a.role,clipName:a.clipName,registrationStatus:a.registrationStatus,qualityStatus:motion.qualityStatus,source:motion.source??'embedded-original-unverified',formalPlacementAllowed:false});
   }

  }
  for(const b of input.audioMaster.bindings){
   const id='SE-DEV2-'+b.actionId+'-'+b.event,r=d.action.find(x=>x.actionId===b.actionId);
   need(r,'sound action unresolved '+b.actionId);
   d.audio.push(row('audioId',id,{name:b.audioId,category:'SE',assetId:effectAssetId(input.audioMaster.effects.find(e=>e.id===b.audioId)),targetKind:'action',targetId:b.actionId,context:b.event,dayNight:'any'}));r.audioId=id;
  }
  // Existing stage records are road anchors, not the provisional DEV2 coastal/field/snow stage IDs.
  // Preserve the explicit source stage audio map without inventing stage placement.
  need(d.continent.some(x=>x.continentId===input.sourceBindings.continent.instanceId),'continent audio binding unresolved');
 }
 registerTestProps(d,input.testProps,input.natureMaster);
 catalog.runtimeRegistered=true;catalog.data=d;
 return catalog;
}
