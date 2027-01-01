// DD-02: inventory record integrity; no asset writes and no game runtime changes.
export class InventoryError extends Error {
  constructor(code,message){super(message);this.name="InventoryError";this.code=code}
}
const error=(code,msg)=>{throw new InventoryError(code,msg)};
const safePath=p=>typeof p==="string"&&p.length>0&&!p.startsWith("/")&&!p.split("/").includes("..")&&!p.includes("\\");
export function validateInventory(inventory){
 if(!inventory||inventory.schemaVersion!==1||!Array.isArray(inventory.records))error("INVENTORY_SCHEMA","invalid inventory");
 const byId=new Map(),byPath=new Map();
 for(const r of inventory.records){
  if(!r||typeof r.assetId!=="string"||!r.assetId||!safePath(r.path)||!r.repository||typeof r.exists!=="boolean"||!Array.isArray(r.dependencies)||!Array.isArray(r.dependents)||!Array.isArray(r.externalDesignIds))
   error("INVENTORY_SCHEMA","invalid record");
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
