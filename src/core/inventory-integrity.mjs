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
