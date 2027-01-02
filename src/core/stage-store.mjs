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
 if(typeof saved?.stageId!=='string'||!saved.stageId.trim()||!Number.isSafeInteger(saved.revision)||saved.revision<1)throw Error('Saved stage revision required for derivation');
 const revisionKey=saved.stageId+':'+saved.revision;
 return [
  {id:revisionKey+':optimize',dependsOn:[],kind:'optimize'},
  {id:revisionKey+':collider',dependsOn:[revisionKey+':optimize'],kind:'collider'},
  {id:revisionKey+':scene',dependsOn:[revisionKey+':collider'],kind:'scene'}
 ];
}
export async function commitStage(path,draft,masters,{dispatch,eventId}={}){
 if((dispatch===undefined)!==(eventId===undefined))throw Error('Stage save event requires both dispatcher and registered event ID');
 if(dispatch!==undefined&&(typeof dispatch!=='function'||typeof eventId!=='string'||!eventId.trim()))throw Error('Invalid stage save event binding');
 const key=resolve(path);
 const prior=queues.get(key)??Promise.resolve();
 const job=prior.catch(()=>{}).then(()=>withFileLock(key,async()=>{
  const previous=await loadSavedStage(path);
  const saved=saveStage(draft,previous,masters);
  const scene=derive3D(saved,masters);
  const derivationJobs=stageDerivationJobs(saved);
  await mkdir(dirname(path),{recursive:true});
  const tmp=join(dirname(path),`.${basename(path)}.${randomUUID()}.tmp`);
  try{await writeFile(tmp,JSON.stringify(saved,null,2)+"\n",{flag:"wx"});await rename(tmp,path)}
  catch(e){await unlink(tmp).catch(()=>{});throw e}
  return {saved,scene,derivationJobs};
 }));
 queues.set(key,job);
 try{
  const result=await job;
  // The saved revision is authoritative; event/program IDs come from the caller's registry.
  // Dispatch only after persistence and outside the file lock to avoid reentrant deadlocks.
  if(dispatch)await dispatch(eventId,{stageId:result.saved.stageId,sourceRevision:result.saved.revision,derivationJobs:result.derivationJobs,saved:result.saved,scene:result.scene});
  return result;
 }finally{if(queues.get(key)===job)queues.delete(key)}
}
export async function loadSceneFromSavedStage(path,masters){
 return withFileLock(resolve(path),async()=>{
  const saved=await loadSavedStage(path);
  if(!saved)throw Error('No saved stage for scene derivation');
  return derive3D(saved,masters);
 });
}

/**
 * Prepare the adjacent saved-2D region before movement. No unsaved draft or
 * unregistered object can be introduced through this path.
 */
export async function prefetchSavedStageRegion(path,masters,{x,z,radius=1,expectedRevision}={}){
 if(![x,z,radius].every(Number.isFinite)||radius<=0||radius>10000)throw Error('Invalid prefetch focus');
 const saved=await withFileLock(resolve(path),()=>loadSavedStage(path));
 if(!saved||!Number.isSafeInteger(saved.revision)||saved.revision<1)throw Error('Saved stage revision required for prefetch');
 if(expectedRevision!==undefined&&(!Number.isSafeInteger(expectedRevision)||saved.revision!==expectedRevision))throw Error('Stale prefetch revision');
 const scene=derive3D(saved,masters);
 const inRange=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z)&&Math.abs(p.x-x)<=radius&&Math.abs(p.z-z)<=radius;
 const terrain=scene.terrain??scene.cells??[];
 if(!Array.isArray(terrain)||!Array.isArray(scene.objects??[]))throw Error('Invalid derived scene');
 const cells=terrain.filter(inRange);
 const objects=(scene.objects??[]).filter(o=>inRange(o.transform));
 // Refuse a movement prefetch that cannot provide any registered collision surface.
 if(!cells.length)throw Error('No saved terrain in prefetch region');
 return {stageId:saved.stageId,sourceRevision:saved.revision,focus:{x,z,radius},cells,objects,derivationJobs:stageDerivationJobs(saved)};
}

// A prefetch ticket is bound to a committed stage revision and must be checked
// immediately before applying movement. It never authorizes draft-derived data.
export async function validatePrefetchedStageMovement(path,ticket,{targetX,targetZ}={}){
 if(!ticket||!Number.isSafeInteger(ticket.sourceRevision)||ticket.sourceRevision<1||typeof ticket.stageId!=='string'||!ticket.stageId.trim())throw Error('Invalid prefetch ticket');
 if(!Number.isFinite(targetX)||!Number.isFinite(targetZ))throw Error('Invalid movement destination');
 if(!ticket.focus||![ticket.focus.x,ticket.focus.z,ticket.focus.radius].every(Number.isFinite)||ticket.focus.radius<=0||ticket.focus.radius>10000)throw Error('Invalid prefetch ticket focus');
 if(Math.abs(targetX-ticket.focus.x)>ticket.focus.radius||Math.abs(targetZ-ticket.focus.z)>ticket.focus.radius)throw Error('Movement outside prefetched region');
 const saved=await withFileLock(resolve(path),()=>loadSavedStage(path));
 if(!saved||saved.stageId!==ticket.stageId||saved.revision!==ticket.sourceRevision)throw Error('Stale movement prefetch');
 const match=Array.isArray(ticket.cells)&&ticket.cells.some(c=>c.x===targetX&&c.z===targetZ&&typeof c.masterId==='string'&&saved.cells?.some(v=>v.x===c.x&&v.z===c.z&&v.baseId===c.masterId));
 if(!match)throw Error('Movement target not covered by saved terrain prefetch');
 return {stageId:saved.stageId,sourceRevision:saved.revision,targetX,targetZ,authorized:true};
}
