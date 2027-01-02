import {createEventDispatcher} from '../core/event-dispatcher.mjs';
import {loadRegisteredNatureFlow} from './registered-nature-flow.mjs';
const rootUrl=new URL('../../',import.meta.url);
const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
// One voice per visible registered placement; actual browser unlock is mandatory.
export function createRegisteredProximityAudio({asset,position,radius,volume,audioFactory=()=>new Audio(),onError=()=>{}}){
 if(!asset?.path||!asset.hash||!position.every(Number.isFinite)||!Number.isFinite(radius)||radius<=0||!Number.isFinite(volume)||volume<0||volume>1)throw Error('Invalid registered ambience');
 let player=null,pending=false,playing=false,closed=false,epoch=0;
 function stop(){epoch++;pending=false;playing=false;if(player){player.pause();player.removeAttribute?.('src');player.load?.();player=null}}
 function update({x,z,unlocked}){
  if(closed)return;
  const d=Math.hypot(x-position[0],z-position[2]),gain=unlocked&&Number.isFinite(d)?volume*Math.max(0,1-d/radius)**2:0;
  if(gain<=0){if(player)stop();return}
  if(!player){player=audioFactory();player.src=new URL(asset.path,rootUrl).href;player.loop=true;player.preload='none'}
  player.volume=gain;
  if(!pending&&!playing){const current=player,serial=epoch;pending=true;
   try{Promise.resolve(current.play()).then(()=>{if(!closed&&serial===epoch&&player===current){pending=false;playing=true}else current.pause()},e=>{if(serial===epoch){stop();onError(e)}})}catch(e){stop();onError(e)}
  }
 }
 return {update,getState:()=>({assetId:asset.assetId,playing,volume:player?.volume??0}),dispose(){closed=true;stop()}};
}
export async function mountRegisteredTestProp({THREE,GLTFLoader,recipe,instance,focus,master,natureMaster,onError}){
 const distance=Math.hypot(instance.x-focus.x,instance.z-focus.z),threshold=master.lodDistancesMeters;
 const level=recipe.kind==='solid'?'near':distance<threshold.near?'near':distance<threshold.mid?'mid':'far';
 const lod=recipe.lods.find(l=>l.level===level);
 if(!lod)throw Error('Registered prop LOD missing');
 let scene,flow=null,ambient=null,soundDispatch=null,closed=false;
 const release=new Set();
 try{
  if(recipe.kind==='flow'){
   flow=await loadRegisteredNatureFlow({THREE,GLTFLoader,master:natureMaster,objectId:recipe.id,level,assetBase:new URL('assets/migration/dev2-erindor/adopted-nature/',rootUrl).href});
   scene=flow.scene;await flow.dispatch(recipe.flowStartEventId);
   ambient=createRegisteredProximityAudio({asset:recipe.ambient,position:[instance.x,instance.y,instance.z],radius:recipe.ambientRadiusMeters,volume:recipe.ambientVolume,onError});
   soundDispatch=createEventDispatcher({...master.audioRuntime,handlers:{'nature.audio.proximity':({payload})=>ambient.update(payload)}});
  }else{
   const response=await fetch(new URL(lod.path,rootUrl));if(!response.ok)throw Error('Registered prop GLB unavailable');
   const bytes=await response.arrayBuffer();if(bytes.byteLength!==lod.bytes||await hash(bytes)!==lod.sha256)throw Error('Registered prop GLB exact bytes mismatch');
   scene=(await new Promise((ok,fail)=>new GLTFLoader().parse(bytes,'',ok,fail))).scene;
   scene.traverse(o=>{if(o.geometry)release.add(o.geometry);for(const m of [].concat(o.material??[])){release.add(m);for(const t of Object.values(m))if(t?.isTexture)release.add(t)}});
   for(const c of recipe.collisionComponents){
    const node=scene.getObjectByName(c.componentId);
    if(!node?.isMesh)throw Error('Registered GLB component missing '+c.componentId);
    const bounds=new THREE.Box3().setFromObject(node),size=bounds.getSize(new THREE.Vector3()).toArray(),center=bounds.getCenter(new THREE.Vector3()).toArray();
    if(size.some((v,i)=>Math.abs(v-2*c.halfExtentsM[i])>1e-5)||[c.centerOffsetXZ[0],c.centerHeightM,c.centerOffsetXZ[1]].some((v,i)=>Math.abs(v-center[i])>1e-5))throw Error('Registered GLB component transform mismatch '+c.componentId);
   }
  }
  scene.position.set(instance.x,instance.y,instance.z);scene.rotation.y=instance.rotation;scene.scale.setScalar(instance.scale);
  return {scene,update(dt,listener){if(closed)return;flow?.update(dt);soundDispatch?.(master.audioRuntime.updateEventId,listener).catch(onError)},getState(){return {placementId:instance.placementId,masterId:instance.masterId,level,position:scene.position.toArray(),rotation:scene.rotation.y,scale:scene.scale.toArray(),flow:flow?.getState()??null,ambient:ambient?.getState()??null}},dispose(){if(closed)return;closed=true;ambient?.dispose();flow?.dispose();scene.removeFromParent();for(const x of release)x.dispose?.()}};
 }catch(error){ambient?.dispose();flow?.dispose();scene?.removeFromParent();for(const x of release)x.dispose?.();throw error}
}
