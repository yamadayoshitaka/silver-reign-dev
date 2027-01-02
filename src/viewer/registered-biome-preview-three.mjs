import {deriveRegisteredBiomeCandidates} from '../core/registered-biome-patterns.mjs';
// Test-only preview adapter: never writes to a saved map or gameplay placement registry.
export async function mountRegisteredBiomePreview({THREE,GLTFLoader,group,savedMap,registry,assetBaseUrl,terrainHeight=()=>0,densityPerCell=3}){
 if(!THREE||!GLTFLoader||!group||typeof assetBaseUrl!=='function')throw Error('Registered preview renderer dependencies required');
 const candidates=deriveRegisteredBiomeCandidates(savedMap,registry,{densityPerCell});
 const assets=new Map(registry.modelAssets.map(a=>[a.id,a]));
 const batches=new Map();
 for(const row of candidates){
  if(!assets.has(row.masterId))continue; // Legacy assets use the existing registered runtime, not this adapter.
  if(!batches.has(row.masterId))batches.set(row.masterId,[]);
  batches.get(row.masterId).push(row);
 }
 const resources=[],audit=[];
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
   const gltf=await new Promise((resolve,reject)=>new GLTFLoader().parse(bytes,'',resolve,reject));
   gltf.scene.updateMatrixWorld(true);
   const meshes=[];gltf.scene.traverse(node=>{if(node.isMesh){const geometry=node.geometry.clone();geometry.applyMatrix4(node.matrixWorld);meshes.push({geometry,material:node.material})}});
   const triangles=meshes.reduce((sum,m)=>sum+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0);
   if(triangles!==asset.triangleCount){for(const m of meshes)m.geometry.dispose();throw Error('Preview GLB triangle count mismatch: '+id)}
   for(const {geometry,material} of meshes){
    // Material policy is master-owned; GLB geometry stays minimal and is shared across instances.
    const pbr=asset.pbrPreview;
    let drawMaterial=material;
    if(pbr){
     if(!Number.isFinite(pbr.roughness)||pbr.roughness<0||pbr.roughness>1||!Number.isFinite(pbr.metalness)||pbr.metalness<0||pbr.metalness>1)throw Error('Invalid preview PBR master: '+id);
     drawMaterial=material.clone();drawMaterial.roughness=pbr.roughness;drawMaterial.metalness=pbr.metalness;
    }
    const mesh=new THREE.InstancedMesh(geometry,drawMaterial,rows.length),obj=new THREE.Object3D();
    rows.forEach((r,i)=>{const y=terrainHeight(r.x,r.z);if(!Number.isFinite(y))throw Error('Invalid preview terrain height');obj.position.set(r.x,y,r.z);obj.scale.setScalar(r.scale);obj.rotation.set(0,r.yawRadians??0,0);obj.updateMatrix();mesh.setMatrixAt(i,obj.matrix)});
    mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.userData={registeredPreviewMasterId:id,sourceRevision:savedMap.revision,formalPlacementAllowed:false};
    mesh.frustumCulled=true;mesh.userData.lodNearMeters=lodNear;mesh.userData.lodFarMeters=lodFar;
    group.add(mesh);resources.push({mesh,geometry,material:drawMaterial!==material?drawMaterial:null});audit.push({masterId:id,instances:rows.length,trianglesPerInstance:triangles,drawCalls:1,renderedTriangles:triangles*rows.length});
   }
  }
 }catch(error){for(const r of resources){group.remove(r.mesh);r.geometry.dispose();r.material?.dispose()}throw error}
 return {audit,candidateCount:candidates.length,dispose(){for(const r of resources){group.remove(r.mesh);r.geometry.dispose();r.material?.dispose()}}};
}
