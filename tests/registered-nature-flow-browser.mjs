import {createRequire} from 'node:module';const {chromium}=createRequire(import.meta.url)('playwright');
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.NATURE_CHROMIUM||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage({viewport:{width:780,height:640}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto((process.env.NATURE_REVIEW_ORIGIN??'http://127.0.0.1:8772')+'/tests/fixtures/nature-review.html');
 const ids=await p.locator('#object option').evaluateAll(rows=>rows.map(x=>x.value));
 assert.equal(ids.length,2);
 for(const id of ids){
  await p.locator('#object').selectOption(id);
  for(const lod of ['near','mid','far']){
   await p.locator('#lod').selectOption(lod);
   await p.waitForFunction(({id,lod})=>{const s=document.querySelector('#state');try{const a=JSON.parse(s.dataset.flow);return s.dataset.ready===id&&a.objectId===id&&a.level===lod&&+s.dataset.triangles>0}catch{return false}},{id,lod},{timeout:30000});
   const get=()=>p.locator('#state').evaluate(s=>JSON.parse(s.dataset.flow));
   const a=await get();await p.waitForTimeout(160);const b=await get();
   assert.equal(b.running,true);assert.ok(b.elapsed>a.elapsed);assert.notDeepEqual(b.offsets,a.offsets);
   await p.getByRole('button',{name:'停止'}).click();await p.waitForFunction(()=>JSON.parse(document.querySelector('#state').dataset.flow).running===false);const c=await get();await p.waitForTimeout(160);assert.deepEqual((await get()).offsets,c.offsets);
   await p.getByRole('button',{name:'流水開始'}).click();await p.waitForFunction(()=>JSON.parse(document.querySelector('#state').dataset.flow).running===true);
   console.log('NATURE_FLOW_REAL_PASS',JSON.stringify({id,lod,triangles:await p.locator('#state').getAttribute('data-triangles'),offsets:b.offsets}));
  }
 }
 await p.goto((process.env.NATURE_REVIEW_ORIGIN??'http://127.0.0.1:8772')+'/tests/fixtures/building-review.html');
 await p.waitForFunction(()=>{const s=document.querySelector('#state');if(s?.dataset.ready!=='true'||!s.dataset.result||!(+s.dataset.triangles>0))return false;try{return typeof JSON.parse(s.dataset.result).blocked==='boolean'}catch{return false}},{},{timeout:30000});
 const result=()=>p.locator('#state').evaluate(s=>JSON.parse(s.dataset.result));
 await p.getByRole('button',{name:'入口へ'}).click();assert.equal((await result()).blocked,false);
 await p.getByRole('button',{name:'壁へ'}).click();assert.equal((await result()).blocked,true);
 await p.getByRole('button',{name:'回転・拡大'}).click();assert.equal((await result()).blocked,false);
 await p.getByRole('button',{name:'壁へ'}).click();assert.equal((await result()).blocked,true);
 assert.ok(+(await p.locator('#state').getAttribute('data-triangles'))>0);
 console.log('BUILDING_COMPONENT_REAL_PASS',JSON.stringify(await result()));
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
