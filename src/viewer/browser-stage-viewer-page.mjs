// DD-06/09: mount a real browser viewer using caller-supplied published JSON URLs.
// No demo records or hardcoded object IDs. Host supplies Three.js and GLTFLoader.
import {displayPublishedStage} from "./browser-stage-viewer.mjs";
export async function mountStageViewer({container,stageUrl,mastersUrl,registryUrl,THREE,GLTFLoader,assetBaseUrl="",fetchImpl=fetch,assetCache,cloneSkinnedScene}){
 if(!container||!THREE?.Scene||!THREE?.PerspectiveCamera||!THREE?.WebGLRenderer)throw Error("browser container and Three.js required");
 const scene=new THREE.Scene();
 const camera=new THREE.PerspectiveCamera(65,1,0.1,2000);
 camera.position.set(10,12,18);
 camera.lookAt(0,0,0);
 const renderer=new THREE.WebGLRenderer({antialias:true});
 const width=Math.max(1,container.clientWidth||640),height=Math.max(1,container.clientHeight||360);
 renderer.setSize(width,height);
 camera.aspect=width/height;camera.updateProjectionMatrix();
 container.appendChild(renderer.domElement);
 let result;
 try{
  result=await displayPublishedStage({stageUrl,mastersUrl,registryUrl,THREE,GLTFLoader,scene,assetBaseUrl,fetchImpl,assetCache:assetCache??new Map(),cloneSkinnedScene});
  if(THREE.AmbientLight)scene.add(new THREE.AmbientLight(0xffffff,1.4));
  if(THREE.DirectionalLight){const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(5,12,8);scene.add(light)}
  renderer.render(scene,camera);
  let disposed=false;
  const resize=()=>{if(disposed)return;const w=Math.max(1,container.clientWidth||640),h=Math.max(1,container.clientHeight||360);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera)};
  const observer=typeof ResizeObserver==="function"?new ResizeObserver(resize):null;
  observer?.observe(container);
  return {stageId:result.stageId,sourceRevision:result.sourceRevision,render:()=>{if(!disposed)renderer.render(scene,camera)},resize,dispose(){if(disposed)return;disposed=true;observer?.disconnect();result.rendered.dispose();renderer.dispose();renderer.domElement.remove()}};
 }catch(error){renderer.dispose();renderer.domElement.remove();throw error}
}
