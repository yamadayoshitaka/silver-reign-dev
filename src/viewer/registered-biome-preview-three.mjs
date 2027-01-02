import {deriveRegisteredBiomeCandidates} from '../core/registered-biome-patterns.mjs';
import {mergeLayer3CandidateMasters} from '../core/layer3-generated-registry.mjs';
// Test-only preview adapter: never writes to a saved map or gameplay placement registry.
export async function mountRegisteredBiomePreview({THREE,GLTFLoader,group,savedMap,registry,assetBaseUrl,terrainHeight=()=>0,densityPerCell=3,generatedRegistry=null}){
 if(!THREE||!GLTFLoader||!group||typeof assetBaseUrl!=='function')throw Error('Registered preview renderer dependencies required');
 // Generated candidates are opt-in and must have actual GLBs available at assetBaseUrl.
 if(generatedRegistry)registry=mergeLayer3CandidateMasters(registry,generatedRegistry);
 const candidates=deriveRegisteredBiomeCandidates(savedMap,registry,{densityPerCell});
 const slopeReviewCandidateCount=candidates.filter(row=>row.slopeReviewRequired).length;
 const assets=new Map(registry.modelAssets.map(a=>[a.id,a]));
 const batches=new Map();
 const omittedRegisteredIds=new Set();
 for(const row of candidates){
  if(!assets.has(row.masterId)){omittedRegisteredIds.add(row.masterId);continue} // Never pretend legacy candidates were rendered.
  if(!batches.has(row.masterId))batches.set(row.masterId,[]);
  batches.get(row.masterId).push(row);
 }
 const resources=[],audit=[];
 const lodPairs=new Map();
 for(const a of assets.values())if(a.lod===1){const nearId=a.id.replace(/_LOD1_CANDIDATE$/,'_LOD0_CANDIDATE');if(assets.has(nearId))lodPairs.set(nearId,a)}
 const registeredCandidateCount=[...batches.values()].reduce((n,rows)=>n+rows.length,0);
 const ownedGeometries=new Set(),ownedMaterials=new Set();
 const sourceMaterials=new Set();
 const spatialBatches=[];
 const renderPolicy=registry.previewRenderPolicy??{};
 const maxInstances=renderPolicy.maxInstances??12000;
 if(!Number.isSafeInteger(maxInstances)||maxInstances<1||maxInstances>100000)throw Error('Invalid registered preview instance budget');
 if([...batches.values()].reduce((n,rows)=>n+rows.length,0)>maxInstances)throw Error('Registered preview instance budget exceeded');
 const lodNear=renderPolicy.lodNearMeters??60,lodFar=renderPolicy.lodFarMeters??180;
 if(!Number.isFinite(lodNear)||!Number.isFinite(lodFar)||lodNear<=0||lodFar<=lodNear)throw Error('Invalid registered preview LOD distances');
 try{
  for(const [id,rows] of batches){
   const asset=assets.get(id);
   if(asset.qualityStatus!=='test-only'||asset.formalPlacementAllowed!==false||!asset.path.endsWith('.glb')||!Number.isSafeInteger(asset.triangleCount)||asset.triangleCount<=0||asset.triangleCount>1000)throw Error('Unapproved registered preview GLB: '+id);
   const response=await fetch(assetBaseUrl(asset.path));if(!response.ok)throw Error('Missing preview GLB: '+id);
   const bytes=await response.arrayBuffer();
   if(bytes.byteLength!==asset.bytes)throw Error('Preview GLB byte count mismatch: '+id);
   if(asset.gitBlobSha){
    if(!/^[a-f0-9]{40}$/.test(asset.gitBlobSha))throw Error('Invalid registered Git blob SHA: '+id);
    if(!globalThis.crypto?.subtle)throw Error('GLB integrity crypto unavailable');
    const prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\\0'.replace('\\0','\u0000'));
    const raw=new Uint8Array(prefix.byteLength+bytes.byteLength);raw.set(prefix);raw.set(new Uint8Array(bytes),prefix.byteLength);
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-1',raw));
    const actual=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
    if(actual!==asset.gitBlobSha)throw Error('Preview GLB Git blob SHA mismatch: '+id);
   }
   const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(bytes,'',resolve,reject));
   gltf.scene.updateMatrixWorld(true);
   const meshes=[];gltf.scene.traverse(node=>{if(node.isMesh){const geometry=node.geometry.clone();geometry.applyMatrix4(node.matrixWorld);meshes.push({geometry,material:node.material});for(const m of (Array.isArray(node.material)?node.material:[node.material]))if(m)sourceMaterials.add(m)}});
   for(const m of meshes)ownedGeometries.add(m.geometry);
   const triangles=meshes.reduce((sum,m)=>sum+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0);
   if(triangles!==asset.triangleCount)throw Error('Preview GLB triangle count mismatch: '+id)
   const tileMeters=renderPolicy.spatialBatchMeters??24;
   if(!Number.isFinite(tileMeters)||tileMeters<=0||tileMeters>256)throw Error('Invalid spatial batch size');
   const clusters=new Map();
   for(const row of rows){const key=Math.floor(row.x/tileMeters)+':'+Math.floor(row.z/tileMeters);if(!clusters.has(key))clusters.set(key,[]);clusters.get(key).push(row)}
   for(const {geometry,material} of meshes){
    ownedGeometries.add(geometry);geometry.computeBoundingSphere();
    // Material policy is master-owned; GLB geometry stays minimal and is shared across instances.
    const pbr=asset.pbrPreview;
    let drawMaterial=material;
    if(pbr){
     if(!Number.isFinite(pbr.roughness)||pbr.roughness<0||pbr.roughness>1||!Number.isFinite(pbr.metalness)||pbr.metalness<0||pbr.metalness>1)throw Error('Invalid preview PBR master: '+id);
     drawMaterial=material.clone();drawMaterial.roughness=pbr.roughness;drawMaterial.metalness=pbr.metalness;ownedMaterials.add(drawMaterial);
    }
    for(const clusterRows of clusters.values()){
     const mesh=new THREE.InstancedMesh(geometry,drawMaterial,clusterRows.length),obj=new THREE.Object3D();
     const center=new THREE.Vector3();const worldPositions=[];
     clusterRows.forEach((r,i)=>{const y=terrainHeight(r.x,r.z);if(!Number.isFinite(y))throw Error('Invalid preview terrain height');obj.position.set(r.x,y,r.z);obj.scale.setScalar(r.scale);obj.rotation.set(0,r.yawRadians??0,0);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix);center.add(obj.position);worldPositions.push({position:obj.position.clone(),scale:r.scale})});
     center.multiplyScalar(1/clusterRows.length);
     mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.userData={registeredPreviewMasterId:id,sourceRevision:savedMap.revision,formalPlacementAllowed:false,lodNearMeters:lodNear,lodFarMeters:lodFar};
     mesh.frustumCulled=true;group.add(mesh);resources.push({mesh});
     const geometryRadius=geometry.boundingSphere?.radius??0;
     let radius=0;for(const r of worldPositions)radius=Math.max(radius,r.position.distanceTo(center)+r.scale*geometryRadius);
     spatialBatches.push({mesh,center,radius,nearId:id,submeshIndex:meshes.findIndex(m=>m.geometry===geometry)});
    }
    audit.push({masterId:id,instances:rows.length,trianglesPerInstance:triangles,drawCalls:clusters.size,renderedTriangles:triangles*rows.length});
   }
  }
 }catch(error){for(const r of resources)group.remove(r.mesh);for(const g of ownedGeometries)g.dispose();for(const m of ownedMaterials)m.dispose();for(const m of sourceMaterials)m.dispose();throw error}
 // LOD1 geometry is loaded only for a registered pair with the exact same 2D-derived instances.
 // A missing or unverified LOD1 must never replace a valid near mesh.
 const lodSwitches=new Map();
 try{
  for(const batch of [...spatialBatches]){
   const farAsset=lodPairs.get(batch.nearId);
   if(!farAsset)continue;
   let entry=lodSwitches.get(batch.nearId);
   if(!entry){
    const response=await fetch(assetBaseUrl(farAsset.path));if(!response.ok)throw Error('Missing LOD1 GLB: '+farAsset.id);
    const bytes=await response.arrayBuffer();if(bytes.byteLength!==farAsset.bytes)throw Error('LOD1 GLB bytes mismatch: '+farAsset.id);
    if(!/^[a-f0-9]{40}$/.test(farAsset.gitBlobSha)||!globalThis.crypto?.subtle)throw Error('LOD1 integrity unavailable: '+farAsset.id);
    const prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\\0'.replace('\\0','\u0000'));
    const raw=new Uint8Array(prefix.byteLength+bytes.byteLength);raw.set(prefix);raw.set(new Uint8Array(bytes),prefix.byteLength);
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-1',raw));
    if(Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')!==farAsset.gitBlobSha)throw Error('LOD1 SHA mismatch: '+farAsset.id);
    const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(bytes,'',resolve,reject));
    gltf.scene.updateMatrixWorld(true);const meshes=[];
    gltf.scene.traverse(node=>{if(node.isMesh){const geometry=node.geometry.clone();geometry.applyMatrix4(node.matrixWorld);ownedGeometries.add(geometry);meshes.push({geometry,material:node.material});for(const m of (Array.isArray(node.material)?node.material:[node.material]))if(m)sourceMaterials.add(m)}});
    const count=meshes.reduce((n,m)=>n+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0);
    if(count!==farAsset.triangleCount)throw Error('LOD1 triangle mismatch: '+farAsset.id);
    entry={nearId:batch.nearId,meshes};lodSwitches.set(batch.nearId,entry);
   }
   // GLBs generated for this layer use one material per mesh; preserve each source material.
   const near=batch.mesh;
   // One far replacement per near draw batch; avoid duplicating the whole LOD1 model for every near submesh.
   const farGeometry=entry.meshes[batch.submeshIndex??0]?.geometry;
   const farMaterial=entry.meshes[batch.submeshIndex??0]?.material;
   if(!farGeometry)throw Error('Missing matching LOD1 submesh: '+farAsset.id+' index '+batch.submeshIndex);
   for(const {geometry,material} of [{geometry:farGeometry,material:farMaterial}]){
    const far=new THREE.InstancedMesh(geometry,material,near.count);
    far.instanceMatrix.copy(near.instanceMatrix);far.instanceMatrix.needsUpdate=true;
    far.visible=false;far.frustumCulled=true;far.userData={...near.userData,registeredPreviewMasterId:farAsset.id};
    group.add(far);resources.push({mesh:far});batch.farMeshes??=[];batch.farMeshes.push(far);
   }
  }
 }catch(error){for(const r of resources)group.remove(r.mesh);for(const g of ownedGeometries)g.dispose();for(const m of ownedMaterials)m.dispose();for(const m of sourceMaterials)m.dispose();throw error}
 return {audit,candidateCount:candidates.length,slopeReviewCandidateCount,renderedCandidateCount:registeredCandidateCount,omittedRegisteredIds:[...omittedRegisteredIds],update(camera){if(!camera?.position)throw Error('Preview camera required');let visible=0;for(const batch of spatialBatches){const distance=batch.center.distanceTo(camera.position);const within=distance-batch.radius<=lodFar;const useFar=within&&!!batch.farMeshes&&distance-batch.radius>lodNear;batch.mesh.visible=within&&!useFar;for(const mesh of batch.farMeshes??[])mesh.visible=useFar;if(within)visible++}return {visibleBatches:visible,totalBatches:spatialBatches.length,farCulledBatches:spatialBatches.length-visible}},dispose(){for(const r of resources)group.remove(r.mesh);for(const g of ownedGeometries)g.dispose();for(const m of ownedMaterials)m.dispose();for(const m of sourceMaterials)m.dispose()}};
}
