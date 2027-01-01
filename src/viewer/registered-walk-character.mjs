import {buildCandidateClips} from '../core/dev2-physics/animation-master-clip-builder.mjs';
// Test-only adapter for independently verified, registered skinned character GLBs.
// No built-in character/animation fallback, procedural motion, or runtime source-repository references.
const finite = Number.isFinite;
const hasId = row => typeof row?.id === "string" && row.id.length > 0;
const motionRoles = ["idle", "walk", "attack"];
function modelUrl(base, path, encoding) {
  if (typeof path !== "string" || !(encoding==="gzip" ? path.endsWith(".glb.gz") : path.endsWith(".glb")) || !/^[a-zA-Z0-9_./-]+$/.test(path) ||
      path.startsWith("/") || path.split("/").some(segment => !segment || segment === "." || segment === "..")) {
    throw Error("Invalid local registered model path");
  }
  // Host may use a path relative to its HTML page, but not an external origin/protocol.
  if (typeof base !== "string" || (base && (!base.endsWith("/") || base.startsWith("//") || !/^[a-zA-Z0-9_./-]+$/.test(base)))) {
    throw Error("Invalid local model base path");
  }
  return base + path;
}
function validateRegistration(character, model, motionMasters) {
  if (!hasId(character) || !hasId(model) || character.qualityStatus !== "test-only" || model.qualityStatus !== "test-only" ||
      character.modelId !== model.id || !(character.scale > 0) ||
      ![character.scale, character.footOriginY, character.forwardYawRadians, character.fadeSeconds].every(finite) ||
      character.fadeSeconds < 0 || character.fadeSeconds > 1 ||
      !character.motionIds?.idle || !character.motionIds?.walk ||
      Object.keys(character.motionIds).some(role => !motionRoles.includes(role))) {
    throw Error("Invalid test-only character/model registration");
  }
  if (!Array.isArray(motionMasters)) throw Error("Missing registered motion masters");
  const byId = new Map();
  for (const motion of motionMasters) {
    if (!hasId(motion) || byId.has(motion.id)) throw Error("Invalid or duplicate motion ID");
    byId.set(motion.id, motion);
  }
  const motions = new Map();
  const clipNames = new Set();
  for (const role of motionRoles) {
    const id = character.motionIds[role];
    if (role === "attack" && (id === null || id === undefined)) continue;
    const motion = byId.get(id);
    if (!motion || motion.modelId !== model.id || motion.qualityStatus !== "test-only" ||
        typeof motion.clipName !== "string" || !motion.clipName || clipNames.has(motion.clipName) ||
        motion.loop !== (role !== "attack") || motion.rootMotionPolicy !== "in-place") {
      throw Error("Invalid registered " + role + " motion");
    }
    clipNames.add(motion.clipName);
    motions.set(role, motion);
  }
  return motions;
}
function collectSkinnedBones(scene) {
  const bones = new Set();
  scene.traverse(node => {
    if (node.isSkinnedMesh && Array.isArray(node.skeleton?.bones) &&
        node.geometry?.attributes?.skinIndex && node.geometry?.attributes?.skinWeight) {
      for (const bone of node.skeleton.bones) if (bone?.isBone) bones.add(bone);
    }
  });
  if (!bones.size) throw Error("Registered character GLB has no skinned skeleton");
  return bones;
}
function realBoneTrack(track, bones) {
  if (typeof track?.name !== "string" || !track.times?.length || !track.values?.length) return false;
  const match = /^(.*)\.(position|quaternion|rotation|scale)$/.exec(track.name);
  if (!match) return false;
  const node = match[1];
  // GLTFLoader names tracks by the actual Object3D name (or UUID when unnamed).
  // A name must resolve uniquely within this registered skeleton.
  return Array.from(bones).filter(bone => bone.uuid === node || bone.name === node).length === 1;
}
function varyingBoneTrack(track,bones){
  if(!realBoneTrack(track,bones)||track.times.length<2||track.values.length%track.times.length!==0)return false;
  const stride=track.values.length/track.times.length;
  if(!stride||!Array.from(track.times).every(finite)||!Array.from(track.values).every(finite))return false;
  for(let i=1;i<track.times.length;i++)if(track.times[i]<=track.times[i-1])return false;
  for(let i=stride;i<track.values.length;i++)if(Math.abs(track.values[i]-track.values[i%stride])>1e-6)return true;
  return false;
}
function poseBones(clip,bones){
  const selected=[];
  for(const track of clip.tracks??[]){
    if(!varyingBoneTrack(track,bones))continue;
    const name=track.name.replace(/\.(position|quaternion|rotation|scale)$/,'');
    const bone=[...bones].find(b=>b.uuid===name||b.name===name);
    if(bone&&!selected.includes(bone))selected.push(bone);
    if(selected.length===8)break;
  }
  return selected;
}
function signatureForBones(bones){
  return bones.map(b=>[b.position?.x,b.position?.y,b.position?.z,b.quaternion?.x,b.quaternion?.y,b.quaternion?.z,b.quaternion?.w,b.scale?.x,b.scale?.y,b.scale?.z].map(v=>finite(v)?v.toFixed(5):'').join(',')).join(';');
}
// Exact skinned vertices at the current animation time, in the same world coordinates
// as saved L1 terrain. Only called for registered grounded down/recover motions.
/** Apply only visual Y correction in the saved L1 world frame; never move capsule feet. */
export function resolveRegisteredGroundPoseCorrection({report,maxCorrectionM,capsuleFootY,supportFootY}){
 if(!report||![report.minClearance,maxCorrectionM,capsuleFootY,supportFootY].every(finite)||
  maxCorrectionM<=0||capsuleFootY<supportFootY-1e-4)
  throw Error('Ground pose support must use valid saved L1 world coordinates');
 const correctionM=Math.max(0,-report.minClearance);
 if(correctionM>maxCorrectionM+1e-9)throw Error('Ground pose correction exceeds registered limit');
 return {correctionM,correctedMinClearance:report.minClearance+correctionM,capsuleFootY};
}
export function measureSkinnedGroundClearance({meshes,vector,sampleGroundY}){
  let minY=Infinity,minClearance=Infinity,count=0;
  for(const mesh of meshes){
    const n=mesh.geometry?.attributes?.position?.count;
    if(!Number.isSafeInteger(n)||n<=0||typeof mesh.getVertexPosition!=='function')throw Error('Invalid skinned support geometry');
    for(let index=0;index<n;index++){
      mesh.getVertexPosition(index,vector).applyMatrix4(mesh.matrixWorld);
      const ground=sampleGroundY(vector.x,vector.z);
      if(![ground,vector.x,vector.y,vector.z].every(finite))throw Error('Skinned support outside saved L1 terrain');
      minY=Math.min(minY,vector.y);minClearance=Math.min(minClearance,vector.y-ground);count++;
    }
  }
  if(!count)throw Error('No skinned vertices for ground support');
  return {minY,minClearance,count};
}
function extractClips(gltf, registered) {
  if (!gltf?.scene?.traverse || !Array.isArray(gltf.animations)) throw Error("Invalid character GLB");
  const bones = collectSkinnedBones(gltf.scene);
  const result = new Map();
  for (const [role, motion] of registered) {
    const clips = gltf.animations.filter(clip => clip.name === motion.clipName);
    if (clips.length !== 1 || !finite(clips[0].duration) || clips[0].duration <= 0 ||
        !Array.isArray(clips[0].tracks) || !clips[0].tracks.some(track => realBoneTrack(track, bones))) {
      throw Error("Missing, ambiguous or non-skeletal GLB clip: " + motion.clipName);
    }
    result.set(role, clips[0]);
  }
  return result;
}

