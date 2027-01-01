// DD-07/09: stage revision persistence. The saved 2D document is the only 3D source.
import {readFile,writeFile,rename,mkdir,unlink} from "node:fs/promises";
import {dirname,basename,join,resolve} from "node:path";
import {withFileLock} from "./registry-store.mjs";
import {randomUUID} from "node:crypto";
import {saveStage,derive3D} from "../../prototype/data-driven/stage-core.mjs";
const queues=new Map();
export async function loadSavedStage(path){
 try{return JSON.parse(await readFile(path,"utf8"))}
 catch(e){if(e.code==="ENOENT")return null;throw e}
}
export function stageDerivationJobs(saved){
 if(!saved?.stageId||!Number.isSafeInteger(saved.revision)||saved.revision<1)throw Error('Saved stage revision required for derivation');
 const revisionKey=saved.stageId+':'+saved.revision;
 return [
  {id:revisionKey+':optimize',dependsOn:[],kind:'optimize'},
  {id:revisionKey+':collider',dependsOn:[revisionKey+':optimize'],kind:'collider'},
  {id:revisionKey+':scene',dependsOn:[revisionKey+':collider'],kind:'scene'}
 ];
}
export async function commitStage(path,draft,masters){
 const key=resolve(path);
 const prior=queues.get(key)??Promise.resolve();
 const job=prior.catch(()=>{}).then(()=>withFileLock(key,async()=>{
  const previous=await loadSavedStage(path);
  const saved=saveStage(draft,previous,masters);
  await mkdir(dirname(path),{recursive:true});
  const tmp=join(dirname(path),`.${basename(path)}.${randomUUID()}.tmp`);
  try{await writeFile(tmp,JSON.stringify(saved,null,2)+"\n",{flag:"wx"});await rename(tmp,path)}
  catch(e){await unlink(tmp).catch(()=>{});throw e}
  return {saved,scene:derive3D(saved,masters),derivationJobs:stageDerivationJobs(saved)};
 }));
 queues.set(key,job);
 try{return await job}finally{if(queues.get(key)===job)queues.delete(key)}
}
export async function loadSceneFromSavedStage(path,masters){
 const saved=await loadSavedStage(path);
 return derive3D(saved,masters);
}
