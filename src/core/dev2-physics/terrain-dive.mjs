import {SURFACE_FACE_CLEARANCE_M} from './swim-face-clearance.mjs';
// T05 continuous vertical velocity, gravity/buoyancy, same layer-1 seabed.
export function stepDive({y,velocity=0,terrainY,waterY,neckHeightM,dt,diving,swimming,alive=true,exhausted=false}){
 if(![terrainY,waterY,neckHeightM,dt,velocity].every(Number.isFinite)||dt<0||dt>1||neckHeightM<=0||waterY<terrainY)throw Error('invalid dive state');
 // Give the real animated face a clearance reserve: measured offsets vary across swim/dive clips.
 const floorY=terrainY+.15,surfaceY=Math.max(floorY,waterY-neckHeightM+SURFACE_FACE_CLEARANCE_M+0.25);
 if(y!==null&&y!==undefined&&!Number.isFinite(y))throw Error('invalid dive elevation');
 // A stale save or a collider revision may put the actor beneath the registered seabed.
 // Clamp before the zero-delta and non-swimming early exits as well as integration.
 let pos=Math.max(floorY,y===null||y===undefined?surfaceY:y),v=velocity;
 // The sea surface bounds swimmers only; dry actors can stand on higher land.
 if(swimming)pos=Math.min(waterY,pos);
 // A previously falling actor may retain downward momentum after the seabed
 // clamps its position. Clear that stale momentum before integrating buoyancy.
 if(pos===floorY&&v<0)v=0;
 // A non-diving swimmer must shed stale downward dive velocity immediately on surfacing.
 if(swimming&&!diving&&v<0)v=0;
 if(!swimming||!alive)return {y:pos,velocity:0,submerged:pos+neckHeightM<waterY};
 // Integrate at bounded substeps. Positive buoyancy cancels gravity at the
 // equilibrium face height; damping resists motion through water.
 // A paused frame must not mutate velocity through the integration loop.
 if(dt===0)return {y:pos,velocity:v,submerged:pos+neckHeightM<waterY};
 const steps=Math.max(1,Math.ceil(dt*60)),h=dt/steps,g=9.81;
 for(let i=0;i<steps;i++){
  let buoyancy;
  if(diving){const desired=exhausted?-.6:-1.5;buoyancy=g+7*(desired-v);}
  else buoyancy=g+15*(surfaceY-pos)-8*v;
  v=Math.max(-5,Math.min(3,v+(buoyancy-g)*h));pos+=v*h;
  if(pos<floorY){pos=floorY;v=Math.max(0,v);}
  // A swimming actor must not be propelled above the registered water surface.
  if(pos>waterY){pos=waterY;v=Math.min(0,v);}
 }
 return {y:pos,velocity:v,submerged:pos+neckHeightM<waterY};
}
