// Imported into the actual registered GLB browser test; there is no fixture fallback.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url)));
const overlay=read('design/ui-atomic-masters.json');
const view=read('design/registered-gameplay-view-masters.json');
const visibleIds=[...overlay.compositions.find(c=>c.id===overlay.placements.test.compositionId).componentIds,...view.controls.filter(c=>c.type!=='right-swipe').map(c=>c.id)];
const ready='[data-gameplay-ready="true"]';
const position=box=>box.evaluate(e=>[+e.dataset.actorX,+e.dataset.actorZ]);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
async function verifyLayout(page,box){
 const records=await box.evaluate((host,ids)=>{
  const r=host.getBoundingClientRect();
  return ids.map(id=>{
   const matches=[...host.querySelectorAll('[data-ui-master-id]')].filter(node=>node.dataset.uiMasterId===id);
   if(matches.length!==1)return {id,count:matches.length};
   const node=matches[0],b=node.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
   const hitStack=document.elementsFromPoint(b.x+b.width/2,b.y+b.height/2).slice(0,5).map(e=>({tag:e.tagName,id:e.id,classes:e.getAttribute('class')??'',uiId:e.dataset?.uiMasterId??'',text:e.tagName==='BUTTON'?e.textContent?.slice(0,50):'',zIndex:getComputedStyle(e).zIndex,pointerEvents:getComputedStyle(e).pointerEvents}));
   const footer=host.closest('.layout')?.querySelector('.region:last-child>.actions'),f=footer?.getBoundingClientRect();
   const footerRect=f?{x:f.x,y:f.y,width:f.width,height:f.height}:null;
   return {id,count:1,x:b.x,y:b.y,width:b.width,height:b.height,hostX:r.x,hostY:r.y,hostW:r.width,hostH:r.height,hit:node===hit||node.contains(hit),hitStack,footerRect};
  });
 },visibleIds);
 for(const r of records){
  assert.equal(r.count,1,'registered control count '+r.id);
  assert.ok(r.width>0&&r.height>0,'visible control '+r.id);
  assert.ok(r.x>=r.hostX-1&&r.x+r.width<=r.hostX+r.hostW+1&&r.y>=r.hostY-1&&r.y+r.height<=r.hostY+r.hostH+1,'HUD outside real viewport: '+JSON.stringify(r));
  assert.ok(r.hit,'HUD obscured at control center: '+JSON.stringify(r));
  if(r.footerRect){const f=r.footerRect;assert.ok(r.x+r.width<=f.x||r.x>=f.x+f.width||r.y+r.height<=f.y+1||r.y>=f.y+f.height,'HUD overlaps development navigation bar: '+JSON.stringify(r));}
 }
 const lever=records.find(r=>r.id==='UI-GAME-LEVER'),attack=records.find(r=>r.id==='UI-GAME-ATTACK'),dive=records.find(r=>r.id==='UI-GAME-DIVE');
 assert.ok(lever.x+lever.width<=lever.hostX+lever.hostW/2+1,'lever must stay left');
 assert.ok(attack.x>=attack.hostX+attack.hostW/2-1,'attack must stay right');
 assert.ok(dive.y+dive.height<=attack.y+1,'dive and attack overlap');
 assert.equal(await box.locator('.gameplay-overlay').getAttribute('data-placement-id'),overlay.placements.test.id);
}
export async function verifyRegisteredGameplayHud(page,box){
 const original=page.viewportSize();
 const prodKeys=[overlay.placements.production.storageKey,view.profiles.production.storageKey];
 const readProd=()=>page.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),prodKeys);
 const beforeProd=await readProd();
 const client=await page.context().newCDPSession(page);
 let down=false;
 const touch=async(type,points=[])=>{await client.send('Input.dispatchTouchEvent',{type,touchPoints:points})};
 const begin=async(direction)=>{
  const b=await box.locator('[data-ui-master-id="UI-GAME-LEVER"]').boundingBox();
  assert.ok(b);
  const x=b.x+b.width/2,y=b.y+b.height/2;
  await touch('touchStart',[{x,y,id:1}]);down=true;
  const start=await position(box);
  await touch('touchMove',[{x,y:y+direction*b.height*.46,id:1}]);
  await page.waitForFunction(s=>{const e=document.querySelector('[data-gameplay-ready="true"]');return e&&Math.hypot(+e.dataset.actorX-s[0],+e.dataset.actorZ-s[1])>.03},start,{timeout:20000});
 };
 const end=async(type)=>{if(down){await touch(type);down=false}};
 const stopped=async()=>{
  await page.waitForFunction(selector=>document.querySelector(selector)?.dataset.actorMoving==='false',ready,{timeout:20000});
  const a=await position(box);await page.waitForTimeout(350);const b=await position(box);
  assert.ok(distance(a,b)<.015,'actor moved after releasing/cancelling HUD: '+distance(a,b));
 };
 try{
  await page.setViewportSize({width:320,height:568});
  await page.waitForTimeout(200);await verifyLayout(page,box);
  await begin(-1);await end('touchEnd');await stopped();
  await begin(1);
  // Rotate while the actual pointer is held; runtime must release before using new geometry.
  await page.setViewportSize({width:568,height:320});
  await stopped();await end('touchCancel');
  await page.waitForTimeout(150);await verifyLayout(page,box);
  await begin(-1);await end('touchCancel');await stopped();
  assert.deepEqual(await readProd(),beforeProd,'test HUD leaked settings into production storage');
  console.log('REGISTERED_GAMEPLAY_HUD_PASS',JSON.stringify({portrait:[320,568],landscape:[568,320],ids:visibleIds}));
 }finally{
  await end('touchCancel').catch(()=>{});
  await client.detach();
  if(original)await page.setViewportSize(original);
 }
}
