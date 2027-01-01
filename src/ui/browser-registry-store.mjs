// DD-04/06: persistent browser registry adapter. Synchronous localStorage transactions.
import {transact,inspectUpdate} from "../core/registry-crud.mjs";
import {exportRegistrySnapshot,importRegistrySnapshot} from "./registry-transfer.mjs";
export function createBrowserRegistryStore({storage,key="silver-reign-registry-v1",verifyRemoteReceipt}){
 if(!storage?.getItem||!storage?.setItem||typeof key!=="string"||!key)throw Error("browser storage and nonempty key required");
 function read(){const raw=storage.getItem(key);return raw?JSON.parse(raw):{records:[],tombstones:[]}}
 function write(state){const serialized=JSON.stringify(state);storage.setItem(key,serialized)}
 const pendingKey=key+"-pending-shared-operations";
 function pending(){const raw=storage.getItem(pendingKey);const operations=raw?JSON.parse(raw):[];if(!Array.isArray(operations)||operations.length>1000||operations.some(op=>!op||typeof op!=="object"||!["create","update","delete"].includes(op.type)))throw Error("invalid pending shared operations");return operations}
 async function exportSharedOperations({assetMetadata={},confirmRemoteCommit=false,confirmDestructive=false}={}){
  const operations=pending().map(op=>{
   if(op.type!=="create")return structuredClone(op);
   const id=op.record?.id,metadata=assetMetadata[id];
   if(!metadata)return structuredClone(op);
   if(!metadata||typeof metadata!=="object"||Array.isArray(metadata)||Object.keys(metadata).some(k=>!["path","repository","dependencies","dependents","externalDesignIds"].includes(k))||typeof metadata.path!=="string"||!metadata.path||metadata.path.startsWith("/")||metadata.path.split("/").includes("..")||metadata.repository!=="yamadayoshitaka/silver-reign-dev"||!["dependencies","dependents","externalDesignIds"].every(k=>Array.isArray(metadata[k])&&metadata[k].every(x=>typeof x==="string"&&x.length>0)))throw Error("SHARED_DRAFT_ASSET_METADATA_REQUIRED: "+id);
   return {type:"create",record:{...op.record,...metadata,id,assetId:id,exists:false,version:1,lifecycleStatus:"draft"}};
  });
  return JSON.stringify({format:"silver-reign-shared-operations",schemaVersion:1,source:"browser-local-draft",applied:false,...(confirmRemoteCommit?{confirmRemoteCommit:true}:{}),...(confirmDestructive?{confirmDestructive:true}:{}),operations},null,2)+"\n";
 }
 async function apply(op){
  const original=storage.getItem(key);
  const {state,result}=transact(original?JSON.parse(original):{records:[],tombstones:[]},op);
  if(op.type!=="read"){
   const operations=pending();
   if(operations.length>=1000)throw Error("shared operation journal limit reached; export and reconcile before continuing");
   const next=[...operations,structuredClone(op)];
   const previous=storage.getItem(key);
   if(previous!==original)throw Error("REGISTRY_CONFLICT: local registry changed during transaction");
   const journalSnapshot=storage.getItem(pendingKey);
   if((journalSnapshot?JSON.stringify(JSON.parse(journalSnapshot)):JSON.stringify([]))!==JSON.stringify(operations))throw Error("REGISTRY_CONFLICT: pending journal changed during transaction");
   write(state);
   try{storage.setItem(pendingKey,JSON.stringify(next))}
   catch(error){try{if(previous===null&&storage.removeItem)storage.removeItem(key);else if(previous!==null)storage.setItem(key,previous)}catch{throw Error("REGISTRY_PARTIAL_WRITE: local rollback failed")}throw error}
  }
  return result;
 }
 async function exportSnapshot(){return exportRegistrySnapshot(read())}
 async function acknowledgeSharedOperations({expectedOperations,remoteReceipt}={}){
  if(!remoteReceipt||remoteReceipt.repository!=="yamadayoshitaka/silver-reign-dev"||remoteReceipt.branch!=="dev-walk3d"||!(/^[a-f0-9]{40}$/.test(remoteReceipt.commitSha??""))||remoteReceipt.applied!==true)throw Error("verified development-branch remote receipt required");
  if(!Array.isArray(expectedOperations))throw Error("explicit applied operation acknowledgement required");
  const current=pending();
  if(JSON.stringify(current)!==JSON.stringify(expectedOperations))throw Error("REGISTRY_CONFLICT: shared operation journal changed");
  if(typeof verifyRemoteReceipt!=="function"||await verifyRemoteReceipt({remoteReceipt,expectedOperations:structuredClone(current)})!==true)throw Error("REGISTRY_REMOTE_UNVERIFIED: verified remote inventory evidence required");
  // Remote verification awaits a network response; do not discard newer local drafts.
  if(JSON.stringify(pending())!==JSON.stringify(current))throw Error("REGISTRY_CONFLICT: pending journal changed during remote verification");
  storage.setItem(pendingKey,"[]");
  return {acknowledged:current.length};
 }
 async function importSnapshot(json){const state=importRegistrySnapshot(json);write(state);return state}
 return {read:async()=>read(),inspectUpdate:async(id,patch)=>inspectUpdate(read(),id,patch),apply,exportSnapshot,importSnapshot,exportSharedOperations,acknowledgeSharedOperations,readPendingSharedOperations:async()=>structuredClone(pending())};
}

