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
  THREE, GLTFLoader, scene, characterMaster, modelAsset, motionMasters, assetBaseUrl = "", externalActionRuntime = false, candidateMotionRequests = [], onMotionFinished = () => {}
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
        if (matches.length === 1 && matches[0].duration > 0 && matches[0].tracks?.some(t => realBoneTrack(t,bones))) extraClips.set(m.clipName,{master:m,clip:matches[0]});
      }
      // DEV2 candidate bone-keyframes are an explicit source-defined test motion, not an embedded clip.
      const unsupported=candidateMotionRequests.filter(m=>m.clipName&&!extraClips.has(m.clipName)&&m.requestedMotionId);
      if(unsupported.length){
        const derived=buildCandidateClips(THREE,gltf.scene);
        for(const req of unsupported){
          const clip=derived.clips[req.clipName];
          if(!derived.missing[req.clipName]&&clip?.tracks?.length&&clip.tracks.every(t=>realBoneTrack(t,bones))){
            extraClips.set(req.clipName,{master:{id:req.requestedMotionId},clip});candidateClipNames.add(req.clipName);
          }
        }
      }
    }
    root = new THREE.Group();
    root.name = characterMaster.id;
    const modelPivot = new THREE.Group();
    modelPivot.position.y = -characterMaster.footOriginY * characterMaster.scale;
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
    let externalAction = null, externalClip = null;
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

