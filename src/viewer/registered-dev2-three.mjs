import {sampleTerrainHeight} from '../core/terrain-layer1.mjs';
import {generateDetailInstances} from '../core/registered-dev2-scene-plan.mjs';
import {generateRegisteredRailInstances,buildRegisteredBaseColliders} from '../core/registered-base-colliders.mjs';
import {mountDev2Environment} from './dev2-environment-three.mjs';
import {mountRegisteredGameplay} from './registered-gameplay-runtime.mjs';
const url=path=>new URL('../../'+path,import.meta.url).href;
const modules=async()=>Promise.all([import('../../vendor/three/build/three.module.js'),import('../../vendor/three/examples/jsm/loaders/GLTFLoader.js'),import('../../vendor/three/examples/jsm/controls/OrbitControls.js')]);
function viewport(THREE,OrbitControls,container,{pixelRatio=1.5,background='#b8cbd2',far=30000}={}){
 const scene=new THREE.Scene();scene.background=new THREE.Color(background);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,pixelRatio));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(background);container.append(renderer.domElement);
 const camera=new THREE.PerspectiveCamera(55,1,.05,far),controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.495;
 const ambient=new THREE.HemisphereLight(0xf5f7ff,0x768075,2.0);scene.add(ambient);const sun=new THREE.DirectionalLight(0xfff0d3,2.2);sun.position.set(150,300,100);scene.add(sun);
 const fit=()=>{const w=container.clientWidth,h=container.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}};
 const observer=new ResizeObserver(fit);observer.observe(container);fit();
 const clock=new THREE.Clock();let frame=0,disposed=false;const cleanup=[];
 function start(update=()=>{}){function loop(){if(disposed||!container.isConnected){dispose();return}frame=requestAnimationFrame(loop);const dt=Math.min(clock.getDelta(),.1);if(controls.enabled)controls.update();update(dt);renderer.render(scene,camera);container.dataset.drawCalls=String(renderer.info.render.calls);container.dataset.triangles=String(renderer.info.render.triangles);
  if(container.dataset.gameplayReady==='true'){
   const action=container.dataset.actionId??'',motion=container.dataset.motionId??'';
   const phase=action.includes('slash')||motion.toLowerCase().includes('attack')?'attack':container.dataset.actorMoving==='true'?'walk':'idle';
   const key='rendererMetrics'+phase[0].toUpperCase()+phase.slice(1);
   const snapshot={revisionId:container.dataset.revisionId,phase,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,frameTimeMs:dt*1000,source:'actual-three-renderer-info'};
   container.dataset[key]=JSON.stringify(snapshot);
  }}loop()}
 function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer.disconnect();for(const fn of cleanup)fn();controls.dispose();const seen=new Set(),release=x=>{if(x&&typeof x.dispose==='function'&&!seen.has(x)){seen.add(x);x.dispose()}};scene.traverse(o=>{release(o.geometry);for(const m of [].concat(o.material??[])){for(const v of Object.values(m))if(v?.isTexture)release(v);release(m)}});renderer.dispose();renderer.domElement.remove()}
 return {scene,renderer,camera,controls,ambient,sun,start,dispose,cleanup};
}
function meshFrom(THREE,positions,uvs,indices,mat){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();return new THREE.Mesh(g,mat)}
function foliage(THREE,recipe){
 const profile=recipe.renderProfile,tree=profile==='crossed_alpha_foliage_instanced_v1',grass=profile.includes('grass'),flower=profile.includes('flower'),rock=profile==='lowpoly_rock_instanced_v1';
 const h=recipe.dimensions.height_m,w=recipe.dimensions.crown_width_m??(grass?h*.7:flower?h:h*1.1);
 if(rock){const g=new THREE.IcosahedronGeometry(h*.65,0);g.scale(1,.58,.85);g.translate(0,h*.31,0);return [{geometry:g,material:new THREE.MeshStandardMaterial({color:0x8b8e7c,roughness:.96,flatShading:true}),yaw:0}]}
 const canvas=document.createElement('canvas');canvas.width=canvas.height=tree?512:256;
 const c=canvas.getContext('2d'),side=canvas.width;let seed=0x9e3779b9;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 c.scale(side/512,side/512);c.lineCap='round';
 if(tree){for(let b=0;b<38;b++){const x=256+(rnd()-.5)*190,y=385-rnd()*230;c.strokeStyle='rgba(60,44,29,.84)';c.lineWidth=1.3+rnd()*3;c.beginPath();c.moveTo(256,494);c.quadraticCurveTo(255+(x-256)*.35,345,x,y);c.stroke()}}
 const palette=grass?['#385e30','#587b3c','#86a253','#a8b36b','#486a35']:['#203e26','#315332','#3d673e','#50774a','#668b56','#8da66e'];
 for(let k=0;k<(tree?1000:grass?420:330);k++){
  const l=k%3,a=rnd()*Math.PI*2,r=Math.sqrt(rnd()),x=(tree?[192,266,327][l]:256)+Math.cos(a)*(tree?132:160)*r,y=(tree?[239,187,254][l]:280)+Math.sin(a)*(tree?140:177)*r;
  const len=grass?15+rnd()*22:6+rnd()*10,wide=grass?2+rnd()*2:3+rnd()*5;c.save();c.translate(x,y);c.rotate(a+rnd());c.fillStyle=palette[Math.floor(rnd()*palette.length)];c.beginPath();c.ellipse(0,0,len,wide,0,0,Math.PI*2);c.fill();c.restore()
 }
 if(flower)for(let i=0;i<42;i++){const x=45+rnd()*420,y=80+rnd()*270,r=5+rnd()*5;c.strokeStyle='#426b3a';c.lineWidth=2;c.beginPath();c.moveTo(x,y);c.lineTo(x+(rnd()-.5)*25,490);c.stroke();for(let p=0;p<5;p++){const a=p*Math.PI*2/5;c.fillStyle=['#f8e8ef','#f2d47e','#e4b8e2'][i%3];c.beginPath();c.arc(x+Math.cos(a)*r,y+Math.sin(a)*r,r*.65,0,Math.PI*2);c.fill()}c.fillStyle='#dfb24d';c.beginPath();c.arc(x,y,r*.35,0,Math.PI*2);c.fill()}
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=2;
 const mat=new THREE.MeshStandardMaterial({map:tex,alphaTest:.43,side:THREE.DoubleSide,roughness:.87,depthWrite:true});
 const crown=new THREE.PlaneGeometry(w,tree?h*.75:h);crown.translate(0,tree?h*.625:h/2,0);
 const pieces=Array.from({length:3},(_,i)=>({geometry:crown,material:mat,yaw:i*Math.PI/3}));
 if(tree){const trunk=new THREE.CylinderGeometry(recipe.dimensions.trunk_diameter_m*.35,recipe.dimensions.trunk_diameter_m*.6,h*.42,6);trunk.translate(0,h*.21,0);pieces.push({geometry:trunk,material:new THREE.MeshStandardMaterial({color:0x655141,roughness:.97}),yaw:0})}
 return pieces;
}
function instanced(THREE,scene,geometry,material,rows,transform){
 if(!rows.length)return;
 const mesh=new THREE.InstancedMesh(geometry,material,rows.length),o=new THREE.Object3D();
 rows.forEach((row,i)=>{transform(o,row);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);if(row.color)mesh.setColorAt(i,new THREE.Color(row.color))});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();scene.add(mesh);return mesh;
}
export async function mountRegisteredDev2Scene(container,plan,{gameplay=null}={}){
 const [THREE,{GLTFLoader},{OrbitControls}]=await modules();
 if(!container.isConnected)return;
 const {policy,geometry,collider,focus,seaLevel}=plan,size=geometry.sectorSizeMeters,sub=geometry.runtimeSubdivisionsPerSector;
 const v=viewport(THREE,OrbitControls,container,{pixelRatio:policy.maxPixelRatio,background:policy.backgroundColor});const {scene,camera,controls}=v;
 try{
  const texLoader=new THREE.TextureLoader(),matCache=new Map();
  const loadMat=async m=>{
   if(matCache.has(m.id))return matCache.get(m.id);
   const maps=await Promise.all(['baseColor','normal','roughness'].map(k=>texLoader.loadAsync(url(m.paths[k]))));
   for(const t of maps){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(4,v.renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true}
   maps[0].colorSpace=THREE.SRGBColorSpace;
   const mat=new THREE.MeshStandardMaterial({map:maps[0],normalMap:maps[1],roughnessMap:maps[2],roughness:1});matCache.set(m.id,mat);return mat;
  };
  const batches=new Map(),h=(x,z)=>sampleTerrainHeight(collider,x,z);
  const add=(key,mat)=>{if(!batches.has(key))batches.set(key,{mat,positions:[],uvs:[],indices:[]});return batches.get(key)};
  for(const cell of plan.cells){
   const surface=plan.surfaces.get(cell.key),batch=add(surface?.id??cell.baseId,surface??null),p=batch.positions,u=batch.uvs,ind=batch.indices,offset=p.length/3,repeat=surface?.profile?.repeatMeters??16;
   for(let j=0;j<=sub;j++)for(let i=0;i<=sub;i++){const x=(cell.sx+i/sub)*size,z=(cell.sz+j/sub)*size;p.push(x,h(x,z),z);u.push(x/repeat,z/repeat)}
   for(let j=0;j<sub;j++)for(let i=0;i<sub;i++){const a=offset+j*(sub+1)+i,b=a+1,c=a+sub+1,d=c+1;ind.push(a,c,b,b,c,d)}
  }
  const roadBatches=new Map(),worldProfile=gameplay?.worldProfile??await fetch(url("design/dev2-world-runtime-profile.json")).then(r=>{if(!r.ok)throw Error("world runtime profile missing");return r.json()}),rails=generateRegisteredRailInstances(plan,worldProfile.collision),railBoundsByPath=new Map();
  for(const r of plan.roads){
   if(!roadBatches.has(r.material.id))roadBatches.set(r.material.id,{mat:r.material,positions:[],uvs:[],indices:[]});
   const b=roadBatches.get(r.material.id);
   for(let i=1;i<r.centerline.length;i++){
    const a=r.centerline[i-1],q=r.centerline[i],dx=q.x-a.x,dz=q.z-a.z,len=Math.hypot(dx,dz);if(!len)continue;
    const nx=-dz/len*r.width/2,nz=dx/len*r.width/2,steps=Math.ceil(len/8),off=b.positions.length/3;
    for(let j=0;j<=steps;j++)for(const side of [-1,1]){const t=j/steps,x=a.x+dx*t+nx*side,z=a.z+dz*t+nz*side,y=h(x,z);b.positions.push(x,(y??seaLevel)+policy.roadVerticalOffsetMeters,z);b.uvs.push(len*t/4,(side+1)/2)}
    for(let j=0;j<steps;j++){const n=off+j*2;b.indices.push(n,n+1,n+2,n+1,n+3,n+2)}

   }
  }
  for(const batch of [...batches.values(),...roadBatches.values()]){
   const mat=batch.mat?await loadMat(batch.mat):new THREE.MeshStandardMaterial({color:plan.cells[0].debugMaterial.color,roughness:1});
   scene.add(meshFrom(THREE,batch.positions,batch.uvs,batch.indices,mat));
  }
  const water=new THREE.Mesh(new THREE.PlaneGeometry(geometry.columns*size,geometry.rows*size),new THREE.MeshStandardMaterial({color:policy.seaColor,roughness:.5,metalness:.05}));water.rotation.x=-Math.PI/2;water.position.set(geometry.columns*size/2,seaLevel,geometry.rows*size/2);scene.add(water);
  const detail=generateDetailInstances(plan);
  for(const {recipe,instances} of detail.entries.values())for(const p of foliage(THREE,recipe))instanced(THREE,scene,p.geometry,p.material,instances,(o,r)=>{o.position.set(r.x,r.y,r.z);o.rotation.set(0,r.rotation+p.yaw,0);o.scale.setScalar(r.scale)});
  let railCount=0;
  for(const [path,rows] of rails){if(!rows.length)continue;const gltf=await new GLTFLoader().loadAsync(url(path));gltf.scene.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(gltf.scene),span=bounds.max.x-bounds.min.x; if(!(span>0))throw Error('ガードレール寸法不正');railBoundsByPath.set(path,{spanX:span,spanY:bounds.max.y-bounds.min.y,spanZ:bounds.max.z-bounds.min.z});
   gltf.scene.traverse(m=>{if(!m.isMesh)return;const g=m.geometry.clone();g.applyMatrix4(m.matrixWorld);g.translate(-(bounds.min.x+bounds.max.x)/2,-bounds.min.y,-(bounds.min.z+bounds.max.z)/2);
    instanced(THREE,scene,g,m.material,rows,(o,r)=>{o.position.set(r.x,r.y,r.z);o.rotation.set(0,r.yaw,0);o.scale.setScalar(r.pitch/span)})});railCount+=rows.length;
  }
  const colliderIndex=buildRegisteredBaseColliders({plan,detail,rails,policy:worldProfile.collision,materialIds:new Set(plan.materialIds),railBoundsByPath});
  v.colliderIndex=colliderIndex;container.dataset.colliderCount=String(colliderIndex.list().length);
  const y=focus.y??seaLevel,distance=policy.defaultCameraDistanceMeters;
  controls.target.set(focus.x,y+4,focus.z);camera.position.set(focus.x+distance*.55,y+distance*.55,focus.z+distance*.8);controls.maxDistance=geometry.columns*size*1.8;controls.update();
  // Render first frame before declaring success; canvas must be actually mounted.
  if(!container.isConnected){v.dispose();return}
  v.renderer.render(scene,camera);
  Object.assign(container.dataset,{sceneReady:'true',drawCalls:String(v.renderer.info.render.calls),revisionId:plan.revisionId,bases:String(plan.counts.bases),surfaces:String(plan.counts.surfaces),roads:String(plan.counts.roads),layer3:String(plan.counts.layer3),vegetationInstances:String(detail.count),railInstances:String(railCount),budgetSkipped:String(detail.skipped),triangles:String(v.renderer.info.render.triangles)});
  const env=gameplay?mountDev2Environment({THREE,scene,camera,container,master:gameplay.environmentMaster,profile:worldProfile.environment,terrainMaterials:matCache,ambient:v.ambient,sun:v.sun}):null;
  if(env){v.environment=env;v.cleanup.push(()=>env.dispose())}
  let player=null;
  if(gameplay){try{player=await mountRegisteredGameplay({THREE,GLTFLoader,container,viewport:v,plan,gameplay,colliderIndex});v.cleanup.push(()=>player.dispose())}catch(e){container.dataset.gameplayError=e.message}}
  v.start(dt=>{if(env){env.update(dt);container.dataset.environmentHour=String(env.getState().displayHour)}player?.update(dt)});return v;
 }catch(e){v.dispose();throw e}
}
export async function mountRegisteredAsset(container,{asset,motions=[]}){
 const [THREE,{GLTFLoader},{OrbitControls}]=await modules();if(!container.isConnected)return;
 if(!asset?.path||!/^((assets|candidate-inspection)\/)/.test(asset.path)||asset.path.split('/').includes('..'))throw Error('GLB実体未登録');
 const v=viewport(THREE,OrbitControls,container,{background:'#283440',far:1000});
 try{
  const gltf=await new GLTFLoader().loadAsync(url(asset.path));if(!container.isConnected){v.dispose();return}
  v.scene.add(gltf.scene);const box=new THREE.Box3().setFromObject(gltf.scene),center=box.getCenter(new THREE.Vector3()),span=box.getSize(new THREE.Vector3()),radius=Math.max(span.x,span.y,span.z);if(!(radius>0))throw Error('GLB形状なし');
  v.controls.target.copy(center);v.camera.position.copy(center).add(new THREE.Vector3(radius*.7,radius*.25,radius*1.7));v.controls.maxDistance=radius*8;v.controls.update();
  const mixer=new THREE.AnimationMixer(gltf.scene);let action=null;
  const clips=new Map(gltf.animations.map(c=>[c.name,c]));let skins=0;gltf.scene.traverse(o=>{if(o.isSkinnedMesh)skins++});
  const playable=motions.filter(m=>clips.has(m.clipName));
  const play=id=>{const m=playable.find(x=>x.motionId===id);if(!m)throw Error('実クリップ未収録: '+id);action?.stop();action=mixer.clipAction(clips.get(m.clipName));action.reset();action.setLoop(m.loop?THREE.LoopRepeat:THREE.LoopOnce,m.loop?Infinity:1);action.clampWhenFinished=!m.loop;action.timeScale=m.speed??1;action.play();container.dataset.motionId=id;};
  v.renderer.render(v.scene,v.camera);Object.assign(container.dataset,{assetReady:'true',assetId:asset.assetId,clipCount:String(clips.size),skinCount:String(skins),triangles:String(v.renderer.info.render.triangles)});
  if(playable.length)play(playable[0].motionId);v.start(dt=>{mixer.update(dt);if(action)container.dataset.motionTime=String(action.time)});
  return {play,playable,dispose:v.dispose};
 }catch(e){v.dispose();throw e}
}

