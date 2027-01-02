import {chromium} from 'playwright';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {loadRegisteredDev2Catalog} from '../src/core/load-dev2-registered-catalog.mjs';
const registeredCatalog=await loadRegisteredDev2Catalog(path=>JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8')));
const roster=JSON.parse(readFileSync(new URL('../design/screen-integration-30.json',import.meta.url),'utf8'));
const pres=JSON.parse(readFileSync(new URL('../mock30/presentation.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});try{
 const p=await browser.newPage({viewport:{width:393,height:873},isMobile:true,hasTouch:true});const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto('http://127.0.0.1:8769/mock30/?data=fixture');await p.waitForSelector('h1');
 const btn=(name)=>p.getByRole('button',{name,exact:true});const go=async(id)=>{const s=roster.screens.find(s=>s.id===id);await p.evaluate(id=>location.hash='#/'+id.toLowerCase(),id);await p.waitForFunction(name=>document.querySelector('h1')?.textContent===name,s.name);};
 assert.equal(await p.locator('.cards button').count(),8);await btn('管理ツール').click();assert.equal(await p.locator('.tools button').count(),14);await btn('世界管理').click();await p.waitForFunction(()=>document.querySelector('h1')?.textContent==='世界一覧');assert.ok(await p.locator('.record').count()>=3);
 await btn('新規登録').click();await p.getByLabel('名称',{exact:true}).fill('UI登録テスト世界');await btn('保存').click();await p.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('保存しました'));assert.ok(await p.locator('.record').filter({hasText:'UI登録テスト世界'}).count());await btn('削除').click();await p.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('削除しました'));assert.equal(await p.locator('.record').filter({hasText:'UI登録テスト世界'}).count(),0);
 await btn('世界詳細').click();await btn('大陸一覧').click();await btn('2D区画編集').click();assert.equal(await p.locator('.tile').count(),48);await p.locator('.tile').nth(10).click();await btn('配置').click();await btn('保存').click();await p.waitForFunction(()=>document.querySelector('#status')?.textContent.includes('2D保存済み'));await btn('3Dプレビュー').click();await p.waitForFunction(()=>document.querySelector('h1')?.textContent==='3Dプレビュー');assert.ok(await p.locator('.iso-grid').count());await btn('DEBUG').click();assert.ok(await p.locator('.debug').count());await btn('ゲーム設定').click();await btn('画質').click();assert.ok(await p.getByLabel('画質').count());
 for(const s of roster.screens.filter(x=>!x.id.includes('MAP3D'))){await go(s.id);assert.equal(await p.locator('#app').getAttribute('data-view'),pres.screens[s.id].view);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,s.id)}
 await go('EX-02-OBJECT-LIST');assert.ok(await p.locator('.tree-group').count()>=3);await go('EX-04-AUDIO-LIST');assert.ok(await p.locator('.waveform i').count()>20);await go('EX-14-MASTER-DATA-STUDIO');assert.ok(await p.getByLabel('名称',{exact:true}).count());await go('EX-19-DEPENDENCY-REFERENCE-STUDIO');assert.ok(await p.locator('table').count());await go('EX-20-VERSION-CHANGE-HISTORY');assert.ok(await p.locator('table tbody tr').count()>=2);await go('EX-23-RELEASE-MANAGEMENT');assert.equal(await btn('公開').isDisabled(),true);
 const real=await browser.newPage({viewport:{width:393,height:873},isMobile:true,hasTouch:true});
 const realErrors=[];real.on('pageerror',e=>realErrors.push(e.message));
 await real.goto('http://127.0.0.1:8769/mock30/#/ex-01-map2d-edit');
 await real.waitForSelector('.erindor-grid .tile');
 assert.equal(await real.locator('.erindor-grid .tile').count(),800);
 assert.ok(await real.locator('.road-tile').count()>0);
 await real.locator('.erindor-grid .tile').first().click();
 assert.ok(await real.locator('table').getByText('ERD-BP-0001',{exact:true}).count());
 assert.equal(await real.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await real.locator('.erindor-grid .tile').nth(379).click();
 await real.getByRole('button',{name:'3Dプレビュー',exact:true}).click();
 await real.waitForSelector('[data-scene-ready="true"]',{timeout:120000});
 const scene=real.locator('[data-scene-ready="true"]');
 for(const [k,v] of Object.entries({bases:'800',surfaces:'800',roads:'105',layer3:'3019'}))assert.equal(await scene.getAttribute('data-'+k),v);
 assert.ok(Number(await scene.getAttribute('data-triangles'))>0);
 assert.ok(Number(await scene.getAttribute('data-draw-calls'))>0);
 assert.ok(Number(await scene.getAttribute('data-vegetation-instances'))>0);
 console.log('registered scene',await scene.evaluate(e=>({...e.dataset})));
 await real.screenshot({path:'registered-scene.png'});
 await real.goto('http://127.0.0.1:8769/mock30/#/ex-02-object-list');
 await real.waitForSelector('.record');
 const objectIds=registeredCatalog.data.object.map(o=>o.objectId);
 assert.equal(await real.locator('.record').count(),objectIds.length);
 for(const id of objectIds)assert.equal(await real.locator('.record').getByText(id,{exact:true}).count(),1,'Registered object missing: '+id);
 for(const prop of registeredCatalog.testProps.objects)assert.ok(objectIds.includes(prop.id));
 await real.goto('http://127.0.0.1:8769/mock30/#/ex-08-character-studio');
 await real.waitForSelector('.record:has-text("CHAR-P245-DOCKED-DEV")');assert.ok(await real.locator('.record').getByText('CHAR-P245-DOCKED-DEV',{exact:true}).count());
 await real.locator('.record').filter({hasText:'DEV2 R53'}).click();
 await real.waitForSelector('[data-asset-ready="true"]',{timeout:120000});
 const asset=real.locator('[data-asset-ready="true"]');assert.ok(Number(await asset.getAttribute('data-skin-count'))>0);assert.ok(Number(await asset.getAttribute('data-triangles'))>0);console.log('registered character',await asset.evaluate(e=>({...e.dataset})));await real.screenshot({path:'registered-character.png'});
 const actualMotions=await real.locator('button[data-motion-id]').evaluateAll(buttons=>[...new Set(buttons.map(b=>b.dataset.motionId).filter(Boolean))]);
 assert.ok(actualMotions.length>=3,'actual registered R53 model must expose three playable motion buttons');
 for(const motion of actualMotions.slice(0,3)){
  await real.locator('button[data-motion-id="'+motion+'"]').click();
  await real.waitForFunction(id=>{const a=document.querySelector('[data-asset-ready]');return a?.dataset.motionId===id&&Number(a.dataset.motionTime)>0},motion);
 }
 assert.deepEqual(realErrors,[]);await real.close();
 assert.deepEqual(errors,[]);console.log('30 routes / 8 menu cards / 14 tools / create-delete / saved 2D-3D / debug and settings / tree-waveform-master-dependency-history / release protection / mobile width pass');
}finally{await browser.close()}
