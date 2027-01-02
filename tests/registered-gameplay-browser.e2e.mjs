// End-to-end only when merged real GLB is present. No fixture/dummy bypass.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {existsSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {verifyRegisteredGameplayHud} from './registered-gameplay-hud-browser.mjs';
assert.ok(existsSync(new URL('../assets/migration/dev2-character-audio/P245_SWORDSWOMAN_MERGED.glb',import.meta.url)),'Persistent merged GLB missing');
const root=process.env.REGISTERED_BROWSER_ORIGIN??'http://127.0.0.1:8769';
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{

 const p=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/shader error|VALIDATE_STATUS|THREE.WebGLProgram/i.test(m.text()))errors.push(m.text())});
 await p.goto(root+'/mock30/?registeredLodAudit=1#/ex-01-map2d-edit');
 await p.waitForSelector('.erindor-grid .tile');
 await p.locator('.erindor-grid .tile').nth(379).click();
 await p.getByRole('button',{name:'3Dプレビュー',exact:true}).click();
 const box=p.locator('[data-gameplay-ready="true"]');
 await box.waitFor({timeout:180000});
 const get=()=>box.evaluate(e=>({...e.dataset}));
 let state=await get();
 assert.equal(state.registeredRockAsset,'ASSET-ERD-FIELD-ROCK-EXACT-GLB-DEV');
 const seam=JSON.parse(state.terrainSeamStats);
 assert.equal(seam.policyId,'TERRAIN-SAVED-GRID-SEAM-PBR-V1');assert.equal(seam.triangles,800*8*8*2);
 assert.equal(seam.sharedVertices,321*161);assert.ok(seam.mixedTriangles>0&&seam.batches>1);
 console.log('REGISTERED_TERRAIN_SEAM_REAL_PASS',JSON.stringify(seam));
 assert.equal(state.characterId,'CHAR-P245-DOCKED-DEV');assert.equal(state.bases,'800');assert.equal(state.roads,'105');assert.equal(state.layer3,'3019');assert.ok(+state.colliderCount>0);
 // The real GLB gameplay adapter must expose water/face/air state even on dry spawn.
 assert.equal(state.swimming,'false');assert.equal(state.submerged,'false');
 assert.equal(state.diving,'false');assert.equal(state.drowned,'false');
 assert.equal(state.deathCause,'');
 assert.ok(Number.isFinite(+state.airSeconds)&&+state.airSeconds>0);
 assert.equal(+state.underwaterSeconds,0);
 assert.ok(Number.isFinite(+state.measuredFaceOffsetM)&&+state.measuredFaceOffsetM>0);
 // Real registered hold-button dispatch must not manufacture water on a dry L1 tile.
 const diveButton=p.locator('button[data-ui-master-id="UI-GAME-DIVE"]');
 await diveButton.waitFor();
 const dryFoot=+state.footY;
 const diveBounds=await diveButton.boundingBox();assert.ok(diveBounds);
 await p.mouse.move(diveBounds.x+diveBounds.width/2,diveBounds.y+diveBounds.height/2);
 await p.mouse.down();
 try{
  await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.diving==='true',null,{timeout:15000});
  const dryDive=await get();
  assert.equal(dryDive.swimming,'false');
  assert.equal(dryDive.submerged,'false');
  assert.equal(dryDive.drowned,'false');
  assert.ok(Math.abs(+dryDive.footY-dryFoot)<1,'dry dive hold must not teleport actor to water surface');
 }finally{await p.mouse.up()}
 await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.diving==='false',null,{timeout:15000});

 await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.motionId==='MOT-P245-DEV-IDLE',{},{timeout:30000});
 await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.rendererMetricsIdle,{},{timeout:30000});
 const idleMetrics=JSON.parse((await get()).rendererMetricsIdle);
 assert.ok(idleMetrics.frameTimeMs>0&&idleMetrics.frameSampleCount>0,'initial WebGL sample must represent elapsed rendering frames');
 assert.ok(idleMetrics.triangles>0&&idleMetrics.drawCalls>0);
 // Compare only real WebGL snapshots at the same stationary actor/camera and detail epoch.
 const stationary=await box.evaluate(async container=>{
  const {compareRegisteredRenderMetrics}=await import('/src/viewer/registered-dev2-three.mjs');
  let lastError='';
  for(let attempt=0;attempt<8;attempt++){
   const first=JSON.parse(container.dataset.rendererMetricsIdle);
   await new Promise(resolve=>setTimeout(resolve,650));
   const second=JSON.parse(container.dataset.rendererMetricsIdle);
   try{
    const comparison=compareRegisteredRenderMetrics(first,second);
    return {revisionId:comparison.revisionId,phase:comparison.phase,detailRegionSerial:comparison.detailRegionSerial,
     cameraKey:comparison.cameraKey,qualitySignature:comparison.qualitySignature,
     before:{drawCalls:first.drawCalls,triangles:first.triangles,frameTimeMs:first.frameTimeMs,frameSampleCount:first.frameSampleCount},
     after:{drawCalls:second.drawCalls,triangles:second.triangles,frameTimeMs:second.frameTimeMs,frameSampleCount:second.frameSampleCount},
     delta:comparison.delta,resourceDelta:comparison.resourceDelta,measured:comparison.measured,qualityVerifiedExternally:comparison.qualityVerifiedExternally,attempts:attempt+1};
   }catch(error){lastError=error.message}
  }
  throw Error('No comparable real WebGL same-scene pair after eight attempts: '+lastError);
 });
 assert.equal(stationary.measured,true);
 assert.equal(stationary.qualityVerifiedExternally,false);
 assert.ok(stationary.before.drawCalls>0&&stationary.after.drawCalls>0);
 assert.ok(stationary.before.frameTimeMs>0&&stationary.after.frameTimeMs>0,'real WebGL animation frame sampling windows must contain positive elapsed time');
 assert.ok(stationary.before.frameSampleCount>0&&stationary.after.frameSampleCount>0,'real WebGL timing must be backed by sampled frames');
 assert.equal(stationary.before.drawCalls,stationary.after.drawCalls,'same-scene idle WebGL draw calls must remain stable');
 assert.equal(stationary.before.triangles,stationary.after.triangles,'same-scene idle WebGL triangles must remain stable');
 assert.ok(stationary.resourceDelta&&Object.values(stationary.resourceDelta).every(Number.isFinite),'real scene must report finite measured resource deltas');
 assert.ok(stationary.cameraKey&&stationary.qualitySignature,'actual WebGL comparison must retain camera and quality identity');
 console.log('REGISTERED_WEBGL_SAME_SCENE_REAL_MEASURED',JSON.stringify(stationary));

 const railLod=JSON.parse((await get()).railLodCounts);
 assert.equal(railLod.near+railLod.mid+railLod.far,+(await get()).railInstances);
 assert.ok(railLod.near+railLod.mid+railLod.far>0);
 console.log('REGISTERED_RAIL_LOD_REAL_PASS',JSON.stringify(railLod));
 const lodAudit=JSON.parse((await get()).railLodAudit);
 assert.equal(lodAudit.source,'actual-three-renderer-info');
 assert.equal(lodAudit.revisionId,(await get()).revisionId);
 assert.equal(lodAudit.before.counts.mid+lodAudit.before.counts.far,0);
 assert.equal(lodAudit.before.counts.near,Object.values(lodAudit.after.counts).reduce((a,b)=>a+b,0));
 assert.equal(lodAudit.before.colliders,lodAudit.after.colliders);
 assert.ok(lodAudit.before.drawCalls>0&&lodAudit.after.drawCalls>0);
 assert.ok(lodAudit.before.triangles>0&&lodAudit.after.triangles>0);
 assert.equal(lodAudit.visualQualityVerified,false);
 console.log('REGISTERED_RAIL_LOD_REAL_AB',JSON.stringify(lodAudit));
 const visual=await box.evaluate(async container=>{
  const frames=container.__registeredRailLodFrames;
  if(!Array.isArray(frames)||frames.length!==2)throw Error('Missing actual same-frame rail LOD capture');
  const pixels=await Promise.all(frames.map(async url=>{
   const image=new Image();image.src=url;await image.decode();
   const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
   return {width:canvas.width,height:canvas.height,data:ctx.getImageData(0,0,canvas.width,canvas.height).data};
  }));
  const [a,b]=pixels;if(a.width!==b.width||a.height!==b.height)throw Error('LOD image dimensions differ');
  let abs=0,large=0,visible=0;const n=a.width*a.height;
  for(let i=0;i<a.data.length;i+=4){
   const d=[0,1,2].map(k=>Math.abs(a.data[i+k]-b.data[i+k]));
   abs+=d[0]+d[1]+d[2];if(Math.max(...d)>24)large++;
   if(a.data[i]+a.data[i+1]+a.data[i+2]>0)visible++;
  }
  if(!visible)throw Error('Blank actual WebGL frame');
  return {frames,width:a.width,height:a.height,meanAbsoluteRgbDifference:abs/(n*3),changedPixelFraction:large/n,nonBlackFraction:visible/n};
 });
 const visuals=visual.frames.map((url,i)=>{
  assert.match(url,/^data:image\/png;base64,/);
  const png=Buffer.from(url.split(',')[1],'base64');
  writeFileSync('registered-rail-lod-'+(i===0?'all-near':'distance')+'.png',png);
  return createHash('sha256').update(png).digest('hex');
 });
 delete visual.frames;
 console.log('REGISTERED_RAIL_LOD_VISUAL_EVIDENCE',JSON.stringify({...visual,sha256:visuals,reviewRequired:true}));


 // Actual gameplay scene, same camera and terrain: exercise registered environment presets.
 const environmentFrames=[];
 for(const preset of [{name:'day',hour:12,weather:'clear'},{name:'night',hour:2,weather:'clear'},{name:'storm',hour:12,weather:'storm'}]){
  const frame=await box.evaluate(async (container,preset)=>{
   const {getRegisteredEnvironment}=await import('/src/viewer/registered-dev2-three.mjs');
   const env=getRegisteredEnvironment(container);if(!env)throw Error('Registered mounted environment unavailable');
   const f=env.set({hour:preset.hour,weather:preset.weather,background:'dynamic_sky'});
   // Wait until the actual animation/render loop has presented a frame.
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const precipitation=container.querySelector('[data-environment-precipitation]');
   return {weather:f.weather,daylight:f.daylight,stars:f.starVisible,moon:f.moonVisible,fogFar:f.fogFar,sun:f.sunIntensity,ambient:f.ambientIntensity,precipitation:!precipitation.hidden,drawCalls:+container.dataset.drawCalls,triangles:+container.dataset.triangles};
  },preset);
  assert.equal(frame.weather,preset.weather);assert.ok(frame.drawCalls>0&&frame.triangles>0);
  // QA captures the real WebGL backbuffer synchronously; DOM precipitation is
   // asserted separately. Avoid locator stability timeouts on software WebGL.
   const encoded=await box.evaluate(container=>container.querySelector('canvas').toDataURL('image/png'));
   const png=Buffer.from(encoded.split(',')[1],'base64');assert.ok(png.length>1000);writeFileSync('registered-environment-'+preset.name+'.png',png);
  environmentFrames.push({...frame,name:preset.name,sha256:createHash('sha256').update(png).digest('hex')});
 }
 const [day,night,storm]=environmentFrames;
 assert.ok(day.daylight>night.daylight&&day.sun>night.sun&&night.stars&&night.moon&&!day.stars);
 assert.ok(storm.fogFar<day.fogFar&&storm.sun<day.sun&&storm.precipitation&&!day.precipitation&&!night.precipitation);
 assert.equal(new Set(environmentFrames.map(x=>x.sha256)).size,3);
 console.log('REGISTERED_ENVIRONMENT_REAL_PASS',JSON.stringify(environmentFrames));
 await box.evaluate(async container=>{const {getRegisteredEnvironment}=await import('/src/viewer/registered-dev2-three.mjs');getRegisteredEnvironment(container).set({hour:12,weather:'clear',background:'dynamic_sky'})});

 const lever=await p.locator('[data-ui-master-id="UI-GAME-LEVER"]').boundingBox();assert.ok(lever);
 const attack=p.locator('[data-ui-master-id="UI-GAME-ATTACK"]');
 const start=await get();
 await p.mouse.move(lever.x+lever.width/2,lever.y+lever.height/2);await p.mouse.down();await p.mouse.move(lever.x+lever.width/2,lever.y+lever.height*.03);
 try{await p.waitForFunction(s=>{const d=document.querySelector('[data-gameplay-ready="true"]')?.dataset;return d&&Math.hypot(+d.actorX-+s.actorX,+d.actorZ-+s.actorZ)>.1},start,{timeout:30000})}finally{await p.mouse.up()}
 await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.prefetchReady==='true',{},{timeout:30000});
 const prefetched=await get();assert.equal(prefetched.prefetchRevision,prefetched.revisionId);assert.ok(+prefetched.prefetchCells>0);
 await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.rendererMetricsWalk,{},{timeout:30000});
 await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.audioUnlocked==='true',null,{timeout:30000});
 assert.ok((await get()).bgmId);
 const select=p.locator('[data-ui-master-id="UI-GAME-SPEED-MODE"]');
 // Compare actual displacement per simulation second, avoiding host wall-clock skew.
 const measureSpeed=async(mode,clip)=>{
  await select.selectOption(mode);
  await p.waitForFunction(m=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.speedMode===m,mode);
  await p.mouse.move(lever.x+lever.width/2,lever.y+lever.height/2);await p.mouse.down();
  await p.mouse.move(lever.x+lever.width/2,lever.y+lever.height*.03);
  try{
   await p.waitForFunction(c=>{const d=document.querySelector('[data-gameplay-ready="true"]')?.dataset;return d?.actorMoving==='true'&&d.clipName===c&&d.motionSource==='embedded-glb'},clip,{timeout:30000});
   const a=await get();
   await p.waitForFunction(({a,clip})=>{const d=document.querySelector('[data-gameplay-ready="true"]')?.dataset;return d?.actorMoving==='true'&&d.clipName===clip&&+d.physicsElapsedSeconds-+a.physicsElapsedSeconds>=.07&&(clip!=='run'||d.bonePoseSignature!==a.bonePoseSignature)},{a,clip},{timeout:30000});
   const b=await get();
   const speed=Math.hypot(+b.actorX-+a.actorX,+b.actorZ-+a.actorZ)/(+b.physicsElapsedSeconds-+a.physicsElapsedSeconds);
   assert.ok(Number.isFinite(speed)&&speed>0);
   if(clip==='run'){
    assert.equal(b.motionId,'MOT-P245-DEV-RUN');
    assert.ok(a.bonePoseSignature&&b.bonePoseSignature&&a.bonePoseSignature!==b.bonePoseSignature);
    console.log('REGISTERED_EMBEDDED_RUN_MEASURED',JSON.stringify({motionId:b.motionId,source:b.motionSource,speed,simulationSeconds:+b.physicsElapsedSeconds-+a.physicsElapsedSeconds,poseChanged:true}));
    // Real UI click via keyboard keeps the analog pointer held throughout attack.
    await attack.press('Enter');
    await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.actionId==='ACT-DEV2-slash_down',null,{timeout:30000});
    const attacking=await get();
    // Re-arm the actual registered analog control after the keyboard focus change.
    // Move back across the already traversed ground rather than into unknown rocks.
    // SwiftShader advances the real animation at clamped simulation dt; give it enough wall time.
    await p.mouse.up();
    const fresh=await p.locator('[data-ui-master-id="UI-GAME-LEVER"]').boundingBox();assert.ok(fresh);
    await p.mouse.move(fresh.x+fresh.width/2,fresh.y+fresh.height/2);await p.mouse.down();
    await p.mouse.move(fresh.x+fresh.width/2,fresh.y+fresh.height*.97);
    try{
     await p.waitForFunction(()=>{const d=document.querySelector('[data-gameplay-ready="true"]')?.dataset;return d?.actorMoving==='true'&&d.motionId==='MOT-P245-DEV-RUN'&&!d.activeAttack},null,{timeout:120000});
    }catch(e){console.error('REGISTERED_ATTACK_RETURN_DIAGNOSTIC',JSON.stringify({attacking,current:await get()}));throw e;}
    const returned=await get();assert.ok(+returned.physicsElapsedSeconds>+attacking.physicsElapsedSeconds);assert.equal(returned.clipName,'run');
   }
   return {speed,dt:+b.physicsElapsedSeconds-+a.physicsElapsedSeconds,source:b.motionSource,motionId:b.motionId,poseChanged:a.bonePoseSignature!==b.bonePoseSignature};
  }finally{await p.mouse.up();await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.motionId==='MOT-P245-DEV-IDLE',{},{timeout:30000});}
 };
 const humanSpeed=await measureSpeed('human','walk');
 const horseSpeed=await measureSpeed('horse','run');
 const speedRatio=horseSpeed.speed/humanSpeed.speed;
 assert.ok(speedRatio>2.5&&speedRatio<3.5,'actual horse/human ratio '+speedRatio);
 console.log('REGISTERED_FAST_MOTION_REAL_PASS',JSON.stringify({humanSpeed,horseSpeed,speedRatio}));
 await attack.click();await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.actionId==='ACT-DEV2-slash_down',null,{timeout:30000});
 await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.lastEffectId==='kenney_rpg_knifeSlice',null,{timeout:30000});
 await p.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.rendererMetricsAttack,{},{timeout:30000});
 const measured=(await get());
 for(const phase of ['Idle','Walk','Attack']){const metrics=JSON.parse(measured['rendererMetrics'+phase]);assert.equal(metrics.source,'actual-three-renderer-info');assert.ok(metrics.triangles>0&&metrics.drawCalls>0);assert.equal(metrics.revisionId,measured.revisionId);assert.ok(metrics.geometryCount>0&&metrics.textureCount>0);assert.ok(metrics.resources.geometryBytes>0&&metrics.resources.textureEstimatedMipBytes>0);assert.ok(metrics.resources.estimatedTotalBytes>=metrics.resources.geometryBytes);assert.ok(Number.isFinite(metrics.frameTimeMs));assert.match(metrics.resources.method,/not measured GPU usage/)}
 await p.screenshot({path:'registered-gameplay.png'});
 const before=await get(),canvas=await box.locator('canvas').first().boundingBox();
 await p.mouse.move(canvas.x+canvas.width*.72,canvas.y+canvas.height*.25);await p.mouse.down();await p.mouse.move(canvas.x+canvas.width*.9,canvas.y+canvas.height*.25,{steps:4});await p.mouse.up();
 await p.waitForFunction(y=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.cameraYaw!==y,before.cameraYaw,{timeout:15000});
 await verifyRegisteredGameplayHud(p,box);
 await p.goto(root+'/mock30/#/ex-08-character-studio');await p.locator('.record').filter({hasText:'CHAR-P245-DOCKED-DEV'}).click();
 await p.waitForSelector('[data-asset-ready="true"]',{timeout:120000});
 const asset=p.locator('[data-asset-ready="true"]');assert.ok(+await asset.getAttribute('data-skin-count')>0);
 assert.equal(await asset.getAttribute('data-asset-id'),'ASSET-P245-DOCKED-DEV');
 await p.screenshot({path:'registered-p245-management.png'});
 assert.deepEqual(errors,[]);
 console.log('REGISTERED_GAMEPLAY_REAL_PASS',JSON.stringify({before,after:await asset.evaluate(e=>({...e.dataset}))}));
 await p.close();
 // Independent UI, GPU and audio checks must complete before shoreline physics regression.
 // Real saved Erindor shoreline: no synthetic terrain, dummy actor, or clip bypass.
 const shorePage=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:1});
 try{
  await shorePage.addInitScript(()=>{
   const original=HTMLMediaElement.prototype.play;window.__waterAudioPlayed=[];
   HTMLMediaElement.prototype.play=function(){const src=this.src;return original.call(this).then(()=>{if(src.includes('NEWDEV-SFX-WATER-'))window.__waterAudioPlayed.push(src.split('/').at(-1));});};
  });
  await shorePage.goto((process.env.REGISTERED_BROWSER_ORIGIN??'http://127.0.0.1:8769')+'/mock30/?registeredShoreTest=1#/ex-01-map2d-edit');
  await shorePage.waitForSelector('.erindor-grid .tile');
  await shorePage.locator('.erindor-grid .tile').nth(379).click();
  await shorePage.getByRole('button',{name:'3Dプレビュー',exact:true}).click();
  const shoreBox=shorePage.locator('[data-gameplay-ready="true"]');
  await shoreBox.waitFor({timeout:180000});
  await shorePage.locator('button[data-ui-master-id="UI-GAME-DIVE"]').click();
  await shorePage.waitForFunction(()=>{const node=document.querySelector('[data-gameplay-ready="true"]');if(node?.dataset.gameplayError)throw Error(node.dataset.gameplayError);return node?.dataset.audioUnlocked==='true'},null,{timeout:30000});
  const result=await shoreBox.evaluate(async node=>{
   const shore=JSON.parse(node.dataset.shoreline);
   if(shore.source!=='registered-saved-L1'||!(shore.landY>shore.seaLevel)||!(shore.waterTerrainY<shore.seaLevel))throw Error('Not a real saved shoreline');
   const step=node.__registeredShoreStep;if(typeof step!=='function')throw Error('Real registered actor driver unavailable');
   const dx=shore.water.x-shore.land.x,dz=shore.water.z-shore.land.z,d=Math.hypot(dx,dz);
   const direction={x:dx/d,z:dz/d};
   let entered=null,swam=null,dived=null,surfaced=null,exited=null;
   for(let i=0;i<1200;i++){
    const s=await step({...direction,dt:1/30});
    if(s.swimming&&!entered)entered={...s};
    if(s.swimming&&s.moving&&s.clipName==='swim'&&s.motionSource==='embedded-glb'){swam={...s};break}
    if(s.hp<=0)throw Error('Actor died before swimming');
   }
   if(!entered||!swam)throw Error('Saved shoreline did not trigger embedded GLB swim');
   // Swim to the registered sea-side sample, not a fixed number of frames: a
   // long unconditional advance can cross the opposite shoreline on real L1.
   let deepWater=swam;
   const distanceToWater=st=>Math.hypot(st.x-shore.water.x,st.z-shore.water.z);
   const firstDistance=distanceToWater(swam);
   for(let i=0;i<180&&distanceToWater(deepWater)>0.75;i++){
    const st=await step({...direction,dt:1/30});
    if(!st.swimming)throw Error('Left registered water before reaching the sea-side sample: '+JSON.stringify({shore,firstDistance,current:{x:st.x,z:st.z},distance:distanceToWater(st)}));
    if(distanceToWater(st)>=distanceToWater(deepWater))break;
    deepWater=st;
   }
   if(!deepWater?.swimming)throw Error('No registered water at dive position');
   for(let i=0;i<300;i++){
    const s=await step({x:0,z:0,dive:true,dt:1/30});
    if(s.swimming&&s.submerged&&s.clipName==='dive'&&s.motionSource==='embedded-glb'){dived={...s};break}
   }
   if(!dived)throw Error('Real water dive/face immersion failed');
   let lastSurfaceState=null;
   for(let i=0;i<360;i++){
    const s=await step({x:0,z:0,dive:false,dt:1/30});
    lastSurfaceState={swimming:s.swimming,submerged:s.submerged,footY:s.footY,measuredFaceOffsetM:s.measuredFaceOffsetM,velocityY:s.velocityY,hp:s.hp,clipName:s.clipName};
    if(s.swimming&&!s.submerged){surfaced={...s};break}
   }
   if(!surfaced)throw Error('Surface transition failed: '+JSON.stringify(lastSurfaceState));
   if(surfaced.underwaterSeconds!==0||surfaced.air!==30||surfaced.hp!==100)throw Error('Actual GLB surface must restore uninterrupted breath');
   for(let i=0;i<1200;i++){
    const s=await step({x:-direction.x,z:-direction.z,dt:1/30});
    if(!s.swimming&&s.grounded&&s.hp>0){exited={...s};break}
   }
   if(!exited)throw Error('Shore exit and landing failed');
   // Independent fatal dive after a successful surfacing and shore exit. Re-enter
   // the same registered sea-side sample, then measure the actual actor clock.
   let again=exited;
   for(let i=0;i<1400&&(!again.swimming||distanceToWater(again)>.75);i++){
    const next=await step({...direction,dt:1/30});
    if(next.hp!==100)throw Error('HP changed during re-entry');
    if(again.swimming&&next.swimming&&distanceToWater(next)>=distanceToWater(again))break;
    again=next;
   }
   if(!again.swimming)throw Error('Fatal dive scenario not in registered water');
   let before25=null,after25=null,dead=null;
   for(let i=0;i<1200;i++){
    const next=await step({x:0,z:0,dive:true,dt:1/30});
    if(next.underwaterSeconds>0&&next.underwaterSeconds<25){
     if(next.hp!==100)throw Error('HP depleted before continuous 25-second immersion');
     before25={time:next.underwaterSeconds,hp:next.hp};
    }
    if(!after25&&next.underwaterSeconds>25&&next.underwaterSeconds<30){
     if(!(next.hp<100&&next.hp>0))throw Error('HP must decrease after 25 seconds');
     after25={time:next.underwaterSeconds,hp:next.hp};
    }
    if(next.underwaterSeconds<30&&next.hp<=0)throw Error('Drowned before 30 seconds');
    if(next.drowned){dead=next;break}
   }
   if(!before25||!after25||!dead||dead.underwaterSeconds!==30||dead.hp!==0||dead.clipName!=='drown'||dead.motionSource!=='embedded-glb')throw Error('Fatal dive acceptance incomplete '+JSON.stringify({before25,after25,dead}));
   const terminal=await step({...direction,dive:true,dt:1/30,attack:true});
   if(terminal.moving||terminal.x!==dead.x||terminal.z!==dead.z||terminal.attackAccepted!==false||terminal.hp!==0)throw Error('Drowned actor accepted movement or combat');
   return {shore,entered:entered.clipName,swam:swam.clipName,dived:dived.clipName,surfaced:surfaced.clipName,restoredAir:surfaced.air,exited:exited.clipName,health:exited.hp,fatalDive:{before25,after25,time:dead.underwaterSeconds,hp:dead.hp,clip:dead.clipName,attackAccepted:terminal.attackAccepted,moving:terminal.moving}};
  });
  assert.equal(result.swam,'swim');assert.equal(result.dived,'dive');assert.ok(result.health>0);
  console.log('REGISTERED_REAL_ERINDOR_SHORE_SWIM_DIVE_LAND_PASS',JSON.stringify(result));
  await shorePage.waitForFunction(()=>['SPLASH','STROKE','DIVE'].every(k=>window.__waterAudioPlayed.includes('NEWDEV-SFX-WATER-'+k+'.ogg')),null,{timeout:30000});
  console.log('REGISTERED_ORIGINAL_WATER_AUDIO_REAL_PASS',JSON.stringify(await shorePage.evaluate(()=>window.__waterAudioPlayed)));
 }finally{await shorePage.close()}

 // Real saved land fall/landing and movement playback through the same registry dispatcher.
 const fallPage=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:1});
 try{
  await fallPage.addInitScript(()=>{const play=HTMLMediaElement.prototype.play;window.__landPlayed=[];HTMLMediaElement.prototype.play=function(){const src=this.src;return play.call(this).then(()=>{window.__landPlayed.push(src.split('/').at(-1))})}});
  await fallPage.goto(root+'/mock30/?registeredFallTest=1#/ex-01-map2d-edit');
  await fallPage.waitForSelector('.erindor-grid .tile');await fallPage.locator('.erindor-grid .tile').nth(379).click();
  await fallPage.getByRole('button',{name:'3Dプレビュー',exact:true}).click();
  const land=fallPage.locator('[data-gameplay-ready="true"]');await land.waitFor({timeout:180000});
  await fallPage.locator('button[data-ui-master-id="UI-GAME-DIVE"]').click();
  await fallPage.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.audioUnlocked==='true',null,{timeout:30000});
  const evidence=await land.evaluate(async node=>{
   let fallen=false,landed=false,state;
   for(let i=0;i<120;i++){state=await node.__registeredShoreStep({x:0,z:0,dt:1/30});fallen||=state.clipName==='fall';landed||=state.clipName==='land';if(landed&&state.clipName==='idle')break}
   if(!fallen||!landed||!state.grounded)throw Error('Real fall/land transition missing '+JSON.stringify(state));
   const start={x:state.x,z:state.z};
   for(let i=0;i<90;i++)state=await node.__registeredShoreStep({x:0,z:1,dt:1/30});
   if(Math.hypot(state.x-start.x,state.z-start.z)<1)throw Error('Actual registered footstep movement blocked');
   return {fallen,landed,grounded:state.grounded,clip:state.clipName,distance:Math.hypot(state.x-start.x,state.z-start.z)};
  });
  await fallPage.waitForFunction(()=>['kenney_impact_impactSoft_medium_000.ogg','kenney_impact_footstep_grass_000.ogg'].every(k=>window.__landPlayed.includes(k)),null,{timeout:30000});
  console.log('REGISTERED_LAND_AUDIO_REAL_PASS',JSON.stringify({...evidence,played:await fallPage.evaluate(()=>window.__landPlayed)}));
 }finally{await fallPage.close()}

}finally{await browser.close()}
