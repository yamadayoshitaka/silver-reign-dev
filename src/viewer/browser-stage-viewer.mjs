// DD-09: Browser entrypoint. Read only committed stage JSON; never render an editor draft.
import {derive3D} from "../../prototype/data-driven/stage-core.mjs";
import {buildSceneRenderPlan} from "../core/scene-render-plan.mjs";
import {renderRegisteredScene} from "./render-scene-three.mjs";
export async function displayPublishedStage({stageUrl,mastersUrl,registryUrl,THREE,GLTFLoader,scene,assetBaseUrl="",fetchImpl=fetch,assetCache,cloneSkinnedScene}){
 const urls=[stageUrl,mastersUrl,registryUrl];
 if(urls.some(u=>typeof u!=="string"||!u.trim()))throw Error("stageUrl, mastersUrl and registryUrl required");
 const docs=await Promise.all(urls.map(async url=>{
  const response=await fetchImpl(url,{cache:"no-store"});
  if(!response.ok)throw Error("failed to load published document: "+url+" ("+response.status+")");
  return response.json();
 }));
 const [saved,masters,registry]=docs;
 const plan=buildSceneRenderPlan(derive3D(saved,masters),registry);
 const rendered=await renderRegisteredScene({THREE,GLTFLoader,scene,plan,assetBaseUrl,assetCache,cloneSkinnedScene});
 return {stageId:plan.stageId,sourceRevision:plan.sourceRevision,plan,rendered};
}
