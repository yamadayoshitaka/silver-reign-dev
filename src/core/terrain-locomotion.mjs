// Shared L1 locomotion. Feet are the bottom of the actor collision volume.
// A conservative finite footprint is sampled against the same collision triangles as rendering.
import {sampleTerrainHeight} from "./terrain-layer1.mjs";
const finite = Number.isFinite;
export function validateLocomotionPolicy(p) {
  if (typeof p?.id!=='string'||!p.id.trim() || !["speed","gravity","radius","height","skinWidth","maxSlopeDegrees","maxStepHeight","snapDistance","maxSubstep","maxFrameSeconds"].every(k=>finite(p[k])&&p[k]>0) ||
      p.height<2*p.radius || p.maxSlopeDegrees>=90 || p.maxSubstep>p.radius/2 || p.maxFrameSeconds>0.25 || p.skinWidth>=p.radius || p.maxStepHeight>p.height || p.snapDistance>p.height) throw Error("Invalid locomotion master");
  return p;
}
export function terrainSupport(collider,x,z,p) {
  if(!finite(x)||!finite(z)||!p||!finite(p.radius)||p.radius<=0||!finite(p.skinWidth)||p.skinWidth<0)return null;
  if(!collider||!finite(collider.originX)||!finite(collider.originZ)||!finite(collider.cellSizeMeters)||collider.cellSizeMeters<=0||!Number.isSafeInteger(collider.width)||!Number.isSafeInteger(collider.depth)||collider.width<2||collider.depth<2||!collider.heights||collider.heights.length!==collider.width*collider.depth)return null;
  const center=sampleTerrainHeight(collider,x,z);
  if(center!==null&&!finite(center))return null;
  if(center===null)return null;
  let h=center;
  // Conservative contact: maximum of vertices within footprint bounding square
  // and intersections of its edges with the terrain triangle edges.
  const r=p.radius, {originX,originZ,cellSizeMeters:s,width,depth}=collider;
  const l=x-r,b=x+r,n=z-r,f=z+r;
  if(l<originX||n<originZ||b>originX+(width-1)*s||f>originZ+(depth-1)*s)return null;
  const sample=(u,v)=>{const t=sampleTerrainHeight(collider,u,v);if(t!==null)h=Math.max(h,t)};
  const ix0=Math.max(0,Math.floor((l-originX)/s)),ix1=Math.min(width-2,Math.floor((b-originX)/s));
  const iz0=Math.max(0,Math.floor((n-originZ)/s)),iz1=Math.min(depth-2,Math.floor((f-originZ)/s));
  for(let iz=iz0;iz<=iz1;iz++)for(let ix=ix0;ix<=ix1;ix++){
    const x0=originX+ix*s,z0=originZ+iz*s;
    const a=Math.max(l,x0),c=Math.min(b,x0+s),d=Math.max(n,z0),e=Math.min(f,z0+s);
    for(const u of [a,c])for(const v of [d,e])sample(u,v);
    const diagonal=x0+z0+s;
    for(const u of [a,c])if(diagonal-u>=d&&diagonal-u<=e)sample(u,diagonal-u);
    for(const v of [d,e])if(diagonal-v>=a&&diagonal-v<=c)sample(diagonal-v,v);
  }
  // Exact normal of triangle under the center, not visual PBR normal maps.
  const fx=(x-originX)/s,fz=(z-originZ)/s,ix=Math.min(Math.floor(fx),width-2),iz=Math.min(Math.floor(fz),depth-2);
  const A=collider.heights[iz*width+ix],B=collider.heights[iz*width+ix+1],C=collider.heights[(iz+1)*width+ix],D=collider.heights[(iz+1)*width+ix+1];
  if(![A,B,C,D].every(finite))return null;
  const upper=fx-ix+fz-iz>1,dx=(upper?D-C:B-A)/s,dz=(upper?D-B:C-A)/s;
  if(!finite(h)||!finite(dx)||!finite(dz)||!finite(h+p.skinWidth))return null;
  return {footY:h+p.skinWidth,normal:{x:-dx/Math.hypot(dx,1,dz),y:1/Math.hypot(dx,1,dz),z:-dz/Math.hypot(dx,1,dz)},slope:Math.atan(Math.hypot(dx,dz))*180/Math.PI};
}
export function spawnTerrainActor(collider,spawn,policy){
  const p=validateLocomotionPolicy(policy);
  if(!spawn||!finite(spawn.x)||!finite(spawn.z))throw Error('Invalid actor spawn coordinates');
  const contact=terrainSupport(collider,spawn.x,spawn.z,p);
  if(!contact||contact.slope>p.maxSlopeDegrees)throw Error("Spawn is outside walkable L1");
  return {x:spawn.x,z:spawn.z,footY:contact.footY,velocityY:0,grounded:true,moving:false,yaw:0};
}
export function stepTerrainActor(collider,state,input,seconds,policy) {
  const p=validateLocomotionPolicy(policy);
  if(!state||!input||typeof state.grounded!=='boolean'||![state.x,state.z,state.footY,state.velocityY,state.yaw,input.x,input.y,seconds].every(finite)||seconds<0||seconds>p.maxFrameSeconds)throw Error("Invalid physics frame");
  const magnitude=Math.hypot(input.x,input.y);
  const length=Math.max(1,magnitude), vx=input.x/length*p.speed, vz=input.y/length*p.speed;
  if(![magnitude,vx,vz].every(finite))throw Error("Invalid physics input magnitude");
  const steps=Math.max(1,Math.ceil(Math.max(Math.hypot(vx,vz)*seconds,Math.abs(state.velocityY)*seconds+p.gravity*seconds*seconds)/p.maxSubstep));
  if(!Number.isSafeInteger(steps)||steps>10000)throw Error('Physics substep budget exceeded');
  const dt=seconds/steps, next={...state};next.moving=false;
  for(let i=0;i<steps;i++){
    const from=terrainSupport(collider,next.x,next.z,p);
    if(!from)throw Error("Actor is outside L1 collider");
    if(next.footY<from.footY){next.footY=from.footY;next.velocityY=0;next.grounded=true;}
    if(next.grounded&&next.footY>from.footY+p.snapDistance)next.grounded=false;
    const move=(dx,dz)=>{
      const target=terrainSupport(collider,next.x+dx,next.z+dz,p);
      if(!target)return false;
      const rise=target.footY-next.footY;
      if(next.grounded&&((target.slope>p.maxSlopeDegrees&&rise>0)||rise>p.maxStepHeight))return false;
      if(!next.grounded&&rise>0)return false;
      next.x+=dx;next.z+=dz;
      if(next.grounded&&target.slope<=p.maxSlopeDegrees&&rise>=-p.snapDistance){next.footY=target.footY;next.velocityY=0;}
      else next.grounded=false;
      return true;
    };
    if(vx||vz){
      if(move(vx*dt,vz*dt)||(vx&&move(vx*dt,0))||(vz&&move(0,vz*dt))){next.moving=true;next.yaw=Math.atan2(vx,vz);}
    }
    const ground=terrainSupport(collider,next.x,next.z,p);
    if(!ground)throw Error('Actor is outside L1 collider');
    if(!next.grounded){
      next.velocityY-=p.gravity*dt;next.footY+=next.velocityY*dt;
      if(next.velocityY<=0&&next.footY<=ground.footY){next.footY=ground.footY;next.velocityY=0;next.grounded=true;}
    }
  }
  if(![next.x,next.z,next.footY,next.velocityY,next.yaw].every(finite))throw Error('Non-finite actor physics state');
  return next;
}
