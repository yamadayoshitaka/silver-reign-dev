// Transactional registry mutations: validate all steps, then atomically replace the inventory file.
import {readFile,writeFile,rename,unlink,mkdir,rmdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {mutateInventoryBatch,validateInventory,assertActiveReferenceIntegrity} from '../src/core/inventory-integrity.mjs';
const root=resolve(import.meta.dirname,'..');
const registry=process.env.INVENTORY_TEST_FILE&&process.env.NODE_ENV==='test'?resolve(process.env.INVENTORY_TEST_FILE):resolve(root,'design/internal/asset-inventory.json');
const requestPath=process.argv[2];
if(!requestPath||process.argv.length!==3)throw Error('Usage: node scripts/apply-inventory-mutations.mjs <operations.json>');
const request=JSON.parse(await readFile(resolve(process.cwd(),requestPath),'utf8'));
const originalBytes=await readFile(registry);
const originalSha=createHash('sha256').update(originalBytes).digest('hex');
const before=JSON.parse(originalBytes.toString('utf8'));
// Accept browser-exported drafts only through explicit inventory record translation.
// Reject unknown fields rather than silently treating a browser-only ID as a persisted asset.
function normalizeOperations(input,inventory){
 if(input?.format!=="silver-reign-shared-operations"){
  if(input?.format!==undefined||!Array.isArray(input?.operations)||input.operations.length===0||input.operations.length>1000)throw Error("INVENTORY_REQUEST_INVALID");
  return input.operations;
 }
 if(input.operations?.length>1000)throw Error("SHARED_DRAFT_LIMIT");
 if(input.schemaVersion!==1||input.source!=="browser-local-draft"||input.applied!==false||!Array.isArray(input.operations)||!input.operations.length)throw Error("SHARED_DRAFT_INVALID");
 const current=new Map(inventory.records.map(r=>[r.assetId,r]));
 if(input.operations.some(step=>step?.type==="delete")&&input.confirmDestructive!==true)throw Error("SHARED_DRAFT_DELETE_APPROVAL_REQUIRED");
 return input.operations.map(step=>{
  if(!step||!["create","update","delete"].includes(step.type))throw Error("SHARED_DRAFT_OPERATION");
  if(Object.keys(step).some(key=>!["type","record","id","expectedVersion","patch"].includes(key)))throw Error("SHARED_DRAFT_UNKNOWN_FIELD");
  if(step.type==="create"){
   if(step.id!==undefined||step.patch!==undefined||step.expectedVersion!==undefined)throw Error("SHARED_DRAFT_UNKNOWN_FIELD");
   const record=step.record;
   if(!record||record.id!==record.assetId||!record.path||!record.repository||!Array.isArray(record.dependencies)||!Array.isArray(record.dependents)||!Array.isArray(record.externalDesignIds)||record.exists!==false)throw Error("SHARED_DRAFT_ASSET_SCHEMA");
   const created={...record,version:record.version??1};delete created.id;
   current.set(created.assetId,created);
   return {operation:"create",record:created};
  }
  const id=step.id;
  if(typeof id!=="string"||!current.has(id))throw Error("SHARED_DRAFT_UNKNOWN_ASSET");
  if(step.type==="delete"){if(step.record!==undefined||step.patch!==undefined||step.expectedVersion!==current.get(id).version)throw Error("SHARED_DRAFT_DELETE_REVISION_OR_FIELDS");current.set(id,{...current.get(id),exists:false,lifecycleStatus:"deleted",version:(current.get(id).version??0)+1});return {operation:"delete",record:id}}
  const prior=current.get(id);
  if(step.expectedVersion!==prior.version||!step.patch||typeof step.patch!=="object"||Array.isArray(step.patch)||["assetId","path","repository","version","blobSha","exists"].some(k=>Object.hasOwn(step.patch,k)))throw Error("SHARED_DRAFT_REVISION_OR_PATCH");
  const updated={...prior,...step.patch,assetId:id,version:prior.version};
  current.set(id,{...updated,version:(prior.version??0)+1});
  return {operation:"update",record:updated};
 });
}
const {inventory,changes}=mutateInventoryBatch(before,normalizeOperations(request,before));
validateInventory(inventory);
assertActiveReferenceIntegrity(inventory);
if(process.env.INVENTORY_MUTATION_DRY_RUN!=='0'){
 console.log(JSON.stringify({dryRun:true,changes},null,2));
}else{
 const tmp=registry+'.tmp-'+process.pid;
 const lock=registry+'.lock';
 const retries=Number(process.env.INVENTORY_LOCK_RETRIES??0);
 if(!Number.isInteger(retries)||retries<0||retries>5)throw Error('INVENTORY_LOCK_RETRIES must be 0..5');
 for(let attempt=0;;attempt++){
  try{await mkdir(lock);break}
  catch(e){if(e.code!=='EEXIST'||attempt>=retries)throw e;await sleep(100*(attempt+1))}
 }
 try{
  const latest=await readFile(registry,'utf8');
  if(createHash('sha256').update(latest).digest('hex')!==originalSha)throw Error('INVENTORY_REVISION_CONFLICT: inventory changed during preparation');
  await writeFile(tmp,JSON.stringify(inventory,null,2)+'\n',{flag:'wx'});
  await rename(tmp,registry);
 }catch(e){await unlink(tmp).catch(()=>{});throw e}
 finally{await rmdir(lock)}
 console.log(JSON.stringify({saved:true,changes},null,2));
}
