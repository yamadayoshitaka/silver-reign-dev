import {sampleTerrainHeight} from '../terrain-layer1.mjs';
import {SURFACE_FACE_CLEARANCE_M} from './swim-face-clearance.mjs';
// T04/T05 transition guard: water below a cliff must not teleport a falling
// avatar to the sea surface. The same layer-1 seabed height drives depth.
export function shouldEnterSwimming({waterY,terrainY,avatarY,neckHeightM,hasAvatar=true,wasSwimming=false}){
 if(![waterY,terrainY,neckHeightM].every(Number.isFinite)||neckHeightM<=0)throw Error('invalid swim transition');
 if(avatarY!==null&&avatarY!==undefined&&!Number.isFinite(avatarY))throw Error('invalid avatar elevation');
 if(waterY<=terrainY)return false; // Dry terrain above sea level is normal, not malformed water.
 // The dive controller keeps the feet at least 0.15m above seabed while
 // floating targets the neck 0.12m below the waterline: require 0.27m clearance.
 // The saved seabed fluctuates near the shore. Use a narrower exit band
 // while already swimming, preventing one-sample swim/land oscillation.
 const clearance=neckHeightM+0.15+(wasSwimming?0:SURFACE_FACE_CLEARANCE_M);
 if(!hasAvatar||waterY-terrainY<clearance)return false;
 if(avatarY===null||avatarY===undefined)return true; // initial spawn in deep water
 // Hysteresis: the swimming target is slightly ABOVE the entry threshold.
 // Preserve swimming until the seabed becomes too shallow, without toggling.
 if(wasSwimming&&avatarY<=waterY+0.05)return true;
 // Avatar root is at the feet; immersion begins once the neck reaches water.
 return avatarY+neckHeightM<=waterY+0.05;
}

/** Derive depth from the exact saved-2D L1 terrain collider; never infer it from visual water. */
export function resolveRegisteredWaterDepth({collider,x,z,waterY}){
 if(!collider||![x,z].every(Number.isFinite))throw Error('Registered L1 collider and finite position required');
 const terrainY=sampleTerrainHeight(collider,x,z);
 if(terrainY===null)return null;
 if(waterY===null||waterY===undefined)return {terrainY,waterY:null,depth:0,wet:false};
 if(!Number.isFinite(waterY))throw Error('Invalid registered water surface');
 const depth=Math.max(0,waterY-terrainY);
 return {terrainY,waterY,depth,wet:depth>0};
}
