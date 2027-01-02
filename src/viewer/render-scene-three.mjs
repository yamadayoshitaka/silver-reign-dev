import {createRegisteredWaterMaterial,attachRegisteredWaterDepth} from "./registered-water-material.mjs";
// DD-08/09: Three.js adapter; import a Three namespace and GLTFLoader constructor from the host.
// No object-specific branching; caller must supply the saved-stage-derived render plan.
function cloneFixtureNode(node,seen=new WeakMap()){
 if(node===null||typeof node!=="object")return node;
 if(seen.has(node))return seen.get(node);
 const copy=Array.isArray(node)?[]:Object.create(Object.getPrototypeOf(node));
 seen.set(node,copy);
 for(const key of Reflect.ownKeys(node)){
  const descriptor=Object.getOwnPropertyDescriptor(node,key);
  if("value" in descriptor)descriptor.value=cloneFixtureNode(descriptor.value,seen);
  Object.defineProperty(copy,key,descriptor);
 }
 return copy;
}
export async function renderRegisteredScene({THREE,GLTFLoader,scene,plan,assetBaseUrl="",deferActivation=false,assetCache,cloneSkinnedScene}){
 if(!THREE||!GLTFLoader||!scene||!plan||plan.sourceRevision<1)throw Error("valid saved scene and Three.js adapter required");
 const loader=new GLTFLoader();
 const created=[];
 const ownedMaterials=[];
 // Reuse each registered GLB download within this saved revision. Clone scene
 // nodes per placement so transform and material assignment stay independent.
 const loadedGeometry=assetCache??new Map();
 if(!(loadedGeometry instanceof Map))throw Error("registered GLB cache must be a Map");
 const cleanup=()=>{for(const root of created)scene.remove(root);for(const material of ownedMaterials)material.dispose?.()};
 const load=(url)=>new Promise((resolve,reject)=>loader.load(url,resolve,undefined,reject));
 try{
  const placements=[
   ...(plan.terrain??[]).filter(t=>t.geometry?.length).map(t=>({
    instanceId:JSON.stringify(["terrain",t.masterId,t.x,t.z]),
    transform:{x:t.x,z:t.z,rotation:0,elevation:0},
    geometry:t.geometry,materials:t.materials
   })),
   ...(plan.objects??[])
  ];
  for(const object of placements){
   const root=new THREE.Group();
   created.push(root);
   root.name=object.instanceId;
   const transform=object.transform??{};
   root.position.set(transform.x??0,transform.elevation??transform.y??0,transform.z??0);
   root.rotation.y=transform.rotation??0;
   for(const geometry of object.geometry??[]){
    const path=geometry.assetPath;
    if(typeof path!=="string"||!path.endsWith(".glb")||path.startsWith("/")||path.split("/").some(part=>part===".."||part==="."||!part)||!/^[a-zA-Z0-9_./-]+$/.test(path))throw Error("unsafe or invalid registered GLB path: "+path);
    let pending=loadedGeometry.get(path);
    if(!pending){pending=load(assetBaseUrl+path);loadedGeometry.set(path,pending);}
    let gltf;
    try{gltf=await pending;}catch(error){if(loadedGeometry.get(path)===pending)loadedGeometry.delete(path);throw error;}
    const hasSkinnedMesh=(()=>{let found=false;gltf.scene.traverse?.(node=>{if(node.isSkinnedMesh)found=true});return found})();
    if(hasSkinnedMesh&&typeof cloneSkinnedScene!=="function")throw Error("Skinned registered GLB requires skeleton-safe clone adapter: "+path);
    const model=hasSkinnedMesh?cloneSkinnedScene(gltf.scene):typeof gltf.scene.clone==="function"?gltf.scene.clone(true):cloneFixtureNode(gltf.scene);
    if(!model||model===gltf.scene)throw Error("Registered GLB clone must be independent: "+path);
    if(object.materials?.length){
     const pbr=object.materials[0].pbr??{};
     for(const key of ["metalness","roughness","opacity"])if(pbr[key]!==undefined&&(typeof pbr[key]!=="number"||!Number.isFinite(pbr[key])||pbr[key]<0||pbr[key]>1))throw Error("invalid registered PBR "+key);
     const material=new THREE.MeshStandardMaterial({
      ...(pbr.color!==undefined?{color:pbr.color}:{}),
      ...(pbr.metalness!==undefined?{metalness:pbr.metalness}:{}),
      ...(pbr.roughness!==undefined?{roughness:pbr.roughness}:{}),
      ...(pbr.opacity!==undefined?{opacity:pbr.opacity,transparent:pbr.opacity<1}:{})
     });
     ownedMaterials.push(material);
     model.traverse?.(node=>{if(node.isMesh)node.material=material});
    }
    // Water optics are applied only to explicitly registered water meshes whose
    // saved bathymetry attribute is present. No implicit water substitution.
    if(object.waterOpticsMaster){
     const waterMaster=object.waterOpticsMaster;
     if(waterMaster.sourceRevision!==plan.sourceRevision)throw Error("Water optics revision mismatch");
     let waterMeshes=0;
     model.traverse?.(node=>{
      if(!node.isMesh)return;
      if(!node.geometry?.getAttribute?.("registeredWaterDepth")){
       node.geometry=node.geometry.clone();
       attachRegisteredWaterDepth(THREE,node.geometry,waterMaster.depthMeters);
      }
      const depth=node.geometry?.getAttribute?.("registeredWaterDepth");
      if(!depth||depth.count!==node.geometry?.getAttribute?.("position")?.count)throw Error("Registered water bathymetry missing");
      const waterMaterial=createRegisteredWaterMaterial(THREE,waterMaster);
      ownedMaterials.push(waterMaterial);node.material=waterMaterial;
      node.renderOrder=waterMaster.renderOrder??1;waterMeshes++;
     });
     if(!waterMeshes)throw Error("Registered water mesh missing");
    }
    root.add(model);
   }
   if(!deferActivation)scene.add(root);
  }
  let disposed=false,activated=!deferActivation;
  return {sourceRevision:plan.sourceRevision,instances:created,activate(){
   if(disposed)throw Error("Cannot activate disposed scene");
   if(!activated){for(const root of created)scene.add(root);activated=true;}
  },dispose(){
   if(disposed)return;disposed=true;cleanup();
  }};
 }catch(error){cleanup();throw error}
}