function disposeModel(scene) {
  const geometry = new Set(), materials = new Set(), textures = new Set();
  scene?.traverse?.(node => {
    if (node.geometry) geometry.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
    // Shared skeletons own GPU bone textures independently of regular materials.
    if (node.isSkinnedMesh && node.skeleton?.boneTexture) textures.add(node.skeleton.boneTexture);
  });
  for (const value of geometry) value.dispose?.();
  for (const value of materials) value.dispose?.();
  for (const value of textures) value.dispose?.();
}

/**
 * Load one self-contained local test GLB. characterMaster specifies scale and the model's
 * local foot origin (model units) and forward heading (+Z = 0 radians). The motion IDs
 * reference motionMasters; clips remain the exact embedded animation, never fabricated.
 */
export async function loadRegisteredWalkCharacter({
  THREE, GLTFLoader, scene, characterMaster, modelAsset, motionMasters, assetBaseUrl = "", externalActionRuntime = false, candidateMotionRequests = [], onMotionFinished = () => {}, sampleGroundY = null
}) {
  if (!THREE?.Group || !THREE?.AnimationMixer || !THREE?.LoadingManager || !GLTFLoader ||
      typeof scene?.add !== "function" || typeof scene?.remove !== "function") {
    throw Error("Missing Three.js character adapter");
  }
  const registered = validateRegistration(characterMaster, modelAsset, motionMasters);
  const url = modelUrl(assetBaseUrl, modelAsset.assetPath, modelAsset.transportEncoding);
  const manager = new THREE.LoadingManager();
  // Do not follow external URIs or implicit unregistered local dependencies in a GLB.
  manager.setURLModifier(resource => {
    if (resource === url || resource.startsWith("blob:") || resource.startsWith("data:")) return resource;
    throw Error("Unregistered character GLB dependency: " + resource);
  });
  const loader = new GLTFLoader(manager);
  const gltf = modelAsset.transportEncoding === "gzip" ? await (async () => {
    const response = await fetch(url);
    if (!response.ok || !response.body) throw Error("Registered gzip GLB fetch failed: " + response.status);
    // Static development package uses a bounded gzip transport, not a different artwork.
    const bytes = await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    if (bytes.byteLength > 64 * 1024 * 1024) throw Error("Registered GLB exceeds development transport limit");
    return new Promise((resolve, reject) => loader.parse(bytes, "", resolve, reject));
  })() : await new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
  let root, mixer;
  try {
    const clips = extractClips(gltf, registered);
    // Only registered and actually embedded skeletal clips are available to the external action master.
    const extraClips = new Map(); const candidateClipNames=new Set();
    if (externalActionRuntime) {
      const bones = collectSkinnedBones(gltf.scene);
      for (const m of motionMasters) {
        if (m.modelId !== modelAsset.id || m.qualityStatus !== "test-only" || m.rootMotionPolicy !== "in-place") continue;
        const matches = gltf.animations.filter(c => c.name === m.clipName);
        if (matches.length === 1 && finite(matches[0].duration) && matches[0].duration > 0 && matches[0].tracks?.some(t => realBoneTrack(t,bones))) {
          const pose=poseBones(matches[0],bones);
          // The dedicated fast-motion gate requires time-varying real skeletal tracks.
          if(m.id===characterMaster.fastMotionId&&!pose.length)throw Error('Registered fast motion has no varying skeletal track: '+m.clipName);
          extraClips.set(m.clipName,{master:m,clip:matches[0],source:'embedded-glb',pose});
        }
      }
      // DEV2 candidate bone-keyframes are an explicit source-defined test motion, not an embedded clip.
      const unsupported=candidateMotionRequests.filter(m=>m.clipName&&!extraClips.has(m.clipName)&&m.requestedMotionId&&m.requestedMotionId!==characterMaster.fastMotionId);
      if(unsupported.length){
        const derived=buildCandidateClips(THREE,gltf.scene);
        for(const req of unsupported){
          const clip=derived.clips[req.clipName];
          if(!derived.missing[req.clipName]&&clip?.tracks?.length&&clip.tracks.every(t=>realBoneTrack(t,bones))){
            extraClips.set(req.clipName,{master:{id:req.requestedMotionId},clip,source:'source-derived-candidate',pose:poseBones(clip,bones)});candidateClipNames.add(req.clipName);
          }
        }
      }
    }
    if(externalActionRuntime&&characterMaster.fastMotionId&&![...extraClips.values()].some(r=>r.master.id===characterMaster.fastMotionId&&r.source==='embedded-glb'&&r.pose.length))
      throw Error('Registered fast motion missing from embedded GLB: '+characterMaster.fastMotionId);
    const support=externalActionRuntime?characterMaster.groundedPoseSupport:null;
    const supportMeshes=[];
    if(support){
      if(!Array.isArray(support.motionIds)||!support.motionIds.length||new Set(support.motionIds).size!==support.motionIds.length||
        !support.motionIds.every(id=>motionMasters.some(m=>m.id===id))||!finite(support.maxCorrectionM)||support.maxCorrectionM<=0||
        typeof sampleGroundY!=='function'||!THREE.Vector3)throw Error('Invalid registered grounded pose support');
      gltf.scene.traverse(node=>{if(node.isSkinnedMesh&&node.geometry?.attributes?.position)supportMeshes.push(node)});
      if(!supportMeshes.length)throw Error('No registered skinned support meshes');
    }
    root = new THREE.Group();
    root.name = characterMaster.id;
    const modelPivot = new THREE.Group();
    const restingPivotY=-characterMaster.footOriginY * characterMaster.scale;
    modelPivot.position.y = restingPivotY;
    modelPivot.rotation.y = -characterMaster.forwardYawRadians;
    modelPivot.scale.setScalar(characterMaster.scale);
    modelPivot.add(gltf.scene);
    root.add(modelPivot);
    // Mixer can animate the exact source hierarchy, never the authoritative physics wrapper.
    mixer = new THREE.AnimationMixer(gltf.scene);
    const actions = new Map();
    for (const [role, clip] of clips) {
      const action = mixer.clipAction(clip);
      action.setLoop(role === "attack" ? THREE.LoopOnce : THREE.LoopRepeat, role === "attack" ? 1 : Infinity);
      action.clampWhenFinished = role === "attack";
      actions.set(role, action);
    }
    let disposed = false, activeRole = null, baseRole = "idle", attacking = false;
    let externalAction = null, externalClip = null,groundCorrectionM=0,groundReport=null;
    const stopClip = () => {externalAction?.stop();externalAction=null;externalClip=null};
    const playClip = (clipName,{loop=false,restart=false}={}) => {
      if (!externalActionRuntime || disposed) return false;
      const row=extraClips.get(clipName);
      if(!row) return false;
      if(externalClip===clipName&&!restart)return true;
      const previous=externalAction,next=mixer.clipAction(row.clip);
      if(previous&&previous!==next)previous.stop();
      next.reset().setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1);
      next.clampWhenFinished=!loop;next.setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      externalAction=next;externalClip=clipName;return true;
    };
    function select(role) {
      if (activeRole === role) return;
      const previous = actions.get(activeRole);
      const next = actions.get(role);
      next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      if (previous) {
        if (characterMaster.fadeSeconds > 0) next.crossFadeFrom(previous, characterMaster.fadeSeconds, false);
        else previous.stop();
      }
      activeRole = role;
    }
    const finished = event => {
      if (disposed) return;
      if(externalActionRuntime){if(event.action===externalAction)onMotionFinished(externalClip);return;}
      if (!attacking || event.action !== actions.get("attack")) return;
      attacking = false;
      select(baseRole);
    };
    mixer.addEventListener("finished", finished);
    if(!externalActionRuntime)select(baseRole);
    scene.add(root);
    return {
      root,
      update(state, dt) {
        if (disposed) throw Error("Character adapter disposed");
        if (!state || ![state.x, state.z, state.footY, state.yaw, dt].every(finite) || dt < 0 ||
            typeof state.moving !== "boolean" || typeof state.grounded !== "boolean") {
          throw Error("Invalid character physics state");
        }
        root.position.set(state.x, state.footY, state.z);
        root.rotation.y = state.yaw;
        if(!externalActionRuntime){
          baseRole = state.moving && state.grounded ? "walk" : "idle";
          if (!attacking) select(baseRole);
        }
        mixer.update(dt);
        // Update visual pivot only. Never modify authoritative capsule or saved revision.
        modelPivot.position.y=restingPivotY;groundCorrectionM=0;groundReport=null;
        if(support&&state.groundPoseSupportActive===true&&state.grounded&&support.motionIds.includes(extraClips.get(externalClip)?.master.id)){
          root.updateMatrixWorld(true);
          const report=measureSkinnedGroundClearance({meshes:supportMeshes,vector:new THREE.Vector3(),sampleGroundY});
          const supportY=sampleGroundY(state.x,state.z);
          const corrected=resolveRegisteredGroundPoseCorrection({report,maxCorrectionM:support.maxCorrectionM,capsuleFootY:state.footY,supportFootY:supportY});
          groundCorrectionM=corrected.correctionM;
          modelPivot.position.y=restingPivotY+groundCorrectionM;
          root.updateMatrixWorld(true);
          groundReport={...report,correctedMinClearance:report.minClearance+groundCorrectionM,source:extraClips.get(externalClip).source};
        }
      },
      attack() {
        if (disposed || attacking || !actions.has("attack")) return false;
        attacking = true;
        select("attack");
        return true;
      },
      hasClip(name) {return extraClips.has(name);},
      candidateClipNames:[...candidateClipNames],
      getFaceOffsetM(sensor){
        const attachment=gltf.scene.getObjectByName(sensor.attachmentName);
        if(!attachment?.parent?.isBone)throw Error('Registered face sensor bone missing');
        const head=attachment.parent.getWorldPosition(new THREE.Vector3());
        const feet=root.getWorldPosition(new THREE.Vector3());
        return Math.max(sensor.minMeters,Math.min(sensor.maxMeters,head.y-feet.y+sensor.offsetMeters));
      },
      playClip,
      stopClip,
      getActiveMotionSource(){return externalActionRuntime?extraClips.get(externalClip)?.source??null:'embedded-glb';},
      getActiveMotionPoseSignature(){const row=extraClips.get(externalClip);return row?.pose.length?signatureForBones(row.pose):null;},
      getBonePoseSignature(){const row=extraClips.get(externalClip);return row&&row.master.id===characterMaster.fastMotionId?signatureForBones(row.pose):null;},
      getGroundCorrectionM(){return groundCorrectionM;},
      getGroundPoseReport(){return groundReport?{...groundReport}:null;},
      getActiveMotionId() { return externalActionRuntime ? extraClips.get(externalClip)?.master.id??null : registered.get(activeRole)?.id ?? null; },
      dispose() {
        if (disposed) return;
        disposed = true;
        mixer.removeEventListener("finished", finished);
        mixer.stopAllAction();
        mixer.uncacheRoot(gltf.scene);
        scene.remove(root);
        disposeModel(gltf.scene);
      }
    };
  } catch (error) {
    if (root) scene.remove(root);
    mixer?.stopAllAction?.();
    mixer?.uncacheRoot?.(gltf.scene);
    disposeModel(gltf?.scene);
    throw error;
  }
}

