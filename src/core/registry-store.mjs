// DD-04: durable JSON store adapter for Node; transaction persisted via temp + rename.
// Serialize all store instances sharing a path in this Node process. Cross-process writes use an exclusive lock directory.
import {readFile,writeFile,rename,mkdir,unlink,rmdir} from "node:fs/promises";
import {dirname,basename,join,resolve} from "node:path";
import {randomUUID} from "node:crypto";
import {hostname} from "node:os";
// A killed child may remain a zombie until its parent reaps it; kill(pid, 0) still succeeds.
async function isZombie(pid){
 if(process.platform!=="linux")return false;
 try{const stat=await readFile(`/proc/${pid}/stat`,"utf8");return /^\s*Z\s/.test(stat.slice(stat.lastIndexOf(")")+1))}
 catch{return false}
}
import {transact,inspectUpdate,RegistryError} from "./registry-crud.mjs";
export async function openRegistry(filePath){
 let state;
 try{state=JSON.parse(await readFile(filePath,"utf8"))}
 catch(error){if(error.code!=="ENOENT")throw error;state={records:[],tombstones:[]}}
 return state;
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function recoverOrphan(lock){
 const owner=join(lock,"owner.json");let info;
 try{info=JSON.parse(await readFile(owner,"utf8"))}catch(e){
  return false;
 }
 if(info){
  if(info.hostname!==hostname()||!Number.isSafeInteger(info.pid)||info.pid<=0)return false;
  try{process.kill(info.pid,0);if(!(await isZombie(info.pid)))return false}catch(e){if(e.code!=="ESRCH")return false}
  if(Date.now()-info.createdAt<2000)return false;
  await unlink(owner).catch(()=>{});
 }
 try{await rmdir(lock);return true}catch{return false}
}
export async function withFileLock(key,work){
 const lock=key+".lock";await mkdir(dirname(key),{recursive:true});
 const deadline=Date.now()+15000;
 for(;;){
  try{
   await mkdir(lock);
   try{await writeFile(join(lock,"owner.json"),JSON.stringify({pid:process.pid,hostname:hostname(),createdAt:Date.now()}),{flag:"wx"})}
   catch(e){await rmdir(lock).catch(()=>{});throw e}
   break;
  }catch(e){
   if(e.code!=="EEXIST")throw e;
   await recoverOrphan(lock).catch(()=>{});
   if(Date.now()>deadline)throw new RegistryError("LOCK_TIMEOUT","registry lock timed out");
   await wait(25);
  }
 }
 try{return await work()}finally{
  await unlink(join(lock,"owner.json")).catch(()=>{});
  await rmdir(lock).catch(()=>{});
 }
}
const sharedQueues=new Map();
export function createRegistryStore(filePath){
 const key=resolve(filePath);
 async function apply(op){
  const previous=sharedQueues.get(key)??Promise.resolve();
  const task=previous.catch(()=>{}).then(()=>withFileLock(key,async()=>{
   const current=await openRegistry(filePath);
   const {state,result}=transact(current,op);
   if(op.type==="read")return result;
   await mkdir(dirname(filePath),{recursive:true});
   const tmp=join(dirname(filePath),`.${basename(filePath)}.${randomUUID()}.tmp`);
   try{await writeFile(tmp,JSON.stringify(state,null,2)+"\n",{flag:"wx"});await rename(tmp,filePath)}
   catch(error){await unlink(tmp).catch(()=>{});throw error}
   return result;
  }));
  const settled=task.catch(()=>{});
  sharedQueues.set(key,settled);
  try{return await task}finally{if(sharedQueues.get(key)===settled)sharedQueues.delete(key)}
 }
 // Impact previews must observe a committed snapshot, never an in-flight rename.\n // The same cross-process lock used by writes prevents stale master impact reports.\n return {apply,read:()=>openRegistry(filePath),inspectUpdate:async(id,patch)=>withFileLock(key,async()=>inspectUpdate(await openRegistry(filePath),id,patch))};
}
