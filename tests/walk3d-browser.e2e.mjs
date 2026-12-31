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
 let audioRequested=false;page.on("request",r=>{if(r.url().endsWith("/assets/migration/dev2-character-audio/forest.ogg"))audioRequested=true});
 await page.goto("http://127.0.0.1:8765/prototype/data-driven/walk3d-test.html");
 const viewport=page.locator("#viewport");
 await page.waitForFunction(()=>document.querySelector("#viewport").dataset.grounded==="true",null,{timeout:30000});
 assert.equal(await page.locator("canvas").count(),1);
 assert.equal(await page.locator("[data-ui-master-id]").count(),2);
 const prior=Number(await viewport.getAttribute("data-actor-z"));
 const lever=page.locator('[data-ui-master-id="UI-GAME-LEVER"]');
 const box=await lever.boundingBox();assert.ok(box);
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();await page.mouse.move(box.x+box.width/2,box.y+box.height*0.05);
 await page.waitForFunction(z=>Number(document.querySelector("#viewport").dataset.actorZ)<z-0.2,prior,{timeout:15000});
 await page.mouse.up();
 await page.waitForTimeout(300);
 assert.equal(await viewport.getAttribute("data-grounded"),"true");
 const stopped=Number(await viewport.getAttribute("data-actor-z"));await page.waitForTimeout(350);
 assert.ok(Math.abs(Number(await viewport.getAttribute("data-actor-z"))-stopped)<0.01);
 await page.locator('[data-ui-master-id="UI-GAME-ATTACK"]').click();
 await page.waitForFunction(()=>document.querySelector("#viewport").dataset.attackEvent==="received");
 assert.ok(audioRequested,"expected original continent BGM request after user gesture");
 assert.deepEqual(pageErrors,[]);
 console.log("E2E PASS: real WebGL canvas, source terrain, lever walk/stop, attack event, BGM request");
}finally{await browser.close()}
