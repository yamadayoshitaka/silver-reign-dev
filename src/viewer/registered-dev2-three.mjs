import {createRegisteredWaterMaterial,attachRegisteredWaterDepth} from './registered-water-material.mjs';
import {mountRegisteredTestProp} from './registered-test-prop-three.mjs';
import {buildRegisteredTerrainBatches,registeredRoadCrossSections} from '../core/registered-terrain-seams.mjs';
import {createRegisteredTerrainBlendMaterial} from './registered-terrain-material.mjs';
import {sampleTerrainHeight} from '../core/terrain-layer1.mjs';
import {generateDetailInstances,createRegisteredDetailStream,prefetchRegisteredSceneRegion,validateRegisteredDetailOwnership,partitionRegisteredRailLods,validateRegisteredRailLodBounds,releaseRegisteredDetailRegion} from '../core/registered-dev2-scene-plan.mjs';
import {generateRegisteredRailInstances} from '../core/registered-base-colliders.mjs';
import {createRegisteredColliderStorage,deriveRegisteredRegionColliders,registeredRailAccessorBounds,verifyRegisteredRailBytes} from '../core/registered-collider-derivation.mjs';
import {mountDev2Environment} from './dev2-environment-three.mjs';
import {mountRegisteredGameplay} from './registered-gameplay-runtime.mjs';
// Access the mounted registered environment for studio integration; lifecycle follows its viewport.
const environments=new WeakMap(),streamTelemetry=new WeakMap(),sceneInspection=new WeakMap();
export function inspectRegisteredScene(container,placementId,probe){const get=sceneInspection.get(container);if(!get)throw Error('No live registered scene');return structuredClone(get(placementId,probe))}
export function getRegisteredStreamTelemetry(container){return structuredClone(streamTelemetry.get(container)?.()??[])}
export function getRegisteredEnvironment(container){return environments.get(container)}
const url=path=>new URL('../../'+path,import.meta.url).href;
const modules=async()=>Promise.all([import('../../vendor/three/build/three.module.js'),import('../../vendor/three/examples/jsm/loaders/GLTFLoader.js'),import('../../vendor/three/examples/jsm/controls/OrbitControls.js')]);
function viewport(THREE,OrbitControls,container,{pixelRatio=1.5,background='#b8cbd2',far=30000,telemetryPolicy=null}={}){
 const scene=new THREE.Scene();scene.background=new THREE.Color(background);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,pixelRatio));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(background);container.append(renderer.domElement);
 const camera=new THREE.PerspectiveCamera(55,1,.05,far),controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.maxPolarAngle=Math.PI*.495;
 const ambient=new THREE.HemisphereLight(0xf5f7ff,0x768075,2.0);scene.add(ambient);const sun=new THREE.DirectionalLight(0xfff0d3,2.2);sun.position.set(150,300,100);scene.add(sun);
 const fit=()=>{const w=container.clientWidth,h=container.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}};
 const observer=new ResizeObserver(fit);observer.observe(container);fit();
 const clock=new THREE.Clock();let frame=0,disposed=false,lastSample=-Infinity,lastPhase='',frameElapsedMs=0,frameCount=0;const cleanup=[],telemetry=[];let lastTelemetry=-Infinity;const frameTimes=[];
 if(telemetryPolicy){streamTelemetry.set(container,()=>telemetry);cleanup.push(()=>streamTelemetry.delete(container))}
 function start(update=()=>{}){function loop(){if(disposed||!container.isConnected){dispose();return}frame=requestAnimationFrame(loop);const frameSeconds=clock.getDelta(),dt=Math.min(frameSeconds,.1);frameElapsedMs+=frameSeconds*1000;frameCount++;if(telemetryPolicy&&container.dataset.gameplayReady==='true'&&frameSeconds>0)frameTimes.push(frameSeconds*1000);if(controls.enabled)controls.update();update(dt);renderer.render(scene,camera);container.dataset.drawCalls=String(renderer.info.render.calls);container.dataset.triangles=String(renderer.info.render.triangles);
  if(container.dataset.gameplayReady==='true'){
   const action=container.dataset.actionId??'',motion=container.dataset.motionId??'';
   const phase=action.includes('slash')||motion.toLowerCase().includes('attack')?'attack':container.dataset.actorMoving==='true'?'walk':'idle';
   const key='rendererMetrics'+phase[0].toUpperCase()+phase.slice(1);
   const now=performance.now();
   // Do not publish a zero-duration initial sample when the Three.Clock first starts.
   // Require a real positive frame window; preserve the last valid snapshot otherwise.
   if((now-lastSample>=500||phase!==lastPhase)&&frameCount>0&&frameElapsedMs>0){
    const snapshot={revisionId:container.dataset.revisionId,phase,cameraKey:[camera.position.toArray().map(v=>v.toFixed(4)).join(','),camera.quaternion.toArray().map(v=>v.toFixed(5)).join(',')].join('|'),qualitySignature:[renderer.getPixelRatio(),renderer.getSize(new THREE.Vector2()).toArray().join('x'),renderer.outputColorSpace,renderer.toneMapping].join('|'),drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,frameTimeMs:frameElapsedMs/frameCount,frameSampleCount:frameCount,geometryCount:renderer.info.memory.geometries,textureCount:renderer.info.memory.textures,resources:estimateSceneResources(scene),detailRegionSerial:Number(container.dataset.detailRegionSerial??0),source:'actual-three-renderer-info'};
    container.dataset[key]=JSON.stringify(snapshot);
    if(telemetryPolicy&&now-lastTelemetry>=telemetryPolicy.sampleIntervalMs){
     const times=frameTimes.splice(0);telemetry.push({...snapshot,frameTimesMs:times,wallTimeMs:now,physicsElapsedSeconds:Number(container.dataset.physicsElapsedSeconds||0),actorX:Number(container.dataset.actorX),actorZ:Number(container.dataset.actorZ),regionAudit:JSON.parse(container.dataset.detailResourceAudit||'null')});
     if(telemetry.length>telemetryPolicy.maxSamples)telemetry.shift();lastTelemetry=now;
     container.dataset.streamMetricSamples=String(telemetry.length);
    }
    lastPhase=phase;lastSample=now;frameElapsedMs=0;frameCount=0;
   }
  }}loop()}
 function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);observer.disconnect();for(const fn of cleanup)fn();controls.dispose();const seen=new Set(),release=x=>{if(x&&typeof x.dispose==='function'&&!seen.has(x)){seen.add(x);x.dispose()}};scene.traverse(o=>{release(o.geometry);for(const m of [].concat(o.material??[])){for(const v of Object.values(m))if(v?.isTexture)release(v);release(m)}});renderer.dispose();renderer.domElement.remove()}
 return {scene,renderer,camera,controls,ambient,sun,start,dispose,cleanup};
}
// Approximate resident bytes using only the mounted Three.js resource objects.
 // Buffer attributes and textures are deduplicated; browser/driver overhead is
 // unknown and this is NOT a physical device or exact GPU-memory measurement.
 export function estimateSceneResources(scene){
  const geometries=new Set(),attributes=new Set(),textures=new Set();
  let geometryBytes=0,instanceBytes=0,textureBaseBytes=0,textureEstimatedMipBytes=0,unknownTextureCount=0;
  const attr=(a,isInstance=false)=>{const array=a?.isInterleavedBufferAttribute?a.data?.array:a?.array;if(!array||attributes.has(array))return;attributes.add(array);if(isInstance)instanceBytes+=array.byteLength;else geometryBytes+=array.byteLength};
  const texture=t=>{if(!t?.isTexture||textures.has(t))return;textures.add(t);
   const img=t.image;
   if(Array.isArray(t.mipmaps)&&t.mipmaps.length&&t.mipmaps.every(m=>m.data?.byteLength!==undefined)){const total=t.mipmaps.reduce((n,m)=>n+m.data.byteLength,0);textureBaseBytes+=t.mipmaps[0].data.byteLength;textureEstimatedMipBytes+=total;return}
   if(!img?.width||!img?.height||Array.isArray(img)){unknownTextureCount++;return}
   const base=img.data?.byteLength??img.width*img.height*4*(img.depth??1);
   textureBaseBytes+=base;textureEstimatedMipBytes+=t.generateMipmaps?Math.ceil(base*4/3):base;
  };
  scene.traverse(o=>{
   const g=o.geometry;
   if(g&&!geometries.has(g)){geometries.add(g);attr(g.index);for(const a of Object.values(g.attributes??{}))attr(a);for(const ar of Object.values(g.morphAttributes??{}))for(const a of ar)attr(a)}
   attr(o.instanceMatrix,true);attr(o.instanceColor,true);
   for(const m of [].concat(o.material??[]))for(const val of Object.values(m))texture(val);
   texture(o.skeleton?.boneTexture);
  });
  return {geometryBytes,instanceBytes,textureBaseBytes,textureEstimatedMipBytes,estimatedTotalBytes:geometryBytes+instanceBytes+textureEstimatedMipBytes,unknownTextureCount,method:'unique-array-byte-length + image RGBA8 fallback with approximate mip chain; mounted resources only, not measured GPU usage'};
 }
