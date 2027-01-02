import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=process.env.REGISTERED_BROWSER_ORIGIN??'http://127.0.0.1:8769',browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:1});
 await p.goto(root+'/mock30/?registeredFallTest=1#/ex-01-map2d-edit');await p.waitForSelector('.erindor-grid .tile');await p.locator('.erindor-grid .tile').nth(379).click();await p.getByRole('button',{name:'3Dプレビュー',exact:true}).click();
 const box=p.locator('[data-gameplay-ready="true"]');await box.waitFor({timeout:180000});
 const result=await box.evaluate(async node=>{
  const {loadRegisteredDev2Catalog}=await import('/src/core/load-dev2-registered-catalog.mjs'),{createMockStore}=await import('/mock30/runtime.mjs'),{planRegisteredDev2Scene,generateDetailInstances}=await import('/src/core/registered-dev2-scene-plan.mjs'),{generateRegisteredRailInstances}=await import('/src/core/registered-base-colliders.mjs'),{getRegisteredStreamTelemetry}=await import('/src/viewer/registered-dev2-three.mjs');
  const json=p=>fetch('/'+p).then(r=>r.json()),catalog=await loadRegisteredDev2Catalog(json),master=await json('design/internal/mock30-component-master.json'),schema=await json('schemas/mock30-registry.schema.json');
  const store=createMockStore(master,schema,Object.fromEntries(Object.keys(master.records).map(k=>[k,catalog.data[k]||[]])));
  let state;for(let i=0;i<150;i++){state=await node.__registeredShoreStep({x:0,z:0,dt:1/30});if(state.grounded&&state.clipName==='idle')break}
  const start={x:state.x,z:state.z},plan=planRegisteredDev2Scene({store,catalog,revision:store.latestMap('continent',catalog.continentId),focus:start}),d=generateDetailInstances(plan);
  const nearest=rows=>rows.map(r=>({...r,dist:Math.hypot(r.x-start.x,r.z-start.z)})).sort((a,b)=>a.dist-b.dist)[0];
  const rock=nearest([...d.entries.values()].filter(r=>r.recipe.renderProfile==='lowpoly_rock_instanced_v1').flatMap(r=>r.instances)),rail=nearest([...generateRegisteredRailInstances(plan,catalog.gameplay.worldProfile.collision).values()].flat());
  if(!rock||!rail)throw Error('Missing registered real rock/rail target');
  let path=[];const approach=async target=>{
   path=[{x:state.x,z:state.z}];
   let hits=0,stops=0;
   for(let i=0;i<100;i++){
    const dx=target.x-state.x,dz=target.z-state.z,dist=Math.hypot(dx,dz),before=state;if(dist<.01)break;
    state=await node.__registeredShoreStep({x:dx/dist,z:dz/dist,speedMode:'human',dt:1/30});
    if(i%5===0)path.push({x:state.x,z:state.z});
    if(JSON.parse(node.dataset.contactIds||'[]').some(c=>c.placementId===target.placementId&&c.masterId===target.masterId)){hits++;if(Math.hypot(state.x-before.x,state.z-before.z)<.1)stops++}
   }
   return {target:{masterId:target.masterId,placementId:target.placementId,x:target.x,z:target.z},hits,stops,distance:Math.hypot(state.x-target.x,state.z-target.z),serial:Number(node.dataset.detailRegionSerial)};
  };
  const follow=async(points,speedMode,tolerance)=>{
   for(const point of points){
    for(let i=0;i<150;i++){
     const dx=point.x-state.x,dz=point.z-state.z,dist=Math.hypot(dx,dz);if(dist<tolerance)break;
     state=await node.__registeredShoreStep({x:dx/dist,z:dz/dist,speedMode,dt:1/30});
     if(node.dataset.detailBoundary==='true')await new Promise(r=>setTimeout(r,30));
     if(i===149)throw Error('Could not retrace registered route: '+JSON.stringify({point,x:state.x,z:state.z,contacts:node.dataset.contactIds,boundary:node.dataset.detailBoundary,swimming:state.swimming,hp:state.hp}));
    }
   }
  };
  const goHome=()=>follow([...path].reverse(),'human',.4);
  const rockBefore=await approach(rock);await goHome();const railBefore=await approach(rail);await goHome();
  const preTime=state.elapsedSeconds,wallStart=performance.now();
  let serials=[],blocked=0,steps=0,travel=0,metrics=[];
  const sample=async()=>{
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const serial=Number(node.dataset.detailRegionSerial),audit=JSON.parse(node.dataset.detailResourceAudit);
   if(audit.created-audit.released!==audit.live||audit.peakLive>plan.policy.streamDiagnostics.maxLiveRegions)throw Error('Unreleased or excessive detail region');
   if(!serials.includes(serial)){serials.push(serial);metrics.push({serial,x:state.x,z:state.z,drawCalls:+node.dataset.drawCalls,triangles:+node.dataset.triangles,visibleRevision:node.dataset.detailRevision,actorRevision:node.dataset.revisionId,audit})}
  };
  // Drive a real one-way continuous route; reversing the same coordinates
  // through a one-way steep slope is not valid in the registered locomotion.
  // Probe another real rock and rail after reaching streamed regions.
  let rockAfter=null,railAfter=null,nextRock=start.z+565,nextRail=start.z+765;
  const pick=(kind)=>{
   const focus={x:state.x,z:state.z},current=planRegisteredDev2Scene({store,catalog,revision:store.latestMap('continent',catalog.continentId),focus}),detail=generateDetailInstances(current);
   const rows=kind==='rock'?[...detail.entries.values()].filter(r=>r.recipe.renderProfile==='lowpoly_rock_instanced_v1').flatMap(r=>r.instances):[...generateRegisteredRailInstances(current,catalog.gameplay.worldProfile.collision).values()].flat();
   return rows.map(r=>({...r,dist:Math.hypot(r.x-state.x,r.z-state.z)})).sort((a,b)=>a.dist-b.dist)[0];
  };
  for(let i=0;i<1900;i++){
   const prior=state;state=await node.__registeredShoreStep({x:0,z:1,speedMode:'horse',dt:1/30});steps++;
   const distance=Math.hypot(state.x-prior.x,state.z-prior.z);travel+=distance;if(distance>1.2)throw Error('Actor teleported '+distance);
   if(node.dataset.detailBoundary==='true'){blocked++;if(distance>1e-8)throw Error('Moved into unprepared region');await new Promise(r=>setTimeout(r,30))}
   if(i%50===0||!serials.includes(Number(node.dataset.detailRegionSerial)))await sample();
   for(const kind of ['rock','rail']){
    const isRock=kind==='rock';
    if((isRock?rockAfter:railAfter)||state.z<(isRock?nextRock:nextRail)||Number(node.dataset.detailRegionSerial)<1)continue;
    const target=pick(kind);if(isRock)nextRock=state.z+15;else nextRail=state.z+15;
    if(!target||target.dist>22)continue;
    const result=await approach(target);await goHome();
    if(result.hits>0&&result.stops>0){if(isRock)rockAfter=result;else railAfter=result}
   }
  }
  await sample();const wallMs=performance.now()-wallStart,simSeconds=state.elapsedSeconds-preTime,end={x:state.x,z:state.z};
  if(!rockAfter||!railAfter)throw Error('Missing post-boundary contact '+JSON.stringify({rockAfter,railAfter,end,serials}));
  const samples=getRegisteredStreamTelemetry(node).filter(s=>s.wallTimeMs>=wallStart),finalAudit=JSON.parse(node.dataset.detailResourceAudit);
  return {start,end,travel,wallMs,simSeconds,steps,serials,blocked,metrics,rockBefore,railBefore,rockAfter,railAfter,finalAudit,samples,policy:plan.policy.streamDiagnostics,err:node.dataset.prefetchError,gameplay:node.dataset.gameplayError};
 });
 const {samples,...summary}=result;
 assert.ok(result.serials.length>=3&&result.travel>500);assert.equal(result.err,'');assert.equal(result.gameplay,undefined);
 assert.ok(result.metrics.every(x=>x.visibleRevision===x.actorRevision));
 for(const target of [result.rockBefore,result.railBefore,result.rockAfter,result.railAfter])assert.ok(target.hits>0&&target.stops>0&&target.distance>.1,'real registered contact missing '+JSON.stringify(target));
 assert.ok(result.rockAfter.serial>result.rockBefore.serial);
 assert.ok(result.simSeconds>=result.policy.continuousTestSimulationSeconds&&result.wallMs>=result.policy.minimumWallDurationMs);
 assert.ok(samples.length>=3&&samples.every(s=>s.frameTimeMs>0&&s.frameSampleCount>0&&s.resources.estimatedTotalBytes>0&&s.regionAudit.created-s.regionAudit.released===s.regionAudit.live));
 assert.ok(result.finalAudit.peakLive<=result.policy.maxLiveRegions&&result.finalAudit.released>=3);
 const peak={frameTimeMs:Math.max(...samples.map(x=>x.frameTimeMs)),estimatedTotalBytes:Math.max(...samples.map(x=>x.resources.estimatedTotalBytes)),geometryCount:Math.max(...samples.map(x=>x.geometryCount)),textureCount:Math.max(...samples.map(x=>x.textureCount))};
 await p.getByRole('button',{name:'DEBUG',exact:true}).click();
 const exportControl=p.getByRole('button',{name:'実測ログ保存',exact:true});
 const [download]=await Promise.all([p.waitForEvent('download'),exportControl.click()]);
 const report=JSON.parse(await readFile(await download.path(),'utf8'));assert.equal(report.status,'test-only-unreviewed');assert.ok(report.rendering.length>=3);assert.ok(report.metrics.frameSamples>0&&report.metrics.fpsP50>0&&report.metrics.fpsP95FrameTimeMs>0);assert.equal(report.revisionId,result.metrics[0].visibleRevision);assert.ok(report.latest.regionAudit.live<=result.policy.maxLiveRegions);
 console.log('REGISTERED_PHYSICAL_LOG_EXPORT_REAL_PASS',JSON.stringify({samples:report.rendering.length,revisionId:report.revisionId,status:report.status,deviceModelHint:report.device.modelHint}));
 console.log('REGISTERED_LONG_STREAM_REGION_REAL_PASS',JSON.stringify({...summary,sampleCount:samples.length,peak,firstSample:samples[0],lastSample:samples.at(-1)}));
}finally{await browser.close()}
