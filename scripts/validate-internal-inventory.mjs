// Validate machine-readable internal design against actual repository files.
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import {validateInventory,assertActiveReferenceIntegrity} from "../src/core/inventory-integrity.mjs";
const root=resolve(import.meta.dirname,"..");
const inventory=JSON.parse(await readFile(resolve(root,"design/internal/asset-inventory.json"),"utf8"));
const records=inventory.records??(inventory.verifiedFiles??[]).map((r,i)=>({assetId:"FILE-"+String(i+1).padStart(3,"0"),kind:r.kind==="document"?"document":r.kind,repository:"yamadayoshitaka/silver-reign-dev",path:r.path,exists:r.exists,blobSha:r.blobSha,dependencies:[],dependents:[],externalDesignIds:[],lifecycleStatus:"active"}));
const validated=validateInventory({schemaVersion:1,records});
// Validate active required references before checking physical hashes.
assertActiveReferenceIntegrity({schemaVersion:1,records});
const index=new Map(records.map(r=>[r.assetId,r]));
let graphFailures=0;
for(const record of records){
 for(const ref of record.dependencies){
  const target=index.get(ref.targetId);
  if(!target.dependents.some(d=>d.targetId===record.assetId)){console.error("MISSING_REVERSE_REFERENCE",record.assetId,ref.targetId);graphFailures++}
 }
 for(const ref of record.dependents){
  const dependent=index.get(ref.targetId);
  if(!dependent||!dependent.dependencies.some(d=>d.targetId===record.assetId)){console.error("ORPHAN_REVERSE_REFERENCE",record.assetId,ref.targetId);graphFailures++}
 }
}
let failures=graphFailures;
// DD-02: both inventory views must describe exactly the same real files and blob bytes.
const verified=new Map();
for(const entry of inventory.verifiedFiles??[]){
 if(verified.has(entry.path)){console.error("DUPLICATE_VERIFIED_PATH",entry.path);failures++}
 verified.set(entry.path,entry);
}
for(const record of records){
 if(record.exists===false&&record.lifecycleStatus==="draft")continue;
 const entry=verified.get(record.path);
 if(!entry||entry.blobSha!==record.blobSha||entry.contentLength!==record.contentMetadata?.contentLength){
  console.error("INVENTORY_VIEW_MISMATCH",record.path);failures++;
 }
}
for(const path of verified.keys())if(!records.some(r=>r.path===path)){console.error("ORPHAN_VERIFIED_FILE",path);failures++}

const screens=JSON.parse(await readFile(resolve(root,"design/screens.json"),"utf8"));
const screenIds=new Set(screens.screens.map(s=>s.id));
for(const record of records)for(const id of record.externalDesignIds){if(!screenIds.has(id)){console.error("UNKNOWN_EXTERNAL_DESIGN_ID",record.path,id);failures++}}
console.log("externally traced files",records.filter(r=>r.externalDesignIds.length).length);

for(const r of records){if(!r.exists)continue;try{const path=resolve(root,r.path);if(!path.startsWith(root+"/"))throw Error("outside repository");const file=await readFile(path);const blob=createHash("sha1").update("blob "+file.length+"\0").update(file).digest("hex");if(blob!==r.blobSha){console.error("STALE_BLOB_SHA",r.path,r.blobSha,blob);failures++}else console.log("OK",r.path)}catch(e){console.error("MISSING_OR_INVALID",r.path,e.message);failures++}}
console.log("inventory records",validated.recordCount,"failures",failures);
if(failures)process.exitCode=1;