function meshFrom(THREE,positions,uvs,indices,mat,normals){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);if(normals)g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));else g.computeVertexNormals();return new THREE.Mesh(g,mat)}
function foliage(THREE,recipe){
 const profile=recipe.renderProfile,tree=profile==='crossed_alpha_foliage_instanced_v1',grass=profile.includes('grass'),flower=profile.includes('flower'),rock=profile==='lowpoly_rock_instanced_v1';
 const h=recipe.dimensions.height_m,w=recipe.dimensions.crown_width_m??(grass?h*.7:flower?h:h*1.1);
 if(rock)throw Error('Registered rock must load its exact generated GLB');
 const canvas=document.createElement('canvas');canvas.width=canvas.height=tree?512:256;
 const c=canvas.getContext('2d'),side=canvas.width;let seed=Array.from(String(recipe.id??recipe.masterId??recipe.renderProfile)).reduce((h,c)=>(Math.imul(h^c.charCodeAt(0),16777619)>>>0),2166136261);const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 c.scale(side/512,side/512);c.lineCap='round';
 if(tree){for(let b=0;b<38;b++){const x=256+(rnd()-.5)*190,y=385-rnd()*230;c.strokeStyle='rgba(60,44,29,.84)';c.lineWidth=1.3+rnd()*3;c.beginPath();c.moveTo(256,494);c.quadraticCurveTo(255+(x-256)*.35,345,x,y);c.stroke()}}
 const palette=grass?['#385e30','#587b3c','#86a253','#a8b36b','#486a35']:['#203e26','#315332','#3d673e','#50774a','#668b56','#8da66e'];
 for(let k=0;k<(tree?1000:grass?420:330);k++){
  const l=k%3,a=rnd()*Math.PI*2,r=Math.sqrt(rnd()),x=(tree?[192,266,327][l]:256)+Math.cos(a)*(tree?132:160)*r,y=(tree?[239,187,254][l]:280)+Math.sin(a)*(tree?140:177)*r;
  const len=grass?15+rnd()*22:6+rnd()*10,wide=grass?2+rnd()*2:3+rnd()*5;c.save();c.translate(x,y);c.rotate(a+rnd());c.fillStyle=palette[Math.floor(rnd()*palette.length)];c.beginPath();c.ellipse(0,0,len,wide,0,0,Math.PI*2);c.fill();c.restore()
 }
 if(flower)for(let i=0;i<42;i++){const x=45+rnd()*420,y=80+rnd()*270,r=5+rnd()*5;c.strokeStyle='#426b3a';c.lineWidth=2;c.beginPath();c.moveTo(x,y);c.lineTo(x+(rnd()-.5)*25,490);c.stroke();for(let p=0;p<5;p++){const a=p*Math.PI*2/5;c.fillStyle=['#f8e8ef','#f2d47e','#e4b8e2'][i%3];c.beginPath();c.arc(x+Math.cos(a)*r,y+Math.sin(a)*r,r*.65,0,Math.PI*2);c.fill()}c.fillStyle='#dfb24d';c.beginPath();c.arc(x,y,r*.35,0,Math.PI*2);c.fill()}
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;
 const mat=new THREE.MeshStandardMaterial({map:tex,alphaTest:.43,side:THREE.DoubleSide,roughness:.87,depthWrite:true});
 // Alpha-tested foliage should fade with distance rather than flicker as cards shrink.
 mat.alphaToCoverage=true;
 const crown=new THREE.PlaneGeometry(w,tree?h*.75:h);crown.translate(0,tree?h*.625:h/2,0);
 // Multiple intersecting vertical leaf sheets improve near-field volume without
 // introducing one draw call per plant. Quality is bounded for mobile budgets.
 const quality=recipe.visualQuality??{},sheetCount=quality.crossedPlaneCount??(tree?5:4);
 if(!Number.isSafeInteger(sheetCount)||sheetCount<2||sheetCount>6)throw Error('Invalid registered foliage plane count');
 const pieces=Array.from({length:sheetCount},(_,i)=>({geometry:crown,material:mat,yaw:i*Math.PI/sheetCount}));
 if(tree){
  const trunk=new THREE.CylinderGeometry(recipe.dimensions.trunk_diameter_m*.35,recipe.dimensions.trunk_diameter_m*.6,h*.42,6);trunk.translate(0,h*.21,0);
  pieces.push({geometry:trunk,material:new THREE.MeshStandardMaterial({color:0x655141,roughness:.97}),yaw:0});
  // Registered quality settings add actual 3D canopy volume, not only crossed cards.
  const lobes=quality.canopyLobes??3,segments=quality.canopySegments??6,volume=quality.canopyVolumeFactor??.72;
  if(!Number.isSafeInteger(lobes)||lobes<0||lobes>5||!Number.isSafeInteger(segments)||segments<4||segments>10||!Number.isFinite(volume)||volume<.25||volume>1.2)throw Error('Invalid registered canopy volume quality');
  if(lobes){
   const canopyMat=new THREE.MeshStandardMaterial({map:tex,color:quality.canopyColor??'#a9c5a0',roughness:.94,flatShading:true,side:THREE.FrontSide,alphaTest:.22});
   canopyMat.alphaToCoverage=true;
   for(let i=0;i<lobes;i++){
    const angle=i*2.399963229728653,spread=i===0?0:w*.19,scale=i===0?1:.67;
    const blob=new THREE.IcosahedronGeometry(1,Math.max(0,Math.floor((segments-4)/3)));
    blob.scale(w*.34*scale,h*.23*volume*scale,w*.34*scale);
    blob.translate(Math.cos(angle)*spread,h*(.66+(i%2)*.11),Math.sin(angle)*spread);
    pieces.push({geometry:blob,material:canopyMat,yaw:0});
   }
  }
 }
 return pieces;
}
function instanced(THREE,scene,geometry,material,rows,transform){
 if(!rows.length)return;
 const mesh=new THREE.InstancedMesh(geometry,material,rows.length),o=new THREE.Object3D();
 mesh.userData.registeredDetailInstances=rows.length;
 rows.forEach((row,i)=>{transform(o,row);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);if(row.color)mesh.setColorAt(i,new THREE.Color(row.color))});mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();scene.add(mesh);return mesh;
}
export async function mountRegisteredDev2Scene(container,plan,{gameplay=null}={}){
 const [THREE,{GLTFLoader},{OrbitControls}]=await modules();
 if(!container.isConnected)return;
 const {policy,geometry,collider,focus,seaLevel}=plan,size=geometry.sectorSizeMeters,sub=geometry.runtimeSubdivisionsPerSector;
 const diagnostics=policy.streamDiagnostics;if(diagnostics?.status!=='test-only'||!Number.isFinite(diagnostics.sampleIntervalMs)||diagnostics.sampleIntervalMs<=0||!Number.isSafeInteger(diagnostics.maxSamples)||diagnostics.maxSamples<=0||diagnostics.maxLiveRegions!==2)throw Error('Invalid registered diagnostics policy');
 const v=viewport(THREE,OrbitControls,container,{pixelRatio:policy.maxPixelRatio,background:policy.backgroundColor,telemetryPolicy:diagnostics});const {scene,camera,controls}=v;
 // Atmospheric perspective is registered as scene data, never per-object logic.
 const atmosphere=policy.depthAtmosphere;
 if(atmosphere){
  if(atmosphere.status!=='test-only'||!/^#[0-9a-fA-F]{6}$/.test(atmosphere.color)||!Number.isFinite(atmosphere.nearMeters)||!Number.isFinite(atmosphere.farMeters)||atmosphere.nearMeters<0||atmosphere.farMeters<=atmosphere.nearMeters||atmosphere.farMeters>30000)throw Error('Invalid registered depth atmosphere');
  scene.fog=new THREE.Fog(atmosphere.color,atmosphere.nearMeters,atmosphere.farMeters);
  scene.background=new THREE.Color(atmosphere.color);
  container.dataset.depthAtmosphereMasterId=atmosphere.id??'';
 }
 try{
  const texLoader=new THREE.TextureLoader(),matCache=new Map();
  const loadMat=async m=>{
   if(matCache.has(m.id))return matCache.get(m.id);
   const maps=await Promise.all(['baseColor','normal','roughness'].map(k=>texLoader.loadAsync(url(m.paths[k]))));
   for(const t of maps){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(8,v.renderer.capabilities.getMaxAnisotropy());t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.needsUpdate=true}
   maps[0].colorSpace=THREE.SRGBColorSpace;
   const mat=new THREE.MeshStandardMaterial({map:maps[0],normalMap:maps[1],roughnessMap:maps[2],roughness:1});
   mat.userData.registeredPbrMasterId=m.id;matCache.set(m.id,mat);return mat;
  };
  const h=(x,z)=>sampleTerrainHeight(collider,x,z);
  const terrain=buildRegisteredTerrainBatches(plan);
  for(const batch of terrain.batches){
   const materials=[];
   for(const definition of batch.materials)materials.push(await loadMat(definition));
   const mat=materials.length>1?createRegisteredTerrainBlendMaterial(THREE,materials,batch.materials):materials[0]??new THREE.MeshStandardMaterial({color:batch.debugColor,roughness:1});
   if(materials.length>1)matCache.set('seam:'+JSON.stringify(batch.materials.map(m=>m.id)),mat);
   const mesh=meshFrom(THREE,batch.positions,batch.uvs,batch.indices,mat,batch.normals);
   if(materials.length>1)mesh.geometry.setAttribute('registeredSeamWeights',new THREE.Float32BufferAttribute(batch.weights,4));
   scene.add(mesh);
  }
  container.dataset.terrainSeamStats=JSON.stringify(terrain.stats);
  const roadBatches=new Map(),worldProfile=gameplay?.worldProfile??await fetch(url("design/dev2-world-runtime-profile.json")).then(r=>{if(!r.ok)throw Error("world runtime profile missing");return r.json()});
  const roadGeometry=policy.roadGeometry;
  if(!roadGeometry?.id||!['segmentLengthMeters','shoulderWidthFactor','minShoulderMeters','maxShoulderMeters','edgeOffsetFactor','maxEdgeOffsetMeters','uvRepeatMeters','joinBlendMeters'].every(k=>Number.isFinite(roadGeometry[k])&&roadGeometry[k]>0)||!Number.isSafeInteger(roadGeometry.maxSegmentsPerCenterlineEdge)||roadGeometry.maxSegmentsPerCenterlineEdge<1||roadGeometry.maxShoulderMeters<roadGeometry.minShoulderMeters)throw Error('Registered road geometry master invalid');
  for(const r of plan.roads){
   let roadDistanceMeters=0;
   const joins=registeredRoadCrossSections(r.centerline,roadGeometry.maxMiterFactor);
   if(!roadBatches.has(r.material.id))roadBatches.set(r.material.id,{mat:r.material,positions:[],uvs:[],indices:[]});
   const b=roadBatches.get(r.material.id);
   for(let i=1;i<r.centerline.length;i++){
    const a=r.centerline[i-1],q=r.centerline[i],dx=q.x-a.x,dz=q.z-a.z,len=Math.hypot(dx,dz);if(!len)continue;
    // Cross-section uses shared saved centerline, with tapered shoulders following actual L1.
    // Five vertices per slice: shoulders blend into the base without changing saved geography.
    const steps=Math.max(1,Math.ceil(len/roadGeometry.segmentLengthMeters)),off=b.positions.length/3;
    if(steps>roadGeometry.maxSegmentsPerCenterlineEdge)throw Error('Registered road segment budget exceeded: '+r.id);
    if(!Number.isFinite(r.width)||r.width<=0||!Number.isFinite(policy.roadVerticalOffsetMeters)||policy.roadVerticalOffsetMeters<0)throw Error('Registered road width/offset invalid: '+r.id);
    const shoulder=Math.min(roadGeometry.maxShoulderMeters,Math.max(roadGeometry.minShoulderMeters,r.width*roadGeometry.shoulderWidthFactor));
    const cross=[-r.width/2-shoulder,-r.width/2,0,r.width/2,r.width/2+shoulder];
    for(let j=0;j<=steps;j++){
     const t=j/steps,cx=a.x+dx*t,cz=a.z+dz*t;
     const join=Math.min(roadGeometry.joinBlendMeters,len/2),left=Math.max(0,1-len*t/join),right=Math.max(0,1-len*(1-t)/join);
     const nx=-dz/len*(1-left-right)+joins[i-1].x*left+joins[i].x*right,nz=dx/len*(1-left-right)+joins[i-1].z*left+joins[i].z*right;
     for(let k=0;k<cross.length;k++){
      const x=cx+nx*cross[k],z=cz+nz*cross[k],ground=h(x,z);
      const inner=k>0&&k<cross.length-1;
      const lift=inner?policy.roadVerticalOffsetMeters:Math.min(roadGeometry.maxEdgeOffsetMeters,policy.roadVerticalOffsetMeters*roadGeometry.edgeOffsetFactor);
      if(ground===null||!Number.isFinite(ground))throw Error('Registered road crosses missing saved terrain: '+r.id);
      b.positions.push(x,ground+lift,z);
      b.uvs.push((roadDistanceMeters+len*t)/roadGeometry.uvRepeatMeters,(cross[k]+r.width/2+shoulder)/roadGeometry.uvRepeatMeters);
     }
    }
    for(let j=0;j<steps;j++)for(let k=0;k<cross.length-1;k++){
     const n=off+j*cross.length+k;
     b.indices.push(n,n+1,n+cross.length,n+1,n+cross.length+1,n+cross.length);
    }
    roadDistanceMeters+=len;

   }
  }
  for(const batch of roadBatches.values()){
   const mat=batch.mat?await loadMat(batch.mat):new THREE.MeshStandardMaterial({color:plan.cells[0].debugMaterial.color,roughness:1});
   scene.add(meshFrom(THREE,batch.positions,batch.uvs,batch.indices,mat));
  }
  // Saved collider is the only bathymetry source. Water optics must be approved
  // in the registered world policy; never silently substitute unregistered shaders.
  const waterOptics=policy.waterOpticsMaster;
  const waterSegments=waterOptics?.segmentsPerAxis??1;
  if(!Number.isSafeInteger(waterSegments)||(waterOptics?(waterSegments<8||waterSegments>128):waterSegments!==1))throw Error('Invalid registered water segment budget');
  const waterGeometry=new THREE.PlaneGeometry(geometry.columns*size,geometry.rows*size,waterSegments,waterSegments);
  let waterMaterial;
  if(waterOptics){
   if(waterOptics.sourceRevision!==plan.sourceRevision||waterOptics.approval!=='approved')throw Error('Water optics must match approved saved scene');
   const positions=waterGeometry.getAttribute('position'),depths=[];
   for(let i=0;i<positions.count;i++){
    const x=positions.getX(i)+geometry.columns*size/2,z=geometry.rows*size/2-positions.getY(i);
    const ground=h(x,z);
    depths.push(ground===null?waterOptics.optics.depthMeters:Math.max(0,seaLevel-ground));
   }
   attachRegisteredWaterDepth(THREE,waterGeometry,depths);
   waterMaterial=createRegisteredWaterMaterial(THREE,waterOptics);
  }else waterMaterial=new THREE.MeshStandardMaterial({color:policy.seaColor,roughness:.5,metalness:.05});
  const water=new THREE.Mesh(waterGeometry,waterMaterial);water.rotation.x=-Math.PI/2;water.position.set(geometry.columns*size/2,seaLevel,geometry.rows*size/2);scene.add(water);
  let waterElapsed=0;
  // Detail regions own only instance buffers. Registered master geometry/material
  // is retained in a bounded cache (one entry per registered master or rail path).
  // The full terrain/road meshes stay mounted; no duplicate terrain on a switch.
  const foliageCache=new Map(),railCache=new Map(),released=new Set();
  let detailDisposed=false,stream=null,initialRegion=null;
  const colliderStorage=createRegisteredColliderStorage();
  const release=x=>{if(x&&typeof x.dispose==='function'&&!released.has(x)){released.add(x);x.dispose()}};
  const releaseMaterial=m=>{for(const a of [].concat(m??[])){for(const t of Object.values(a))if(t?.isTexture)release(t);release(a)}};
  const releasePieces=parts=>{for(const p of parts){release(p.geometry);releaseMaterial(p.material)}};
  const liveRegions=new Set();let createdRegions=0,releasedRegions=0,peakLiveRegions=0,releasedInstanceMeshes=0;
  const publishRegionAudit=()=>{container.dataset.detailResourceAudit=JSON.stringify({created:createdRegions,released:releasedRegions,live:liveRegions.size,peakLive:peakLiveRegions,releasedInstanceMeshes,masterGeometryCache:foliageCache.size,railAssetCache:railCache.size})};
  const releaseRegion=region=>{if(!region||!liveRegions.delete(region))return;for(const p of region.propResources??[])p.dispose();region.propResources=[];const result=releaseRegisteredDetailRegion(region);releasedRegions++;releasedInstanceMeshes+=result.releasedInstances;publishRegionAudit();return result};
  // Every level owns its instance buffers only. Cached actual GLB geometry/material
  // is shared across region transitions. Repartition only when membership changes.
  function prepareRailLodBatch(group,rows,levels){
   const batches={},o=new THREE.Object3D();
   for(const {level,parts,dimensions} of levels){
    const meshes=parts.map(p=>{const mesh=new THREE.InstancedMesh(p.geometry,p.material,rows.length);mesh.count=0;mesh.visible=false;group.add(mesh);return mesh});
    batches[level]={meshes,dimensions,selected:null};
   }
   return {rows,batches,update(cameraPosition,{forceNear=false}={}){
    const groups=forceNear?{near:rows,mid:[],far:[]}:partitionRegisteredRailLods(rows,cameraPosition,policy.guardrailLod),counts={};
    for(const [level,selected] of Object.entries(groups)){
     const batch=batches[level];counts[level]=selected.length;
     if(batch.selected?.length===selected.length&&selected.every((r,i)=>batch.selected[i]===r))continue;
     batch.selected=selected;
     for(const m of batch.meshes){
      m.count=selected.length;m.visible=selected.length>0;
      if(!selected.length)continue;
      selected.forEach((r,i)=>{o.position.set(r.x,r.y,r.z);o.rotation.set(0,r.yaw,0);o.scale.setScalar(r.pitch/batch.dimensions.spanX);o.updateMatrix();m.setMatrixAt(i,o.matrix)});
      m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();
     }
    }
    return counts;
   }};
  }
  function updateRailLods(region,position,options){
   const counts={near:0,mid:0,far:0};
   for(const b of region.railLodBatches){const partial=b.update(position,options);for(const level of Object.keys(counts))counts[level]+=partial[level]}
   container.dataset.railLodCounts=JSON.stringify(counts);return counts;
  }
  v.cleanup.push(()=>{detailDisposed=true;void colliderStorage?.close();if(stream)stream.dispose();else if(initialRegion)releaseRegion(initialRegion);for(const parts of foliageCache.values())releasePieces(parts);for(const job of railCache.values())job.then(r=>releasePieces(r.parts),()=>{});foliageCache.clear();railCache.clear()});
  const railAsset=({path,hash})=>{
   const cacheKey=JSON.stringify([path,hash]);
   if(!railCache.has(cacheKey)){
    const job=fetch(url(path)).then(async response=>{if(!response.ok)throw Error('Rail GLB '+response.status);const bytes=await response.arrayBuffer();await verifyRegisteredRailBytes(bytes,hash);return {gltf:await new GLTFLoader().parseAsync(bytes,new URL('.',url(path)).href),dimensions:registeredRailAccessorBounds(bytes)}}).then(({gltf,dimensions})=>{
     gltf.scene.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(gltf.scene),size=bounds.getSize(new THREE.Vector3());
     const parts=[];if([size.x,size.y,size.z].some((v,i)=>Math.abs(v-Object.values(dimensions)[i])>1e-5))throw Error('Registered rail accessor/loaded geometry mismatch '+path);
     if(![size.x,size.y,size.z].every(v=>Number.isFinite(v)&&v>0)){gltf.scene.traverse(m=>{release(m.geometry);releaseMaterial(m.material)});throw Error('ガードレール寸法不正: '+path)}
     gltf.scene.traverse(m=>{if(!m.isMesh)return;const g=m.geometry.clone();g.applyMatrix4(m.matrixWorld);g.translate(-(bounds.min.x+bounds.max.x)/2,-bounds.min.y,-(bounds.min.z+bounds.max.z)/2);parts.push({geometry:g,material:m.material});release(m.geometry)});
     if(detailDisposed){releasePieces(parts);throw Error('Detail viewport disposed')}
     return {parts,dimensions};
    });railCache.set(cacheKey,job);
   }
   return railCache.get(cacheKey);
  };
  // A single registration-driven loader for every authored GLB detail master.
  // Procedural legacy foliage remains test-only until it has a real registered asset.
  const registeredGeometryJobs=new Map();
  async function registeredGeometry(id,recipe){
   const a=worldProfile.registeredGeometryAssets?.[id],ref=recipe.registeredGlb;
   if(!a||!ref||ref.assetId!==a.assetId||ref.path!==a.path||ref.hash!==a.sha256||a.sourceMasterId!==id||a.sourceRenderProfile!==recipe.renderProfile||a.sourceHeightM!==recipe.dimensions.height_m||a.formalPlacementAllowed!==false||a.qualityStatus!=='test-only')throw Error('Registered GLB master reference mismatch: '+id);
   if(!registeredGeometryJobs.has(id))registeredGeometryJobs.set(id,(async()=>{
    const resp=await fetch(url(a.path));if(!resp.ok)throw Error('Registered GLB unavailable: '+id);
    const bytes=await resp.arrayBuffer();
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    if(bytes.byteLength!==a.bytes||hash!==a.sha256)throw Error('Registered GLB integrity mismatch: '+id);
    const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(bytes,'',resolve,reject));
    gltf.scene.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(gltf.scene);
    if(a.bounds)for(const [actual,expected] of [[bounds.min.toArray(),a.bounds.min],[bounds.max.toArray(),a.bounds.max]])if(actual.some((v,i)=>Math.abs(v-expected[i])>1e-6))throw Error('Registered GLB bounds drift: '+id);
    const parts=[];gltf.scene.traverse(m=>{if(m.isMesh){
     const geometry=m.geometry.clone();geometry.applyMatrix4(m.matrixWorld);
     const material=m.material;
     parts.push({geometry,material,yaw:0});
    }});
    if(!parts.length||a.triangles!==undefined&&parts.reduce((n,p)=>n+(p.geometry.index?p.geometry.index.count/3:p.geometry.attributes.position.count/3),0)!==a.triangles)throw Error('Registered GLB mesh count mismatch: '+id);
    if(detailDisposed){releasePieces(parts);throw Error('Detail viewport disposed')}
    foliageCache.set(id,parts);
    if(recipe.renderProfile==='lowpoly_rock_instanced_v1')container.dataset.registeredRockAsset=a.assetId;
    return parts;
   })());
   return registeredGeometryJobs.get(id);
  }
  async function buildRegion(regionPlan,ticket=prefetchRegisteredSceneRegion(regionPlan,{...regionPlan.focus,radiusMeters:regionPlan.policy.detailRadiusMeters})){
   if(detailDisposed)throw Error('Detail viewport disposed');
   const group=new THREE.Group(),region={group,revisionId:regionPlan.revisionId,focus:regionPlan.focus,railLodBatches:[],propResources:[]};
   liveRegions.add(region);createdRegions++;peakLiveRegions=Math.max(peakLiveRegions,liveRegions.size);publishRegionAudit();
   try{
    if(liveRegions.size>diagnostics.maxLiveRegions)throw Error('Registered region lifecycle exceeded registered limit');
    const detail=generateDetailInstances(regionPlan),rails=generateRegisteredRailInstances(regionPlan,worldProfile.collision),railBoundsByPath=new Map();
    const ownership=validateRegisteredDetailOwnership(regionPlan,ticket,detail,rails);
    for(const [id,{recipe,instances}] of detail.entries){
     if(recipe.renderProfile==='registered_test_prop_v1'){
      const [master,natureMaster]=await Promise.all([gameplay?.testProps??fetch(url('design/registered-test-props.json')).then(r=>r.json()),gameplay?.natureMaster??fetch(url('design/registered-nature-review.json')).then(r=>r.json())]);
      for(const instance of instances){
       const prop=await mountRegisteredTestProp({THREE,GLTFLoader,recipe,instance,focus:regionPlan.focus,master,natureMaster,onError:e=>{container.dataset.propAudioError=e.message}});
       region.propResources.push(prop);group.add(prop.scene);
      }
      continue;
     }
     if(!foliageCache.has(id)){if(recipe.registeredGlb)await registeredGeometry(id,recipe);else if(recipe.renderProfile==='lowpoly_rock_instanced_v1')throw Error('Registered rock requires a GLB master: '+id);else foliageCache.set(id,foliage(THREE,recipe));}
     for(const p of foliageCache.get(id))instanced(THREE,group,p.geometry,p.material,instances,(o,r)=>{o.position.set(r.x,r.y,r.z);o.rotation.set(0,r.rotation+p.yaw,0);o.scale.setScalar(r.scale)});
    }
    let railCount=0;
    for(const [path,rows] of rails){if(!rows.length)continue;
     const owners=regionPlan.roads.filter(r=>r.railPath===path),lods=owners[0]?.railLods;
     if(!lods||lods.length!==3||owners.some(r=>JSON.stringify(r.railLods)!==JSON.stringify(lods)))throw Error('Inconsistent registered guardrail LOD references: '+path);
     const levels=await Promise.all(lods.map(async lod=>({...lod,...await railAsset(lod)})));
     if(detailDisposed)throw Error('Detail viewport disposed');
     const canonical=validateRegisteredRailLodBounds(Object.fromEntries(levels.map(l=>[l.level,l.dimensions])),policy.guardrailLod);
     railBoundsByPath.set(path,canonical);
     region.railLodBatches.push(prepareRailLodBatch(group,rows,levels));railCount+=rows.length;
    }
    const derived=await deriveRegisteredRegionColliders({plan:regionPlan,detail,rails,policy:worldProfile.collision,materialIds:new Set(regionPlan.materialIds),railBoundsByPath,storage:colliderStorage});
    if(detailDisposed)throw Error('Detail viewport disposed');region.colliderIndex=derived.index;region.colliderDerivation=derived.stats;publishRegionAudit();
    Object.assign(region,{vegetationInstances:detail.count,railInstances:railCount,budgetSkipped:detail.skipped,baseCount:ownership.baseCount});
    return region;
   }catch(e){releaseRegion(region);throw e}
  }
  let activeRegion=null;
  sceneInspection.set(container,(placementId,probe)=>{
   if(!activeRegion)throw Error('No active registered region');
   const index=activeRegion.colliderIndex,prop=activeRegion.propResources.map(p=>p.getState()).find(p=>p.placementId===placementId)??null;
   return {revisionId:index.revisionId,prop,components:index.list().filter(r=>r.placementId===placementId),probe:probe?index.sweep(probe.from,probe.to,probe.actor):null};
  });
  v.cleanup.push(()=>sceneInspection.delete(container));
  function showRegion(region){
   activeRegion=region;v.colliderIndex=region.colliderIndex;
   Object.assign(container.dataset,{colliderCount:String(region.colliderIndex.list().length),vegetationInstances:String(region.vegetationInstances),railInstances:String(region.railInstances),budgetSkipped:String(region.budgetSkipped),detailFocusX:String(region.focus.x),detailFocusZ:String(region.focus.z),detailRevision:region.revisionId,detailRegisteredBases:String(region.baseCount),registeredPropCount:String(region.propResources.length),colliderDerivation:JSON.stringify(region.colliderDerivation)});
  }
  initialRegion=await buildRegion(plan);
  if(detailDisposed||!container.isConnected){releaseRegion(initialRegion);initialRegion=null;v.dispose();return}
  scene.add(initialRegion.group);showRegion(initialRegion);
  const {prefetchFraction,lookaheadFraction}=policy.detailStreaming??{};
  if(![prefetchFraction,lookaheadFraction].every(Number.isFinite))throw Error('Registered detail streaming policy missing');
  stream=createRegisteredDetailStream({plan,initial:initialRegion,prepare:buildRegion,release:releaseRegion,prefetchFraction,lookaheadFraction,
   swap(next,previous){scene.add(next.group);previous.group.removeFromParent();showRegion(next)},
   onStatus({state,revisionId,serial,cells,error,reason}){Object.assign(container.dataset,{detailStreamState:state,detailRegionSerial:String(serial),prefetchRevision:revisionId,prefetchError:error??'',detailBlockedReason:reason??''});if(cells!==undefined)container.dataset.prefetchCells=String(cells);}
  });
  container.dataset.detailRegionSerial='0';
  v.ensureDetailForMove=move=>stream.authorize(move);
  const y=focus.y??seaLevel,distance=policy.defaultCameraDistanceMeters;
  controls.target.set(focus.x,y+4,focus.z);camera.position.set(focus.x+distance*.55,y+distance*.55,focus.z+distance*.8);controls.maxDistance=geometry.columns*size*1.8;controls.update();updateRailLods(activeRegion,camera.position);
  // Render first frame before declaring success; canvas must be actually mounted.
  if(!container.isConnected){v.dispose();return}
  v.renderer.render(scene,camera);
  Object.assign(container.dataset,{sceneReady:'true',drawCalls:String(v.renderer.info.render.calls),revisionId:plan.revisionId,bases:String(plan.counts.bases),surfaces:String(plan.counts.surfaces),roads:String(plan.counts.roads),layer3:String(plan.counts.layer3),triangles:String(v.renderer.info.render.triangles)});
  const env=gameplay?mountDev2Environment({THREE,scene,camera,container,master:gameplay.environmentMaster,profile:worldProfile.environment,terrainMaterials:matCache,ambient:v.ambient,sun:v.sun}):null;
  if(env){v.environment=env;environments.set(container,env);v.cleanup.push(()=>{environments.delete(container);env.dispose()})}
  let player=null;
  if(gameplay){try{player=await mountRegisteredGameplay({THREE,GLTFLoader,container,viewport:v,plan,gameplay,colliderIndex:v.colliderIndex});v.cleanup.push(()=>player.dispose())}catch(e){container.dataset.gameplayError=e.message}}
  // Explicit QA-only same-frame A/B: only rail LOD selection changes. Keep
  // the camera, active saved revision, actor, weather, and collider identical.
  if(new URLSearchParams(container.ownerDocument.defaultView.location.search).get('registeredLodAudit')==='1'&&activeRegion){
   const region=activeRegion,serial=container.dataset.detailRegionSerial,cameraKey=JSON.stringify([camera.position.toArray(),camera.quaternion.toArray()]);
   const frames=[];
   const sample=(options)=>{const counts=updateRailLods(region,camera.position,options);v.renderer.render(scene,camera);
    // Grab the actual WebGL backbuffer synchronously before the next animation frame.
    // Canvas readback is QA-only; normal gameplay pays no screenshot cost.
    frames.push(v.renderer.domElement.toDataURL('image/png'));
    return {counts,drawCalls:v.renderer.info.render.calls,triangles:v.renderer.info.render.triangles,colliders:region.colliderIndex.list().length};};
   let before,after;
   try{before=sample({forceNear:true});after=sample({forceNear:false})}
   finally{updateRailLods(region,camera.position)}
   if(!before||!after||before.colliders!==after.colliders||Object.values(before.counts).reduce((a,b)=>a+b,0)!==Object.values(after.counts).reduce((a,b)=>a+b,0))throw Error('Rail LOD A/B changed placement or collision');
   container.__registeredRailLodFrames=frames;
   v.cleanup.push(()=>{delete container.__registeredRailLodFrames});
   container.dataset.railLodAudit=JSON.stringify({source:'actual-three-renderer-info',revisionId:plan.revisionId,serial,cameraKey,before,after,delta:{drawCalls:after.drawCalls-before.drawCalls,triangles:after.triangles-before.triangles},visualQualityVerified:false});
  }
  v.start(dt=>{if(waterMaterial.userData.updateWaterTime){waterElapsed+=dt;waterMaterial.userData.updateWaterTime(waterElapsed)}if(env){env.update(dt);container.dataset.environmentHour=String(env.getState().displayHour)}player?.update(dt);if(activeRegion){
   updateRailLods(activeRegion,camera.position);
   const listener={x:Number(container.dataset.actorX??camera.position.x),z:Number(container.dataset.actorZ??camera.position.z),unlocked:container.dataset.audioUnlocked==='true'};
   for(const prop of activeRegion.propResources)prop.update(dt,listener);
   if(activeRegion.propResources.length)container.dataset.registeredProps=JSON.stringify(activeRegion.propResources.map(p=>p.getState()));
  }});return v;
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


/** Compare actual renderer snapshots only when camera/scene/quality conditions match. */
export function compareRegisteredRenderMetrics(before,after){
 const valid=x=>x?.source==='actual-three-renderer-info'&&
  typeof x.revisionId==='string'&&x.revisionId.length>0&&
  typeof x.cameraKey==='string'&&x.cameraKey.length>0&&
  typeof x.qualitySignature==='string'&&x.qualitySignature.length>0&&
  ['idle','walk','attack'].includes(x.phase)&&Number.isSafeInteger(x.detailRegionSerial)&&x.detailRegionSerial>=0&&
  ['drawCalls','triangles','frameTimeMs','geometryCount','textureCount'].every(k=>Number.isFinite(x[k])&&x[k]>=0)&&
  (x.frameSampleCount===undefined||(Number.isSafeInteger(x.frameSampleCount)&&x.frameSampleCount>0));
 if(!valid(before)||!valid(after)||before.revisionId!==after.revisionId||
  before.cameraKey!==after.cameraKey||before.qualitySignature!==after.qualitySignature||
  before.phase!==after.phase||before.detailRegionSerial!==after.detailRegionSerial)
  throw Error('Registered render comparison requires identical scene, camera and quality');
 const resourceKeys=['geometryBytes','instanceBytes','textureBaseBytes','textureEstimatedMipBytes','estimatedTotalBytes','unknownTextureCount'];
 const hasResources=before.resources!==undefined||after.resources!==undefined;
 if(hasResources&&(!before.resources||!after.resources||
   !resourceKeys.every(k=>Number.isSafeInteger(before.resources[k])&&before.resources[k]>=0&&
     Number.isSafeInteger(after.resources[k])&&after.resources[k]>=0)||
   before.resources.estimatedTotalBytes!==before.resources.geometryBytes+before.resources.instanceBytes+before.resources.textureEstimatedMipBytes||
   after.resources.estimatedTotalBytes!==after.resources.geometryBytes+after.resources.instanceBytes+after.resources.textureEstimatedMipBytes))
  throw Error('Registered render comparison requires matching valid resource measurements');
 const delta=Object.fromEntries(['drawCalls','triangles','frameTimeMs','geometryCount','textureCount'].map(k=>[k,after[k]-before[k]]));
 const resourceDelta=hasResources?Object.fromEntries(resourceKeys.map(k=>[k,after.resources[k]-before.resources[k]])):null;
 return {revisionId:after.revisionId,cameraKey:after.cameraKey,qualitySignature:after.qualitySignature,phase:after.phase,detailRegionSerial:after.detailRegionSerial,before,after,delta,resourceDelta,measured:true,qualityVerifiedExternally:false};
}
