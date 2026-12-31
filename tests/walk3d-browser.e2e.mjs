import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {dirname,join} from "node:path";
const require=createRequire(import.meta.url);
const threeDir=dirname(require.resolve("three"));
const browser=await chromium.launch({headless:true,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 const page=await browser.newPage({viewport:{width:900,height:600}});
 const pageErrors=[];page.on("pageerror",e=>pageErrors.push(e.message));
 // Pin exact same Three.js revision locally rather than relying on CDN availability during CI.
 await page.route("https://esm.sh/three@0.170.0",route=>route.fulfill({
  status:200,contentType:"text/javascript",body:readFileSync(join(threeDir,"three.module.js"),"utf8"),headers:{"Access-Control-Allow-Origin":"*"}
 }));
 await page.route("https://esm.sh/three.core.js",route=>route.fulfill({
  status:200,contentType:"text/javascript",body:readFileSync(join(threeDir,"three.core.js"),"utf8"),headers:{"Access-Control-Allow-Origin":"*"}
 }));
 await page.addInitScript(()=>{
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(){return play.call(this).then(value=>{window.__walkBgmPlayback="playing";return value},error=>{window.__walkBgmPlayback=error.message;throw error});};
 });
 await page.route("https://esm.sh/three@0.170.0/examples/jsm/**",route=>{
 const prefix="https://esm.sh/three@0.170.0/examples/jsm/";
 const path=route.request().url().slice(prefix.length);
 if(!/^[a-zA-Z0-9_./-]+$/.test(path)||path.split("/").includes(".."))return route.abort();
 return route.fulfill({status:200,contentType:"text/javascript",body:readFileSync(join(threeDir,"../examples/jsm",path),"utf8"),headers:{"Access-Control-Allow-Origin":"*"}});
 });
 let audioRequested=false;page.on("request",r=>{if(r.url().endsWith("/assets/migration/dev2-character-audio/forest.ogg"))audioRequested=true});
 await page.goto("http://127.0.0.1:8765/prototype/data-driven/walk3d-test.html");
 const viewport=page.locator("#viewport");
 await page.waitForFunction(()=>document.querySelector("#viewport").dataset.grounded==="true",null,{timeout:30000});
 assert.equal(await page.locator("canvas").count(),1);
 assert.equal(await page.locator("[data-ui-master-id]").count(),2);
 const lever=page.locator('[data-ui-master-id="UI-GAME-LEVER"]');
 const box=await lever.boundingBox();assert.ok(box);
 for(const [key,sign,dx,dy] of [["actorZ",-1,0,-.45],["actorZ",1,0,.45],["actorX",1,.45,0],["actorX",-1,-.45,0]]){
  const prior=Number(await viewport.evaluate((el,k)=>el.dataset[k],key));
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
  await page.mouse.move(box.x+box.width*(.5+dx),box.y+box.height*(.5+dy));
  await page.waitForFunction(({key,prior,sign})=>sign*(Number(document.querySelector("#viewport").dataset[key])-prior)>0.2,{key,prior,sign},{timeout:15000});
  await page.mouse.up();await page.waitForTimeout(200);
  assert.equal(await viewport.getAttribute("data-grounded"),"true");
  const stopped=Number(await viewport.evaluate((el,k)=>el.dataset[k],key));
  await page.waitForTimeout(300);
  assert.ok(Math.abs(Number(await viewport.evaluate((el,k)=>el.dataset[k],key))-stopped)<0.01);
 }
 await page.locator('[data-ui-master-id="UI-GAME-ATTACK"]').click();
 await page.waitForFunction(()=>document.querySelector("#viewport").dataset.attackEvent==="received");
 assert.ok(audioRequested,"expected original continent BGM request after user gesture");
 await page.waitForFunction(()=>window.__walkBgmPlayback==="playing",null,{timeout:15000});
 assert.deepEqual(pageErrors,[]);
 console.log("E2E PASS: real WebGL canvas, source terrain, lever walk/stop, attack event, BGM request");
 // Navigate through the normal menu and saved 2D migration screen, not a direct 3D menu shortcut.
 await page.goto("http://127.0.0.1:8765/index.html");
 await page.locator("#EX-00-MENU-UI-BTN-WORLD").click();
 await page.waitForURL(/mock\/index\.html/);
 for(const destination of ["EX-01-WORLD-DETAIL","EX-01-CONTINENT-LIST","EX-01-CONTINENT-DETAIL","EX-01-STAGE-LIST","EX-01-STAGE-DETAIL","EX-01-MAP2D-EDIT"]){
  await page.locator('button').filter({hasText:"次へ: "}).first().waitFor();
  const edge=destination==="EX-01-WORLD-DETAIL"?"EX-01-WORLD-LIST-UI-BTN-OPEN":destination==="EX-01-CONTINENT-LIST"?"EX-01-WORLD-DETAIL-UI-BTN-CONTINENTS":destination==="EX-01-CONTINENT-DETAIL"?"EX-01-CONTINENT-LIST-UI-BTN-OPEN":destination==="EX-01-STAGE-LIST"?"EX-01-CONTINENT-DETAIL-UI-BTN-STAGES":destination==="EX-01-STAGE-DETAIL"?"EX-01-STAGE-LIST-UI-BTN-OPEN":"EX-01-STAGE-DETAIL-UI-BTN-MAP2D";
  await page.locator('[id="'+edge+'"]').click();
 }
 await page.waitForFunction(()=>document.querySelector("#EX-01-MAP2D-EDIT-UI-PNL-MIGRATED svg")?.querySelectorAll("rect").length===800,null,{timeout:30000});
 assert.equal(await page.locator("#EX-01-MAP2D-EDIT-UI-PNL-MIGRATED svg rect").count(),800);
 assert.match(await page.locator("#EX-01-MAP2D-EDIT-UI-PNL-MIGRATED p").textContent(),/800区画/);
 await page.locator("#EX-01-MAP2D-EDIT-UI-BTN-MIGRATED-3D").waitFor({state:"visible"});
 await page.waitForFunction(()=>!document.querySelector("#EX-01-MAP2D-EDIT-UI-BTN-MIGRATED-3D").disabled);
 await page.locator("#EX-01-MAP2D-EDIT-UI-BTN-MIGRATED-3D").click();
 await page.waitForURL(/walk3d-test\.html\?actor=dev2-inspection/);
 await page.waitForFunction(()=>document.querySelector("#viewport")?.dataset.grounded==="true",null,{timeout:60000});
 assert.equal(await page.locator("canvas").count(),1);
 assert.deepEqual(pageErrors,[]);
 console.log("E2E PASS: normal menu -> world -> continent -> stage -> migrated 2D -> real walk3d canvas");
 // Explicitly opt into the existing DEV2 inspection model, never the unresolved P245 identity.
 await page.goto("http://127.0.0.1:8765/prototype/data-driven/walk3d-test.html?actor=dev2-inspection");
 await page.waitForFunction(()=>document.querySelector("#viewport").dataset.motionId==="MOT-DEV2-R53-IDLE",null,{timeout:60000});
 assert.ok((await page.locator("#status").textContent()).includes("P245ではない"));
 const bodyLever=page.locator('[data-ui-master-id="UI-GAME-LEVER"]'), b=await bodyLever.boundingBox();
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2,b.y+b.height*.05);
 await page.waitForFunction(()=>document.querySelector("#viewport").dataset.motionId==="MOT-DEV2-R53-WALK",null,{timeout:20000});
 await page.mouse.up();
 await page.waitForFunction(()=>document.querySelector("#viewport").dataset.motionId==="MOT-DEV2-R53-IDLE",null,{timeout:20000});
 await page.locator('[data-ui-master-id="UI-GAME-ATTACK"]').click();
 await page.waitForFunction(()=>document.querySelector("#viewport").dataset.motionId==="MOT-DEV2-R53-SLASH-DOWN",null,{timeout:15000});
 assert.equal(await viewport.getAttribute("data-attack-implemented"),"true");
 assert.deepEqual(pageErrors,[]);
 console.log("E2E PASS: DEV2 inspection-only skinned GLB loaded, exact idle/walk/attack clips; not P245");
}finally{await browser.close()}