// INF-03: verify receipt against the actual public development branch and committed inventory.
export async function verifySharedRegistryReceipt({remoteReceipt,expectedOperations,fetchImpl=globalThis.fetch,cryptoImpl=globalThis.crypto}){
 if(!remoteReceipt||!Array.isArray(expectedOperations)||!expectedOperations.length||typeof fetchImpl!=="function"||!cryptoImpl?.subtle)return false;
 const {commitSha,inventorySha256,operationCount}=remoteReceipt;
 if(!/^[a-f0-9]{40}$/.test(commitSha??"")||!/^[a-f0-9]{64}$/.test(inventorySha256??"")||operationCount!==expectedOperations.length)return false;
 const base="https://api.github.com/repos/yamadayoshitaka/silver-reign-dev",headers={Accept:"application/vnd.github+json"};
 try{
  const branch=await fetchImpl(base+"/branches/dev-walk3d",{headers,cache:"no-store"});
  if(!branch.ok)return false;
  const currentHead=(await branch.json()).commit?.sha;
  if(!/^[a-f0-9]{40}$/.test(currentHead??""))return false;
  if(currentHead!==commitSha){
   const comparison=await fetchImpl(base+"/compare/"+commitSha+"..."+currentHead,{headers,cache:"no-store"});
   if(!comparison.ok||!["ahead","identical"].includes((await comparison.json()).status))return false;
  }
  const file=await fetchImpl(base+"/contents/design/internal/asset-inventory.json?ref="+commitSha,{headers,cache:"no-store"});
  if(!file.ok)return false;
  const response=await file.json();
  if(response.encoding!=="base64"||typeof response.content!=="string")return false;
  const bytes=Uint8Array.from(atob(response.content.replace(/\\s/g,"")),c=>c.charCodeAt(0));
  const digest=Array.from(new Uint8Array(await cryptoImpl.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
  if(digest!==inventorySha256)return false;
  const inventory=JSON.parse(new TextDecoder().decode(bytes));
  return expectedOperations.every(op=>{
   const id=op.type==="create"?op.record?.id:op.id;
   const record=inventory.records?.find(x=>x.assetId===id);
   if(op.type==="delete")return record?.lifecycleStatus==="deleted";
   if(op.type==="create")return record?.assetId===id&&record.repository==="yamadayoshitaka/silver-reign-dev";
   return op.type==="update"&&Number.isInteger(op.expectedVersion)&&record?.version>op.expectedVersion;
  });
 }catch{return false}
}
