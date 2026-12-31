// DD-07/09: stage revision persistence. The saved 2D document is the only 3D source.
import {readFile,writeFile,rename,mkdir,unlink} from "node:fs/promises";
import {dirname,basename,join} from "node:path";
import {randomUUID} from "node:crypto";
import {saveStage,derive3D} from "../../prototype/data-driven/stage-core.mjs";
const queues=new Map();
export async function loadSavedStage(path){
 try{return JSON.parse(await readFile(path,"utf8"))}
 catch(e){if(e.code==="ENOENT")return null;throw e}
}
export async function commitStage(path,draft,masters){
 const prior=queues.get(path)??Promise.resolve();
 const job=prior.catch(()=>{}).then(async()=>{
  const previous=await loadSavedStage(path);
  const saved=saveStage(draft,previous,masters);
  await mkdir(dirname(path),{recursive:true});
  const tmp=join(dirname(path),`.${basename(path)}.${randomUUID()}.tmp`);
  try{await writeFile(tmp,JSON.stringify(saved,null,2)+"\n",{flag:"wx"});await rename(tmp,path)}
  catch(e){await unlink(tmp).catch(()=>{});throw e}
  return {saved,scene:derive3D(saved,masters)};
 });
 queues.set(path,job);
 try{return await job}finally{if(queues.get(path)===job)queues.delete(path)}
}
export async function loadSceneFromSavedStage(path,masters){
 const saved=await loadSavedStage(path);
 return derive3D(saved,masters);
}
