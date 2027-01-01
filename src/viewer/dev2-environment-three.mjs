// Rendering adapter based on DEV2 dynamic-sky and precipitation code; all weather
// definitions are resolved from the registered environment master and policy.
import {createDev2Environment,terrainWeatherFrame} from '../core/dev2-environment-runtime.mjs';
export function mountDev2Environment({THREE,scene,camera,container,master,profile,terrainMaterials=new Map(),ambient,sun,overrides={} }){
 if(!ambient?.isHemisphereLight||!sun?.isDirectionalLight)throw Error('Missing registered environment light adapters');
 const runtime=createDev2Environment(master,profile,overrides),s=profile.sky,wp=profile.precipitation,sp=profile.surfaceWeather;
 const starsGroup=new THREE.Group(),cloudsGroup=new THREE.Group();
 scene.add(starsGroup,cloudsGroup);
 const starPositions=new Float32Array(s.starCount*3);
 for(let i=0;i<s.starCount;i++){const theta=(i*.61803398875%1)*Math.PI*2,alt=.13+((i*.754877666%1)*1.3);starPositions.set([Math.cos(theta)*Math.cos(alt)*s.starRadius,Math.sin(alt)*s.starRadius,Math.sin(theta)*Math.cos(alt)*s.starRadius],i*3)}
 const starGeo=new THREE.BufferGeometry();starGeo.setAttribute('position',new THREE.BufferAttribute(starPositions,3));
 const starMat=new THREE.PointsMaterial({color:s.starColor,size:s.starSize,sizeAttenuation:false,depthWrite:false,depthTest:false,fog:false});
 starsGroup.add(new THREE.Points(starGeo,starMat));
 const cloudGeo=new THREE.SphereGeometry(1,7,5),cloudMat=new THREE.MeshBasicMaterial({color:0xe8edf0,transparent:true,opacity:.23,depthWrite:false,fog:false});
 const cloudInstances=new THREE.InstancedMesh(cloudGeo,cloudMat,s.cloudCount),cloudTransform=new THREE.Object3D();
 for(let i=0;i<s.cloudCount;i++){const theta=i*2.399963;cloudTransform.position.set(Math.cos(theta)*s.cloudRadius,350+i%5*35,Math.sin(theta)*s.cloudRadius);cloudTransform.scale.set(110+i%4*36,12+i%3*6,42+i%5*11);cloudTransform.updateMatrix();cloudInstances.setMatrixAt(i,cloudTransform.matrix);const shade=.76+(i*7%11)/45;cloudInstances.setColorAt(i,new THREE.Color(shade,shade*.98,shade*.94))}
 cloudInstances.instanceMatrix.needsUpdate=true;if(cloudInstances.instanceColor)cloudInstances.instanceColor.needsUpdate=true;cloudInstances.frustumCulled=false;cloudsGroup.add(cloudInstances);
 const moonGeo=new THREE.SphereGeometry(s.moonRadius,20,12),moonMat=new THREE.MeshBasicMaterial({color:s.moonColor,fog:false}),moon=new THREE.Mesh(moonGeo,moonMat);scene.add(moon);
 const sunDiscGeo=new THREE.SphereGeometry(s.sunDisc.radius,16,10),sunDiscMat=new THREE.MeshBasicMaterial({color:s.sunDisc.color,fog:false}),sunDisc=new THREE.Mesh(sunDiscGeo,sunDiscMat);scene.add(sunDisc);
 const skyNight=new THREE.Color(s.nightColor),skyDay=new THREE.Color(s.dayColor),skyDusk=new THREE.Color(s.duskColor),target=new THREE.Color(),stormColor=new THREE.Color(s.stormColor);
 if(!scene.background?.isColor)scene.background=new THREE.Color();
 if(!scene.fog?.isFog)scene.fog=new THREE.Fog(scene.background,s.fogNear,s.fogFar);
 const baseMaterials=new Map([...terrainMaterials].map(([id,mat])=>[id,{mat,color:mat.color.clone(),roughness:mat.roughness}]));
 let lastDaylight=-10,lastSurfaceKey='',particles=[],particleKind='',disposed=false;
 const canvas=document.createElement('canvas');canvas.dataset.environmentPrecipitation='true';canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';canvas.hidden=true;container.append(canvas);
 const ctx=canvas.getContext('2d');
 function drawWeather(dt,f){
  const kind=f.weather==='snow'?'snow':['rain','storm'].includes(f.weather)?'rain':'';
  if(kind!==particleKind){particleKind=kind;particles=Array.from({length:kind==='snow'?wp.snowCount:kind==='rain'?wp.rainCount:0},(_,i)=>({x:(i*73%997)/997,y:(i*149%991)/991,s:(i%7+2)/9}));canvas.hidden=!particles.length}
  if(!ctx||!particles.length)return;
  const w=Math.max(1,container.clientWidth),h=Math.max(1,container.clientHeight);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}else ctx.clearRect(0,0,w,h);
  const snow=kind==='snow',night=f.daylight<.15;ctx.strokeStyle=snow?'#eaf4ffbb':'#b8d4e9aa';ctx.fillStyle=night?'#d8e6ffb0':'#f4faffcc';ctx.lineWidth=1.2;
  for(const p of particles){p.y=(p.y+dt*(snow?wp.snowFallSpeed:wp.rainFallSpeed)*(1+p.s))%1;p.x=(p.x+dt*(snow?wp.snowDriftSpeed:wp.rainDriftSpeed))%1;if(snow){ctx.beginPath();ctx.arc(p.x*w,p.y*h,(1.1+p.s*1.3)*(night?.8:1),0,Math.PI*2);ctx.fill()}else{ctx.beginPath();ctx.moveTo(p.x*w,p.y*h);ctx.lineTo(p.x*w-4,p.y*h+10+p.s*10);ctx.stroke()}}
 }
 const tint=new THREE.Color(),snowNight=new THREE.Color(sp.snowNightTint),snowDay=new THREE.Color(sp.snowDayTint),seasonTint=new THREE.Color();
 function applyFrame(f,dt){
  target.copy(skyNight).lerp(skyDusk,f.twilight).lerp(skyDay,f.daylight);if(f.stormy)target.lerp(stormColor,s.stormBlend);
  scene.background.copy(target);scene.fog.color.copy(target);scene.fog.near=f.fogNear;scene.fog.far=f.fogFar;
  starsGroup.position.copy(camera.position);cloudsGroup.position.copy(camera.position);moon.position.copy(camera.position);
  sun.position.set(...f.sunDirection.map(n=>n*s.sunDirectionDistance));sun.intensity=f.sunIntensity;ambient.intensity=f.ambientIntensity;
  // Keep the light direction fixed in world orientation as the actor travels.
  if(sun.target){sun.target.position.set(camera.position.x,0,camera.position.z);sun.position.x+=camera.position.x;sun.position.z+=camera.position.z;sun.target.updateMatrixWorld(true)}
  moon.position.x-=f.sunDirection[0]*s.moonDistance;moon.position.y-=f.sunDirection[1]*s.moonDistance;moon.position.z-=f.sunDirection[2]*s.moonDistance;moon.visible=f.moonVisible;
  sunDisc.position.copy(camera.position);sunDisc.position.x+=f.sunDirection[0]*s.sunDisc.distance;sunDisc.position.y+=f.sunDirection[1]*s.sunDisc.distance;sunDisc.position.z+=f.sunDirection[2]*s.sunDisc.distance;sunDisc.visible=f.solarHeight>s.sunDisc.visibleAboveSolarHeight&&f.daylight>.15&&!f.stormy;
  starsGroup.visible=f.starVisible;cloudsGroup.rotation.y=f.elapsed*s.cloudRotationPerSecond;
  cloudMat.color.setRGB(.13+f.daylight*.77,.18+f.daylight*.76,.27+f.daylight*.67);cloudMat.opacity=f.stormy?.29:.13+f.daylight*.12;
  const key=f.season+':'+f.weather;
  if(key!==lastSurfaceKey||Math.abs(f.daylight-lastDaylight)>=sp.daylightUpdateThreshold){
   lastSurfaceKey=key;lastDaylight=f.daylight;tint.copy(snowNight).lerp(snowDay,f.daylight);seasonTint.set(f.seasonDef.terrainTint);
   for(const [id,b] of baseMaterials){const w=terrainWeatherFrame(id,f,sp);if(w.water)continue;
    b.mat.color.copy(b.color).multiply(seasonTint);
    if(w.wetness)b.mat.color.multiplyScalar(1-sp.wetColorFactor*w.wetness);
    if(w.coverage)b.mat.color.lerp(tint,w.coverage);
    b.mat.roughness=Math.max(sp.minRoughness,(w.snow?sp.snowRoughness:b.roughness)-sp.wetRoughnessReduction*w.wetness);
   }
  }
  drawWeather(dt,f);
  Object.assign(container.dataset,{environmentId:f.environmentId,environmentProfile:f.profileId,weather:f.weather,season:f.season,calendarDay:String(f.day),calendarHour:String(f.displayHour),calendarMinute:String(f.displayMinute),daylight:String(f.daylight),starsVisible:String(f.starVisible),moonVisible:String(f.moonVisible)});
  return f;
 }
 const update=dt=>applyFrame(runtime.advance(dt),dt);
 const set=patch=>applyFrame(runtime.set(patch),0);
 function dispose(){
  if(disposed)return;disposed=true;canvas.remove();scene.remove(starsGroup,cloudsGroup,moon,sunDisc);
  for(const x of [starGeo,starMat,cloudGeo,cloudMat,moonGeo,moonMat,sunDiscGeo,sunDiscMat])x.dispose();
 }
 applyFrame(runtime.getState(),0);
 return {update,set,getState:runtime.getState,dispose};
}
