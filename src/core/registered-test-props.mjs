// Test-only adopted components: explicit saved placement, no source map mutation.
const need=(v,m)=>{if(!v)throw Error('Registered test prop: '+m)};
export function registerTestProps(data,master,nature){
 if(!master)return;
 need(master.status==='test-only'&&master.formalPlacementAllowed===false&&master.approvedForDevelopmentTest===true,'adoption missing');
 const rec=(idField,id,fields)=>({[idField]:id,version:1,environment:'test',...fields});
 const add=(kind,r)=>{data[kind]??=[];const key={object:'objectId',asset:'assetId',action:'actionId',event:'eventId',program:'programId',audio:'audioId'}[kind];need(!data[kind].some(x=>x[key]===r[key]),'duplicate '+r[key]);data[kind].push(r)};
 const a=master.ambient;
 need(a?.formalPlacementAllowed===false&&a.loop===true&&a.license==='original-project-asset'&&a.bytes>0&&/^[a-f0-9]{64}$/.test(a.sha256),'ambient integrity');
 add('asset',rec('assetId',a.assetId,{name:'流水環境音（新DEV）',category:'audio',path:a.path,hash:a.sha256,qualityStatus:'検証中',sourceDefinition:JSON.stringify(a)}));
 for(const p of [...nature.programs,...master.audioRuntime.programs])add('program',rec('programId',p.id,{name:p.handlerKey}));
 for(const e of [...nature.events,...master.audioRuntime.events])add('event',rec('eventId',e.id,{name:e.id,trigger:'runtime',programId:e.programId}));
 for(const o of master.objects){
  need(['flow','solid'].includes(o.kind)&&o.lods.length&&(o.kind==='solid'||o.lods.length===3)&&Array.isArray(o.collisionComponents),'definition invalid');
  const lods=o.lods.map(l=>{
   need(l.bytes>0&&/^[a-f0-9]{64}$/.test(l.sha256)&&l.localPath.startsWith('assets/migration/dev2-erindor/'),'LOD integrity');
   add('asset',rec('assetId',l.assetId,{name:o.name+' '+l.level,category:'GLB',path:l.localPath,hash:l.sha256,qualityStatus:'検証中',sourceDefinition:JSON.stringify({...l,formalPlacementAllowed:false})}));return l;
  });
  const fields={name:o.name,category:o.kind==='solid'?'ASSY':'part',geometryRef:lods.find(l=>l.level==='near').assetId,renderStatus:'test-ready',sourceDefinition:JSON.stringify({...o,kind:'registered-test-prop',propKind:o.kind,formalPlacementAllowed:false,adoptionMasterId:master.id})};
  if(o.kind==='flow'){
   fields.lodAssetIds=['near','mid','far'].map(level=>lods.find(l=>l.level===level).assetId);
   // Actual flow action IDs map to event + program and ambient audio, not fictitious embedded clips.
   for(const [id,eventId] of [[o.actionId,o.flowStartEventId],[o.stopActionId,o.flowStopEventId]]){
    const e=nature.events.find(e=>e.id===eventId);need(e,'flow event missing');
    add('action',rec('actionId',id,{name:id,category:'environment',eventId,programId:e.programId}));
   }
   add('audio',rec('audioId','AUDIO-'+o.id+'-AMBIENT',{name:o.name+' 流水音',category:'ambient',assetId:a.assetId,targetKind:'action',targetId:o.actionId,context:'distance',dayNight:'any'}));
   data.action.find(x=>x.actionId===o.actionId).audioId='AUDIO-'+o.id+'-AMBIENT';
  }else {need(data.material.some(m=>m.materialId===o.materialId),'solid material missing');fields.materialMasterId=o.materialId}
  add('object',rec('objectId',o.id,fields));
 }
}
export function resolveTestProp({definition,object,asset,placement,cell,master,collider,sampleHeight}){
 need(master?.approvedForDevelopmentTest===true&&master.formalPlacementAllowed===false&&definition.adoptionMasterId===master.id&&definition.formalPlacementAllowed===false,'test scope required');
 const original=master.objects.find(o=>o.id===object.objectId);
 need(original&&original.kind===definition.propKind&&JSON.stringify(original.collisionComponents)===JSON.stringify(definition.collisionComponents),'master mismatch');
 const [x,dy,z]=placement.position,scale=placement.scale?.[0],yaw=placement.rotation?.[1];
 need([x,dy,z,scale,yaw].every(Number.isFinite)&&scale>0&&placement.scale.every(v=>v===scale)&&placement.rotation[0]===0&&placement.rotation[2]===0,'uniform scale and yaw required');
 const ground=sampleHeight(collider,x,z);
 need(Number.isFinite(ground),'prop outside saved terrain');
 const lods=original.lods.map(l=>{const a=asset(l.assetId);need(a.hash===l.sha256&&a.path===l.localPath,'asset ID mismatch');return {...l,path:a.path}});
 need(lods.some(l=>l.assetId===object.geometryRef)&&(!object.lodAssetIds||object.lodAssetIds.every(id=>lods.some(l=>l.assetId===id))),'object LOD ID mismatch');
 const ambient=original.kind==='flow'?asset(original.ambientAssetId):null;
 if(ambient)need(ambient.hash===master.ambient.sha256&&ambient.path===master.ambient.path,'ambient asset mismatch');
 return {recipe:{...original,lods,ambient,renderProfile:'registered_test_prop_v1'},instance:{x,y:ground+dy,z,scale,rotation:yaw,baseId:cell.baseId,baseInstanceId:cell.instanceId,placementId:placement.instanceId,masterId:object.objectId,childIndex:0}};
}
