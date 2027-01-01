// EX-01/EX-02/EX-04/EX-08: read-only source catalog; never promotes unverified assets.
import {importDev2Erindor} from './dev2-erindor-import.mjs';
const invariant=(value,message)=>{if(!value)throw Error('Erindor catalog: '+message)};
const row=(idField,id,fields)=>({[idField]:id,version:1,environment:'test',...fields});
export function buildErindorCatalog({bases,sectors,roads,locations,manifest,registry,audioManifest,runtime,dockingCandidate=null}){
 const imported=importDev2Erindor({bases,sectors,roads,locations,manifest});
 const source=new Map();
 for(const a of registry.items){invariant(a.id&&!source.has(a.id),'duplicate object '+a.id);source.set(a.id,a)}
 for(const id of imported.unresolvedAssetIds)invariant(source.has(id),'unregistered asset '+id);
 const used=new Map();
 const mark=id=>used.set(id,(used.get(id)||0)+1);
 const continentId=audioManifest.continentBgm.proposedNewContinentId;
 const baseId=runtime.baseMaster.id;
 invariant(baseId&&!source.has(baseId),'new L1 base ID collision');
 const placements=[];
 const put=(id,layer,masterKind,masterId,sector,definition)=>{
   placements.push(row('instanceId',id,{scopeKind:'continent',scopeId:continentId,layer,masterKind,masterId,
     // Sector-grid projection ONLY: exact world/UV definitions remain in the archived 2D source.
     position:[sector.geometry.gridIndex[0],0,sector.geometry.gridIndex[1]],rotation:[0,0,0],scale:[1,1,1],
     conditions:JSON.stringify({sourceId:id,sectorId:sector.sectorId,coordinateFrame:'SECTOR_GRID_DISPLAY_ONLY',...definition})}));
 };
 for(const b of bases.basePlacements){
   mark(b.baseDefinitionId);
   put(b.basePlacementId,1,'base',baseId,b,{oldMasterId:b.baseDefinitionId});
   for(const [face,v] of Object.entries(b.faces))for(const m of v.materials){mark(m.assetId);put(m.materialPlacementId,2,'object',m.assetId,b,{face,regionUV:m.regionUV});}
   for(const p of b.surfaceObjectPlacements){mark(p.assetId);put(p.placementId,3,'object',p.assetId,b,{placementRegionUV:p.placementRegionUV,seed:p.seed});}
 }
 for(const r of roads.roads)mark(r.guardrailAssetId);
 const audit=[...source.values()].map(a=>({oldId:a.id,newId:a.id,sourceStatus:a.status,sourceApproved:a.approved===true,
   placementCount:used.get(a.id)||0,aliasOf:a.aliasOf??null,formalPlacementAllowed:false,
   qualityStatus:'candidate',licenseStatus:'unverified',definition:a}));
 for(const a of audit){if(a.aliasOf)invariant(source.has(a.aliasOf),'missing alias '+a.aliasOf);for(const c of a.definition.components||[])invariant(source.has(c.assetId),'missing component '+c.assetId)}
 const data={world:[row('worldId','ERD-PREVIEW-WORLD',{name:'星環世界（実データ検証）',usageType:'test',description:'DEV2固定正本の検証用コピー'})],
 continent:[row('continentId',continentId,{name:'エリンドル大陸',description:'800区画・DEV2正本の検証用投影'})],
 'world-placement':[row('instanceId','ERD-PREVIEW-WORLD-PLACEMENT',{worldId:'ERD-PREVIEW-WORLD',continentId,position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]})],
 base:[row('baseId',baseId,{name:'新DEV 第1層・共有地形ベース'})],
 object:audit.map(a=>row('objectId',a.newId,{name:a.definition.name+'（候補）',category:a.definition.assetType==='composite_assy'?'ASSY':a.definition.materialOnly?'base':'part'})),
 placement:placements,
 'map-revision':[row('revisionId','ERD-PREVIEW-REVISION-001',{scopeKind:'continent',scopeId:continentId,state:'saved',snapshot:structuredClone(placements),sourceVersion:1})],
 asset:audioManifest.tracks.map(t=>row('assetId','ASSET-'+t.proposedNewId,{name:t.title,category:'audio',path:t.localPath,hash:t.sourceBlobSha,qualityStatus:'検証中'})),
 audio:audioManifest.tracks.map(t=>row('audioId',t.proposedNewId,{name:t.title+'（候補）',category:'BGM',assetId:'ASSET-'+t.proposedNewId,
   ...(t.proposedNewId===audioManifest.continentBgm.proposedNewBgmId?{targetKind:'continent',targetId:continentId}:{}),dayNight:'any'})),
 character:[],stage:[],'stage-placement':[]};
 const p=audioManifest.characters[0],head=p.faceSource,body=p.registeredFallback;
 data.asset.push(row('assetId','ASSET-P245-HEAD-SOURCE',{name:'P245頭部（骨格なし・未結合）',category:'GLB',path:head.localPath,hash:head.gitBlobSha,qualityStatus:'検証中'}),
 row('assetId','ASSET-R53-BODY-SOURCE',{name:'R53検査用身体（P245ではない）',category:'GLB',path:body.localPath,hash:body.sourceBlobSha,qualityStatus:'検証中'}));
 // Candidate evidence can be shown in character/asset screens; no runtime path or action binding.
 if(dockingCandidate){
   const d=dockingCandidate;
   invariant(d.formalPlacementAllowed===false&&d.runtimePlacementAllowed===false&&d.report?.formalPlacementAllowed===false&&d.artifact?.sha256===d.report.sha256&&d.artifact?.bytes===d.report.bytes&&d.report.bodyClips.includes('walk'),'invalid P245 candidate evidence');
   data.asset.push(row('assetId',d.assetCandidateId,{name:'P245結合候補（CI成果物・未承認）',category:'GLB',hash:d.artifact.sha256,qualityStatus:'検証中'}));
   data.character.push(row('characterId',d.characterCandidateId,{name:'P245結合候補（歩行・品質未承認）',assetId:d.assetCandidateId}));
 }
 return {data,audit,imported,dockingCandidate,roads:structuredClone(roads.roads),junctions:structuredClone(roads.stages),
   story:structuredClone(locations),geometry:manifest.worldGeometry,continentId};
}
