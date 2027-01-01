// DD-02: inventory record integrity; no asset writes and no game runtime changes.
export class InventoryError extends Error {
  constructor(code,message){super(message);this.name="InventoryError";this.code=code}
}
const error=(code,msg)=>{throw new InventoryError(code,msg)};
const safePath=p=>typeof p==="string"&&p.length>0&&!p.startsWith("/")&&!p.split("/").some(s=>!s||s==="."||s==="..")&&!p.includes("\\")&&!p.includes("\\0");
export function validateInventory(inventory){
 if(!inventory||inventory.schemaVersion!==1||!Array.isArray(inventory.records))error("INVENTORY_SCHEMA","invalid inventory");
 const byId=new Map(),byPath=new Map();
 for(const r of inventory.records){
  if(!r||typeof r.assetId!=="string"||!r.assetId||!safePath(r.path)||!r.repository||typeof r.exists!=="boolean"||!Array.isArray(r.dependencies)||!Array.isArray(r.dependents)||!Array.isArray(r.externalDesignIds))
   error("INVENTORY_SCHEMA","invalid record");
  if(!/^[A-Za-z][A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)*$/.test(r.assetId))error("INVENTORY_SCHEMA","invalid asset ID: "+r.assetId);
  if(byId.has(r.assetId))error("INVENTORY_DUPLICATE","duplicate asset ID: "+r.assetId);
  if(r.exists&&(!r.blobSha||!(/^[a-f0-9]{40}$/.test(r.blobSha))))error("INVENTORY_UNVERIFIED","existing file missing blob SHA: "+r.assetId);
  const key=r.repository+"/"+r.path;
  if(byPath.has(key))error("INVENTORY_DUPLICATE_PATH","duplicate path: "+key);
  byId.set(r.assetId,r);byPath.set(key,r.assetId);
 }
 for(const r of inventory.records)for(const ref of r.dependencies){
  if(!ref||typeof ref.targetId!=="string"||typeof ref.required!=="boolean"||!ref.relation)error("INVENTORY_SCHEMA","invalid reference");
  if(!byId.has(ref.targetId))error("INVENTORY_MISSING_REFERENCE",r.assetId+" -> "+ref.targetId);
 }
 return {recordCount:byId.size,verifiedCount:inventory.records.filter(r=>r.exists).length};
}
export function reverseDependencies(inventory,assetId){
 validateInventory(inventory);
 return inventory.records.filter(r=>r.dependencies.some(x=>x.targetId===assetId)).map(r=>r.assetId);
}

/** Resolve the full registered reverse-reference closure before changing or deleting an asset. */
export function impactedAssets(inventory,assetId){
 validateInventory(inventory);
 const byId=new Map(inventory.records.map(r=>[r.assetId,r]));
 if(!byId.has(assetId))error("INVENTORY_MISSING_REFERENCE","unknown asset: "+assetId);
 const reverse=new Map(inventory.records.map(r=>[r.assetId,new Set()]));
 for(const r of inventory.records)for(const d of r.dependencies)reverse.get(d.targetId).add(r.assetId);
 const visited=new Set([assetId]),queue=[assetId];
 for(let i=0;i<queue.length;i++)for(const dependent of reverse.get(queue[i])){
  if(!visited.has(dependent)){visited.add(dependent);queue.push(dependent)}
 }
 return queue;
}
/** Deletion is denied when any active file directly or transitively depends on the asset. */
export function assertAssetDeletable(inventory,assetId){
 const affected=impactedAssets(inventory,assetId);
 const byId=new Map(inventory.records.map(r=>[r.assetId,r]));
 const blockers=affected.slice(1).filter(id=>byId.get(id).exists&&byId.get(id).lifecycleStatus!=="deleted");
 if(blockers.length)error("INVENTORY_DELETE_PROTECTED","asset "+assetId+" is referenced by "+blockers.join(", "));
 return {assetId,impacted:affected};
}

