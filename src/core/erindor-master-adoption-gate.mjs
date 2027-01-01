// Formal-adoption gate for DEV2 migration. Never treats a copied source ID as an approved master.
const assert=(ok,message)=>{if(!ok)throw Error("Master adoption: "+message)};
const index=(rows,kind)=>{const map=new Map();for(const row of rows){assert(typeof row?.id==="string"&&row.id.length,kind+" missing ID");assert(!map.has(row.id),kind+" duplicate "+row.id);map.set(row.id,row)}return map};
export function auditErindorMasterAdoption({migration,masters,placements,sourceManifest}){
 assert(migration?.counts&&migration?.idMap,"missing validated migration");
 assert(sourceManifest?.source?.commitSha===migration.provenance?.commitSha,"source commit mismatch");
 const catalog=index(masters??[],"master"),instances=index(placements??[],"placement");
 const issues=[],used=new Set();
 const categories=[["basePlacements","basePlacements","bases"],["materials","materials","materials"],["layer3","layer3Definitions","layer3"],["roads","roads","roads"]];
 for(const [key,countKey,kind] of categories){
  const sourceIds=migration.idMap[key]??[];
  assert(sourceIds.length===migration.counts[countKey],kind+" source count mismatch");
  for(const sourceId of sourceIds){
   const matches=[...instances.values()].filter(p=>p.kind===kind&&p.sourceId===sourceId);
   if(matches.length!==1){issues.push({kind,sourceId,reason:matches.length?"duplicate-instance":"missing-instance"});continue}
   const p=matches[0],master=catalog.get(p.masterId);
   if(!master){issues.push({kind,sourceId,reason:"missing-master"});continue}
   if(master.kind!==kind||master.status!=="approved"||!master.assetPath||master.licenseStatus!=="verified"){
    issues.push({kind,sourceId,reason:"master-not-approved"});continue
   }
   if(!p.saved2dRevision||p.saved2dRevision<1){issues.push({kind,sourceId,reason:"not-saved-in-2d"});continue}
   used.add(p.id);
  }
 }
 for(const p of instances.values())if(!used.has(p.id)&&!issues.some(i=>i.sourceId===p.sourceId))issues.push({kind:p.kind,sourceId:p.sourceId,reason:"unmapped-instance"});
 const expected=categories.reduce((n,[,countKey])=>n+migration.counts[countKey],0);
 return {sourceCommit:migration.provenance.commitSha,expected,accepted:used.size,rejected:issues.length,ready:issues.length===0&&used.size===expected,issues};
}
export function assertReadyFor3D(report){assert(report?.ready===true&&report.accepted===report.expected,"unapproved or unsaved placements cannot render");return true}
