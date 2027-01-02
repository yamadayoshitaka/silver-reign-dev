// Test-only real GLB water surface animation using registered event/program IDs.
// Source fixture UV action is used as a specification, not passed as an approved asset.
import {createEventDispatcher} from '../core/event-dispatcher.mjs';
const finite=Number.isFinite;
const fail=msg=>{throw Error('Nature review: '+msg)};
export async function loadRegisteredNatureFlow({THREE,GLTFLoader,master,objectId,level,assetBase,fetchAsset=fetch}){
 if(master?.status!=='test-only-isolated'||master.formalPlacementAllowed!==false||master.placementAllowed!==false)fail('review scope required');
 const row=master.objects.find(x=>x.id===objectId),lod=row?.modelLods.find(x=>x.level===level);
 if(!row||row.formalPlacementAllowed!==false||!lod||row.testScope!=='isolated-nature-review'||!row.flowDirectionUV?.every(finite)||row.flowDirectionUV.length!==2||row.flowDirectionUV.every(x=>x===0))fail('registered object/LOD required');
 if(!/^[A-Z0-9_]+\/(near|mid|far)\.glb$/.test(lod.path))fail('invalid asset path');
 const root=new URL(assetBase),url=new URL(lod.path,root);
 if(url.origin!==root.origin||!url.pathname.startsWith(root.pathname))fail('foreign asset path');
 const response=await fetchAsset(url);if(!response.ok)fail('asset unavailable');
 const bytes=await response.arrayBuffer(),hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
 if(bytes.byteLength!==lod.bytes||hash!==lod.sha256)fail('asset hash mismatch');
 const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(bytes,'',resolve,reject));
 const owned=new Set(),flow=[];let running=false,elapsed=0,closed=false;
 try{
  gltf.scene.traverse(o=>{
   if(!o.isMesh)return;
   owned.add(o.geometry);
   const materials=Array.isArray(o.material)?o.material:[o.material];
   o.material=materials.map(m=>{
    owned.add(m);for(const t of Object.values(m))if(t?.isTexture)owned.add(t);
    if(!row.flowMaterialNames.includes(m.name))return m;
    if(!m.normalMap)fail('registered water normal map missing');
    const local=m.clone(),texture=m.normalMap.clone();owned.add(local);owned.add(texture);
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.needsUpdate=true;local.normalMap=texture;
    flow.push(texture);return local;
   });
   if(o.material.length===1)o.material=o.material[0];
  });
  if(!flow.length)fail('no registered water material');
  const dispatch=createEventDispatcher({events:master.events,programs:master.programs,handlers:{
   'nature.flow.start':()=>{if(closed)fail('disposed');running=true;return true},
   'nature.flow.stop':()=>{running=false;return true}
  }});
  return {scene:gltf.scene,dispatch,update(dt){if(closed||!running)return;if(!finite(dt)||dt<0||dt>.25)fail('invalid frame delta');elapsed+=dt;for(const t of flow)t.offset.set((elapsed*row.flowDirectionUV[0])%1,(elapsed*row.flowDirectionUV[1])%1)},
   getState(){return {objectId,level,running,elapsed,offsets:flow.map(t=>t.offset.toArray())}},
   dispose(){if(closed)return;closed=true;running=false;for(const e of owned)e.dispose?.();gltf.scene.removeFromParent()}};
 }catch(e){for(const x of owned)x.dispose?.();throw e}
}
