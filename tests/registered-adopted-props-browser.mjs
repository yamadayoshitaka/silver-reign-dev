import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.REGISTERED_CHROMIUM||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:780,height:640}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/shader error|VALIDATE_STATUS|THREE.WebGLProgram/i.test(m.text()))errors.push(m.text())});
 await page.goto((process.env.REGISTERED_BROWSER_ORIGIN??'http://127.0.0.1:8769')+'/tests/fixtures/adopted-props.html');
 const box=page.locator('#view[data-test-ready="true"]');await box.waitFor({timeout:180000});
 const result=await box.evaluate(b=>{
  const {plan,v}=window.qa,solid=plan.props.find(p=>p.recipe.kind==='solid'),instance=solid.instance;
  const rows=v.colliderIndex.forPlacement(instance.baseInstanceId,instance.placementId);
  return {revisionId:plan.revisionId,bases:plan.counts.bases,roads:plan.counts.roads,placements:plan.props.length,liveComponents:rows.map(r=>r.componentId),seams:JSON.parse(b.dataset.terrainSeamStats),triangles:+b.dataset.triangles};
 });
 assert.equal(result.bases,800);assert.equal(result.roads,105);assert.equal(result.placements,3);
 assert.equal(result.liveComponents.length,7);assert.ok(result.seams.mixedTriangles>0&&result.triangles>0);
 const state=()=>box.evaluate(b=>JSON.parse(b.dataset.registeredProps));
 await page.waitForFunction(()=>{const p=JSON.parse(document.querySelector('#view').dataset.registeredProps??'[]');return p.filter(x=>x.flow?.elapsed>0).length===2});
 const before=await state();await page.waitForTimeout(300);const after=await state();for(const p of before.filter(p=>p.flow)){const next=after.find(r=>r.placementId===p.placementId);assert.ok(next.flow.elapsed>p.flow.elapsed);assert.notDeepEqual(next.flow.offsets,p.flow.offsets)}
 await page.locator('#sound').click();await page.waitForFunction(()=>JSON.parse(document.querySelector('#view').dataset.registeredProps).filter(x=>x.ambient?.playing).length===2,null,{timeout:30000});
 const playing=await state();
 await box.evaluate(b=>{b.dataset.actorX='0';b.dataset.actorZ='0'});
 await page.waitForFunction(()=>JSON.parse(document.querySelector('#view').dataset.registeredProps).every(x=>!x.ambient?.playing),null,{timeout:30000});
 await page.evaluate(()=>window.qa.dispose());assert.deepEqual(errors,[]);
 console.log('REGISTERED_ADOPTED_PROP_REAL_PASS',JSON.stringify({...result,playing:playing.filter(p=>p.ambient).map(p=>({id:p.masterId,ambient:p.ambient,flow:p.flow}))}));
}finally{await browser.close()}
