// Isolated test renderer. No production or source-repository runtime access.
import {buildTerrainLayer1} from "../core/terrain-layer1.mjs";
import {spawnTerrainActor,stepTerrainActor} from "../core/terrain-locomotion.mjs";
import {createEventDispatcher} from "../core/event-dispatcher.mjs";
import {loadRegisteredWalkCharacter} from "./registered-walk-character.mjs";
import {mountGameplayOverlay} from "../ui/atomic-gameplay-overlay.mjs";
export function makeTerrainMesh(THREE,layer,materialMaster){
 const geometry=new THREE.BufferGeometry();
 const positions=new Float32Array(layer.vertices.flat());
 geometry.setAttribute("position",new THREE.BufferAttribute(positions,3));
 geometry.setIndex(layer.triangles.flat());geometry.computeVertexNormals();
 const material=new THREE.MeshStandardMaterial(materialMaster.debugMaterial);
 const mesh=new THREE.Mesh(geometry,material);return {mesh,dispose(){geometry.dispose();material.dispose()}};
}
export async function mountWalk3D({container,THREE,stage,runtime,uiMaster,eventBindings,storage,requestFrame=requestAnimationFrame,cancelFrame=cancelAnimationFrame,onError=console.error,onState=()=>{},bgmPlayer=null,characterProfile=null,GLTFLoader=null,assetBaseUrl=""}){
 if(runtime?.status!=="test-only"||runtime.testActor?.qualityStatus!=="test-only"||stage?.qualityStatus!=="test-only"||!Number.isSafeInteger(stage.revision)||stage.revision<1)throw Error("Only a saved test stage may enter the isolated preview");
 const {baseMaster,layer1Master,physicsPolicy:p,optimizationPolicy:o,cameraPolicy:c,testActor}=runtime;
 if(baseMaster.layer1MasterId!==layer1Master.id||baseMaster.physicsPolicyId!==p.id||baseMaster.optimizationPolicyId!==o.id||stage.baseMasterId!==baseMaster.id)throw Error("Missing base master reference");
 const layer=buildTerrainLayer1({baseMaster,heightfield:stage.heightfield,revision:stage.revision,policy:{physicsPolicyId:p.id,refineTerrain:true}});
 let state=spawnTerrainActor(layer.collider,stage.spawn,p),input={x:0,y:0},disposed=false,frame=null,previous=null;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(c.fov,1,c.near,c.far);
 const renderer=new THREE.WebGLRenderer({antialias:true});
 const terrain=makeTerrainMesh(THREE,layer,layer1Master);scene.add(terrain.mesh);
 // Ocean surface is derived exclusively from the imported saved-2D coastline.
 // It is a visual test-only layer, not a walkable collider or a formal placement.
 let ocean=null;
 if(Number.isFinite(stage.seaLevelMeters)){
  const hf=stage.heightfield;
  if(!Number.isFinite(hf?.width)||!Number.isFinite(hf?.depth)||!Number.isFinite(hf?.cellSizeMeters)||hf.width<2||hf.depth<2||hf.cellSizeMeters<=0||!Number.isFinite(hf.originX)||!Number.isFinite(hf.originZ))throw Error('Invalid saved coastline heightfield');
  const width=(hf.width-1)*hf.cellSizeMeters,depth=(hf.depth-1)*hf.cellSizeMeters;
  const geometry=new THREE.PlaneGeometry(width,depth);
  const material=new THREE.MeshStandardMaterial({color:0x236b86,roughness:0.23,metalness:0.08,transparent:true,opacity:0.78,depthWrite:false,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);mesh.rotation.x=-Math.PI/2;
  mesh.position.set(hf.originX+width/2,stage.seaLevelMeters,hf.originZ+depth/2);
  mesh.renderOrder=1;mesh.userData={sourceRevision:stage.revision,sourceOfTruth:'persisted-2d-stage-map',formalPlacementAllowed:false};
  scene.add(mesh);ocean={mesh,geometry,material};
 }
 const actorGeo=new THREE.CapsuleGeometry(p.radius,p.height-2*p.radius,4,8);
 const actorMat=new THREE.MeshStandardMaterial({color:testActor.color});
 const actor=new THREE.Mesh(actorGeo,actorMat);
 let registeredCharacter=null;
 try{if(characterProfile){registeredCharacter=await loadRegisteredWalkCharacter({THREE,GLTFLoader,scene,...characterProfile,assetBaseUrl})}else scene.add(actor)}catch(error){terrain.dispose();actorGeo.dispose();actorMat.dispose();renderer.dispose();bgmPlayer?.dispose();throw error}
 scene.add(new THREE.HemisphereLight(0xffffff,0x384635,2));
 const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(1,3,2);scene.add(light);
 container.appendChild(renderer.domElement);
 const resize=()=>{const w=Math.max(1,container.clientWidth),h=Math.max(1,container.clientHeight);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix()};
 const eventDispatch=createEventDispatcher({events:runtime.eventBindings,programs:runtime.programs,handlers:{
  "walk.audio":()=>bgmPlayer?.start(),
  "walk.physics":({payload})=>{state=stepTerrainActor(layer.collider,state,input,payload.dt,p)},
  "walk.motion":({payload})=>{if(registeredCharacter)registeredCharacter.update(state,payload.dt);else {actor.position.set(state.x,state.footY+p.height/2,state.z);actor.rotation.y=state.yaw}},
  "walk.optimize":()=>{renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio||1,o.maxPixelRatio));terrain.mesh.frustumCulled=o.frustumCulling;resize()},
  "walk.camera":()=>{camera.position.set(state.x+c.offset[0],state.footY+c.offset[1],state.z+c.offset[2]);camera.lookAt(state.x,state.footY+p.height*0.7,state.z)}
 }});
 const startBgm=()=>{if(bgmPlayer)void eventDispatch(runtime.events.audio).catch(onError)};
 const overlay=mountGameplayOverlay({container,masterConfig:uiMaster,eventBindings,environment:"test",storage,onError,handlers:{
  "movement.analog":({payload})=>{input={x:payload.x,y:payload.y};if(payload.strength>0)startBgm()},
  // No actual attack clip or damage target until a verified character master is available.
  "combat.attack":()=>{startBgm();onState({state,attackEvent:true,attackImplemented:registeredCharacter?.attack()??false,motionId:registeredCharacter?.getActiveMotionId()??null})}
 }});
 const observer=typeof ResizeObserver==="function"?new ResizeObserver(resize):null;observer?.observe(container);
 const loop=async now=>{
  if(disposed)return;
  try{
   const dt=previous===null?0:Math.min(o.maxFrameSeconds,Math.max(0,(now-previous)/1000));previous=now;
   await eventDispatch(runtime.events.frame,{dt});
   await eventDispatch(runtime.events.motion,{dt});
   await eventDispatch(runtime.events.camera);
   if(disposed)return;
   renderer.render(scene,camera);onState({state,attackImplemented:!!registeredCharacter,motionId:registeredCharacter?.getActiveMotionId()??null});frame=requestFrame(loop);
  }catch(e){dispose();onError(e);}
 };
 function dispose(){if(disposed)return;disposed=true;if(frame!==null)cancelFrame(frame);observer?.disconnect();overlay.dispose();registeredCharacter?.dispose();bgmPlayer?.dispose();if(ocean){scene.remove(ocean.mesh);ocean.geometry.dispose();ocean.material.dispose()}terrain.dispose();actorGeo.dispose();actorMat.dispose();renderer.dispose();renderer.domElement.remove()}
 eventDispatch(runtime.events.optimization).then(()=>{if(!disposed)frame=requestFrame(loop)}).catch(e=>{dispose();onError(e)});
 return {sourceRevision:stage.revision,getState:()=>({...state}),dispose};
}
