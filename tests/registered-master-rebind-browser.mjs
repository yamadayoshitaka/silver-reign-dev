import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const root=process.env.REGISTERED_BROWSER_ORIGIN??'http://127.0.0.1:8769';
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:1});
 await page.addInitScript(()=>{const play=HTMLMediaElement.prototype.play;window.played=[];HTMLMediaElement.prototype.play=function(){const src=this.src;return play.call(this).then(()=>window.played.push(src.split('/').at(-1)))}});
 await page.goto(root+'/mock30/?registeredShoreTest=1#/ex-01-map2d-edit');
 await page.waitForSelector('.erindor-grid .tile');
 const saved=await page.evaluate(async()=>{
  const {loadRegisteredDev2Catalog}=await import('/src/core/load-dev2-registered-catalog.mjs'),{createMockStore,registeredTestStorageKey}=await import('/mock30/runtime.mjs');
  const json=p=>fetch('/'+p).then(r=>r.json()),catalog=await loadRegisteredDev2Catalog(json),master=await json('design/internal/mock30-component-master.json'),schema=await json('schemas/mock30-registry.schema.json');
  const data=Object.fromEntries(Object.keys(master.records).map(k=>[k,catalog.data[k]||[]])),storageKey=await registeredTestStorageKey(data),s=createMockStore(master,schema,data,localStorage,{storageKey,deltaStorage:true});
  const a=s.list('audio').find(r=>r.targetId==='ACT-DEV2-walk'&&r.context==='footstep'),b=s.list('audio').find(r=>r.targetId==='ACT-DEV2-slash_diag'&&r.context==='start');
  if(a.assetId===b.assetId)throw Error('Audio selection must change actual asset');
  const updated=s.save('audio',{...a,assetId:b.assetId},a.version);
  const restored=createMockStore(master,schema,data,localStorage,{storageKey,deltaStorage:true});
  if(restored.find('audio',a.audioId).assetId!==b.assetId)throw Error('audio not persisted');
  return {old:a.assetId,new:b.assetId,version:updated.version,file:restored.find('asset',b.assetId).path.split('/').at(-1)};
 });
 await page.reload();await page.waitForSelector('.erindor-grid .tile');await page.locator('.erindor-grid .tile').nth(379).click();await page.getByRole('button',{name:'3Dプレビュー',exact:true}).click();
 const box=page.locator('[data-gameplay-ready="true"]');await box.waitFor({timeout:180000});
 await page.locator('button[data-ui-master-id="UI-GAME-DIVE"]').click();await page.waitForFunction(()=>document.querySelector('[data-gameplay-ready="true"]')?.dataset.audioUnlocked==='true',null,{timeout:30000});
 const motion=await box.evaluate(async node=>{
  let state;for(let i=0;i<12;i++) state=await node.__registeredShoreStep({x:0,z:0,dt:1/30});
  const start={x:state.x,z:state.z};
  for(let i=0;i<90;i++)state=await node.__registeredShoreStep({x:0,z:1,dt:1/30});
  return {clip:state.clipName,distance:Math.hypot(state.x-start.x,state.z-start.z)};
 });
 await page.waitForFunction(file=>window.played.includes(file),saved.file,{timeout:30000});
 assert.ok(motion.distance>1&&motion.clip==='walk');
 const played=await page.evaluate(()=>window.played);
 assert.ok(!played.includes('kenney_impact_footstep_grass_000.ogg'));
 console.log('REGISTERED_REBOUND_AUDIO_REAL_PASS',JSON.stringify({...saved,motion,played}));
}finally{await browser.close()}
