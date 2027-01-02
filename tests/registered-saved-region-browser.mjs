import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const root=process.env.REGISTERED_BROWSER_ORIGIN??'http://127.0.0.1:8769';
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const url=root+'/mock30/#/ex-01-map2d-edit';
 const open=async()=>{await page.goto(url);await page.waitForSelector('.erindor-grid .tile')};
 const select=()=>page.locator('.erindor-grid .tile').nth(379).click();
 // Create/update via the same persistent registered CRUD; the actual approved
 // 2D save button must commit the revision and prepare collider data.
 const edit=async(id)=>page.evaluate(async id=>{
  const {loadRegisteredDev2Catalog}=await import('/src/core/load-dev2-registered-catalog.mjs'),{createMockStore,registeredTestStorageKey}=await import('/mock30/runtime.mjs');
  const json=p=>fetch('/'+p).then(r=>r.json()),catalog=await loadRegisteredDev2Catalog(json),master=await json('design/internal/mock30-component-master.json'),schema=await json('schemas/mock30-registry.schema.json');
  const data=Object.fromEntries(Object.keys(master.records).map(k=>[k,catalog.data[k]||[]])),storageKey=await registeredTestStorageKey(data),s=createMockStore(master,schema,data,localStorage,{storageKey,deltaStorage:true});
  const focus=catalog.imported.spawn,building=catalog.testProps.objects.find(o=>o.kind==='solid');
  const p=id?s.find('placement',id):{...s.fresh('placement'),scopeKind:'continent',scopeId:catalog.continentId,layer:3,masterKind:'object',masterId:building.id};
  const pose=id?{position:[focus.x+168,0,focus.z+8],rotation:[0,Math.PI/2,0],scale:[2,2,2]}:{position:[focus.x+10,0,focus.z+8],rotation:[0,0,0],scale:[1,1,1]};
  return s.save('placement',{...p,...pose},id?p.version:undefined);
 },id);
 const save=async()=>{
  await page.reload();await page.waitForSelector('.erindor-grid .tile');await select();
  await page.getByRole('button',{name:'保存',exact:true}).click();
  try{await page.waitForFunction(()=>/当たり判定準備済み/.test(document.querySelector('#status')?.textContent),null,{timeout:60000})}catch(e){console.error('SAVE_STATUS',await page.locator('#status').innerText(),errors);throw e}
  return page.locator('#status').innerText();
 };
 const preview=async()=>{await page.getByRole('button',{name:'3Dプレビュー',exact:true}).click();const box=page.locator('[data-gameplay-ready="true"]');await box.waitFor({timeout:180000});return box};
 const inspect=(box,id,probe)=>box.evaluate(async(node,args)=>{
  const {inspectRegisteredScene}=await import('/src/viewer/registered-dev2-three.mjs');
  return {data:inspectRegisteredScene(node,args.id,args.probe),stats:JSON.parse(node.dataset.colliderDerivation),counts:[node.dataset.bases,node.dataset.roads,node.dataset.layer3],drawCalls:+node.dataset.drawCalls,triangles:+node.dataset.triangles};
 },{id,probe});
 await open();const p1=await edit(null),status1=await save(),b1=await preview(),first=await inspect(b1,p1.instanceId);
 assert.ok(first.drawCalls>0&&first.triangles>0);assert.equal(first.data.components.length,7);assert.equal(first.data.prop.position[0],p1.position[0]);assert.equal(first.data.prop.position[2],p1.position[2]);assert.ok(first.stats.reused>0,'2D save must prepare the region before 3D render');
 // Actual wall probe, from outside toward center of west wall, with actual registered collider and mesh.
 const w=first.data.components.find(r=>r.componentId==='wall-left'),probe={from:{x:w.x-4,z:w.z,footY:w.minY+.02},to:{x:w.x,z:w.z},actor:{radius:.32,height:1.7}};
 const oldHit=await inspect(b1,p1.instanceId,probe);assert.ok(oldHit.data.probe.contacts.some(r=>r.placementId===p1.instanceId));
 await open();const p2=await edit(p1.instanceId),status2=await save(),b2=await preview(),second=await inspect(b2,p1.instanceId,probe);
 assert.notEqual(second.data.revisionId,first.data.revisionId);assert.ok(second.stats.reused>0);assert.equal(second.data.components.length,7);
 assert.ok(second.data.components.every(r=>r.baseInstanceId!==first.data.components[0].baseInstanceId));
 assert.equal(second.data.prop.position[0],p2.position[0]);assert.equal(second.data.prop.position[2],p2.position[2]);assert.equal(second.data.prop.rotation,p2.rotation[1]);assert.deepEqual(second.data.prop.scale,p2.scale);
 assert.ok(!second.data.probe.contacts.some(r=>r.placementId===p1.instanceId),'old wall collision must be gone');
 assert.ok(second.data.components.every(r=>Math.abs(r.x-p2.position[0])<10));
 const newWall=second.data.components.find(r=>r.componentId==='wall-left'),newProbe={from:{x:newWall.x,z:newWall.z-6,footY:newWall.minY+.02},to:{x:newWall.x,z:newWall.z},actor:{radius:.32,height:1.7}};
 const newHit=await inspect(b2,p1.instanceId,newProbe);assert.ok(newHit.data.probe.contacts.some(r=>r.placementId===p1.instanceId));
 // Full page reload from persisted browser store: same new saved revision,
 // cache reuse, real mesh and components, no old collider.
 await open();await select();const b3=await preview(),third=await inspect(b3,p1.instanceId,probe);
 assert.equal(third.data.revisionId,second.data.revisionId);assert.deepEqual(third.data.prop.position,second.data.prop.position);assert.equal(third.stats.derived,0);assert.ok(third.stats.reused>0);assert.equal(third.stats.cacheStatus,'persistent');assert.deepEqual(third.counts.slice(0,2),['800','105']);assert.deepEqual(errors,[]);
 console.log('REGISTERED_SAVED_REGION_DELTA_REAL_PASS',JSON.stringify({status1,status2,first:{revision:first.data.revisionId,stats:first.stats,prop:first.data.prop},second:{revision:second.data.revisionId,stats:second.stats,prop:second.data.prop},third:third.stats,oldContact:oldHit.data.probe.contacts.map(r=>r.componentId),newContact:newHit.data.probe.contacts.map(r=>r.componentId),oldContactAfterMove:second.data.probe.contacts.filter(r=>r.placementId===p1.instanceId).length}));
}finally{await browser.close()}