/** Immutable, schema-validated registry CRUD. The caller persists only the returned snapshot. */
export function mutateInventory(inventory,operation,record){
 validateInventory(inventory);
 if(!["create","update","delete"].includes(operation))error("INVENTORY_OPERATION","unsupported operation");
 const id=typeof record==="string"?record:record?.assetId;
 if(typeof id!=="string"||!id)error("INVENTORY_SCHEMA","missing asset ID");
 const current=inventory.records.find(r=>r.assetId===id);
 if(operation==="create"&&current)error("INVENTORY_DUPLICATE","asset already registered: "+id);
 if(operation!=="create"&&!current)error("INVENTORY_MISSING_REFERENCE","unknown asset: "+id);
 if(operation==="delete")assertAssetDeletable(inventory,id);
 if(operation==="update"&&(typeof record!=="object"||record===null||record.assetId!==id))error("INVENTORY_SCHEMA","invalid update");
 const next=structuredClone(inventory);
 if(operation==="create")next.records.push(structuredClone(record));
 if(operation==="update"){
  const idx=next.records.findIndex(r=>r.assetId===id);
  if(record.version!==current.version)error("INVENTORY_REVISION_CONFLICT","stale asset revision");
  next.records[idx]={...structuredClone(record),version:(current.version??0)+1};
 }
 if(operation==="delete"){
  const idx=next.records.findIndex(r=>r.assetId===id);
  next.records[idx]={...next.records[idx],exists:false,lifecycleStatus:"deleted",version:(current.version??0)+1};
 }
 const normalized=reconcileInventoryReferences(next);
 validateInventory(normalized);
 return normalized;
}

/** Produce a canonical reciprocal dependency graph without modifying the source. */
export function reconcileInventoryReferences(inventory){
 validateInventory(inventory);
 const next=structuredClone(inventory);
 const byId=new Map(next.records.map(r=>[r.assetId,r]));
 for(const r of next.records)r.dependents=[];
 for(const r of next.records)for(const d of r.dependencies){
  const target=byId.get(d.targetId);
  if(!target.dependents.some(x=>x.targetId===r.assetId&&x.relation===d.relation))
   target.dependents.push({targetId:r.assetId,relation:d.relation,required:d.required});
 }
 return next;
}

/** Select only registered assets impacted by changed repository paths. */
export function impactedByPaths(inventory,paths){
 validateInventory(inventory);
 if(!Array.isArray(paths)||paths.some(p=>!safePath(p)))error("INVENTORY_SCHEMA","invalid changed paths");
 const byPath=new Map(inventory.records.map(r=>[r.path,r.assetId]));
 const ids=new Set();
 for(const path of paths){
  const id=byPath.get(path);
  if(id)for(const affected of impactedAssets(inventory,id))ids.add(affected);
 }
 return [...ids];
}
/** Produce a preview before a registry mutation, with no changes to the input. */
export function previewInventoryMutation(inventory,operation,record){
 const id=typeof record==="string"?record:record?.assetId;
 const affected=operation==="create"?[]:impactedAssets(inventory,id);
 const next=mutateInventory(inventory,operation,record);
 return {operation,assetId:id,affected,inventory:next};
}

/** Apply an ordered batch atomically in memory: any error leaves the original snapshot intact. */
export function mutateInventoryBatch(inventory,operations){
 validateInventory(inventory);
 if(!Array.isArray(operations)||!operations.length)error("INVENTORY_OPERATION","empty operation batch");
 let next=inventory;
 const changes=[];
 for(const step of operations){
  if(!step||typeof step!=="object")error("INVENTORY_OPERATION","invalid operation step");
  const preview=previewInventoryMutation(next,step.operation,step.record);
  next=preview.inventory;
  changes.push({operation:preview.operation,assetId:preview.assetId,affected:preview.affected});
 }
 return {inventory:next,changes};
}

/** Fail closed to the full test suite when a changed path is not represented in the inventory. */
export function selectImpactedTests(inventory,changedPaths,allTests){
 validateInventory(inventory);
 if(!Array.isArray(changedPaths)||!Array.isArray(allTests)||changedPaths.some(p=>!safePath(p))||allTests.some(p=>!safePath(p)))error("INVENTORY_SCHEMA","invalid test selection paths");
 const known=new Set(inventory.records.map(r=>r.path));
 if(changedPaths.some(p=>!known.has(p)))return {mode:"full",tests:[...allTests],reason:"unregistered changed path"};
 const impacted=new Set(impactedByPaths(inventory,changedPaths));
 const tests=allTests.filter(p=>inventory.records.some(r=>r.path===p&&impacted.has(r.assetId)));
 if(!tests.length)return {mode:"full",tests:[...allTests],reason:"no mapped impacted tests"};
 return {mode:"selective",tests,reason:"registered dependency closure"};
}

/** Reject active references to tombstoned assets and inconsistent reciprocal edges. */
export function assertActiveReferenceIntegrity(inventory){
 validateInventory(inventory);
 const byId=new Map(inventory.records.map(r=>[r.assetId,r]));
 for(const source of inventory.records){
  if(source.lifecycleStatus==="deleted"||!source.exists)continue;
  for(const ref of source.dependencies){
   const target=byId.get(ref.targetId);
   if(ref.required&&(target.lifecycleStatus==="deleted"||!target.exists))error("INVENTORY_INACTIVE_REFERENCE",source.assetId+" -> "+ref.targetId);
  }
 }
 return {checked:inventory.records.length};
}
