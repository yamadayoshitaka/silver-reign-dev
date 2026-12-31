// DD-04: durable JSON store adapter for Node; transaction persisted via temp + rename.
// Serialize all store instances sharing a path in this Node process. Multi-process locking is not provided.
import {readFile,writeFile,rename,mkdir,unlink} from "node:fs/promises";
import {dirname,basename,join,resolve} from "node:path";
import {randomUUID} from "node:crypto";
import {transact,RegistryError} from "./registry-crud.mjs";
export async function openRegistry(filePath){
 let state;
 try{state=JSON.parse(await readFile(filePath,"utf8"))}
 catch(error){if(error.code!=="ENOENT")throw error;state={records:[],tombstones:[]}}
 return state;
}
const sharedQueues=new Map();
export function createRegistryStore(filePath){
 const key=resolve(filePath);
 async function apply(op){
  const previous=sharedQueues.get(key)??Promise.resolve();
  const task=previous.catch(()=>{}).then(async()=>{
   const current=await openRegistry(filePath);
   const {state,result}=transact(current,op);
   if(op.type==="read")return result;
   await mkdir(dirname(filePath),{recursive:true});
   const tmp=join(dirname(filePath),`.${basename(filePath)}.${randomUUID()}.tmp`);
   try{await writeFile(tmp,JSON.stringify(state,null,2)+"\n",{flag:"wx"});await rename(tmp,filePath)}
   catch(error){await unlink(tmp).catch(()=>{});throw error}
   return result;
  });
  const settled=task.catch(()=>{});
  sharedQueues.set(key,settled);
  try{return await task}finally{if(sharedQueues.get(key)===settled)sharedQueues.delete(key)}
 }
 return {apply,read:()=>openRegistry(filePath)};
}
