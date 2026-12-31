// DD-09: one-way stage save -> derived scene -> registered asset render plan -> Three.js.
import {loadSceneFromSavedStage} from "../core/stage-store.mjs";
import {buildSceneRenderPlan} from "../core/scene-render-plan.mjs";
import {renderRegisteredScene} from "./render-scene-three.mjs";
export async function displaySavedStage({stageFile,masters,registry,THREE,GLTFLoader,scene,assetBaseUrl=""}){
 if(typeof stageFile!=="string"||!stageFile)throw Error("stageFile required");
 const derived=await loadSceneFromSavedStage(stageFile,masters);
 const plan=buildSceneRenderPlan(derived,registry);
 const rendered=await renderRegisteredScene({THREE,GLTFLoader,scene,plan,assetBaseUrl});
 return {stageId:plan.stageId,sourceRevision:plan.sourceRevision,rendered,plan};
}
