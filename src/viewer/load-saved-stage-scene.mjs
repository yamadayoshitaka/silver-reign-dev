// DD-09: one-way stage save -> derived scene -> registered asset render plan -> Three.js.
import {loadSceneFromSavedStage,commitStage} from "../core/stage-store.mjs";
import {createEventDispatcher} from "../core/event-dispatcher.mjs";
import {buildSceneRenderPlan} from "../core/scene-render-plan.mjs";
import {renderRegisteredScene} from "./render-scene-three.mjs";
export async function displaySavedStage({stageFile,masters,registry,THREE,GLTFLoader,scene,assetBaseUrl=""}){
 if(typeof stageFile!=="string"||!stageFile)throw Error("stageFile required");
 const derived=await loadSceneFromSavedStage(stageFile,masters);
 const plan=buildSceneRenderPlan(derived,registry);
 const rendered=await renderRegisteredScene({THREE,GLTFLoader,scene,plan,assetBaseUrl});
 return {stageId:plan.stageId,sourceRevision:plan.sourceRevision,rendered,plan};
}

/**
 * Registered stage-save event handler for a live 3D scene. The dispatcher resolves
 * event/program IDs from JSON; this adapter only handles the validated saved revision.
 * Rebuild before disposing the previous render so a failed update leaves it visible.
 */
export function createSavedStageRenderHandler({stageFile,masters,registry,THREE,GLTFLoader,scene,assetBaseUrl=""}){
 let active=null,revision=null;
 let pending=Promise.resolve();
 const apply=async ({payload})=>{
  if(!payload||typeof payload.stageId!=="string"||!Number.isSafeInteger(payload.sourceRevision)||payload.sourceRevision<1)throw Error("Registered saved stage event requires revision");
  if(revision!==null&&payload.sourceRevision<=revision)throw Error('Stale saved stage render event');
  const next=await displaySavedStage({stageFile,masters,registry,THREE,GLTFLoader,scene,assetBaseUrl});
  if(next.stageId!==payload.stageId||next.sourceRevision!==payload.sourceRevision){
   next.rendered.dispose();
   throw Error("Stage changed before saved revision render");
  }
  const previous=active;
  active=next;
  revision=next.sourceRevision;
  previous?.rendered.dispose();
  return {stageId:next.stageId,sourceRevision:revision,plan:next.plan};
 };
 return event=>{
  const job=pending.catch(()=>{}).then(()=>apply(event));
  pending=job;
  return job;
 };
}

/**
 * Wire the registered stage-save event to the persisted 2D commit and live 3D
 * refresh. All event IDs, program IDs and handler keys are supplied by masters.
 */
export function createRegisteredStageSavePipeline({stageFile,masters,registry,eventBindings,saveEventId,THREE,GLTFLoader,scene,assetBaseUrl="",colliderIndex,deriveColliderChanges}){
 if(typeof saveEventId!=="string"||!saveEventId.trim()||!eventBindings||!Array.isArray(eventBindings.events)||!Array.isArray(eventBindings.programs))throw Error("Registered stage save event bindings required");
 const event=eventBindings.events.find(item=>item.id===saveEventId);
 const program=eventBindings.programs.find(item=>item.id===event?.programId);
 if(!program||typeof program.handlerKey!=="string"||!program.handlerKey.trim())throw Error("Registered stage save program required");
 if((colliderIndex===undefined)!==(deriveColliderChanges===undefined))throw Error("Collider refresh requires both index and registered derivation callback");
 if(colliderIndex!==undefined&&(typeof colliderIndex.replaceBases!=="function"||typeof deriveColliderChanges!=="function"))throw Error("Invalid registered collider refresh adapter");
 const refreshScene=createSavedStageRenderHandler({stageFile,masters,registry,THREE,GLTFLoader,scene,assetBaseUrl});
 const refresh=async context=>{
  // Derive collision rows from the same committed revision, never from the draft.
  // Reject stale or malformed changes before touching the live collider index.
  let changes;
  if(colliderIndex){
   changes=await deriveColliderChanges({saved:context.payload.saved,scene:context.payload.scene,sourceRevision:context.payload.sourceRevision});
   if(!Array.isArray(changes))throw Error("Registered collider derivation must return base changes");
   if(changes.length&&colliderIndex.revisionId!==undefined&&colliderIndex.revisionId!==String(context.payload.sourceRevision))throw Error("Collider index revision mismatch");
  }
  const result=await refreshScene(context);
  if(changes?.length)colliderIndex.replaceBases(changes);
  return {...result,collidersUpdated:changes?.length??0};
 };
 const dispatch=createEventDispatcher({events:eventBindings.events,programs:eventBindings.programs,handlers:{[program.handlerKey]:refresh}});
 return async draft=>commitStage(stageFile,draft,masters,{dispatch,eventId:saveEventId});
}
