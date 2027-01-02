import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const root=process.env.REGISTERED_BROWSER_ORIGIN??'http://127.0.0.1:8769',browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage({viewport:{width:393,height:873},deviceScaleFactor:1});
 await p.goto(root+'/mock30/?registeredFallTest=1#/ex-01-map2d-edit');await p.waitForSelector('.erindor-grid .tile');await p.locator('.erindor-grid .tile').nth(379).click();await p.getByRole('button',{name:'3Dプレビュー',exact:true}).click();
 const box=p.locator('[data-gameplay-ready="true"]');await box.waitFor({timeout:180000});
 const result=await box.evaluate(async node=>{
  let state;for(let i=0;i<150;i++){state=await node.__registeredShoreStep({x:0,z:0,dt:1/30});if(state.grounded&&state.clipName==='idle')break}
  let start={x:state.x,z:state.z},serials=[],contacts=0,blocked=0,steps=0,travel=0,metrics=[],dir=0;
  const dirs=[[0,1],[.707,.707],[-.707,.707],[1,0],[-1,0],[0,-1]];
  for(let i=0;i<1800;i++){
    const [x,z]=dirs[dir],prior=state;state=await node.__registeredShoreStep({x,z,speedMode:'horse',dt:1/30});steps++;
    const d=Math.hypot(state.x-prior.x,state.z-prior.z);travel+=d;
    if(d>1.2)throw Error('Actor teleported '+d);
    const serial=Number(node.dataset.detailRegionSerial);
    if(!serials.includes(serial)){
      serials.push(serial);
      metrics.push({serial,x:state.x,z:state.z,drawCalls:+node.dataset.drawCalls,triangles:+node.dataset.triangles,visibleRevision:node.dataset.detailRevision,actorRevision:node.dataset.revisionId});
    }
    if(+node.dataset.contactCount>0&&d<.1){contacts++;dir=(dir+1)%dirs.length}
    if(node.dataset.detailBoundary==='true'){blocked++;await new Promise(r=>setTimeout(r,30))}
    else if(d<.05&&i%8===0)dir=(dir+1)%dirs.length;
    if(i%50===0)await new Promise(r=>setTimeout(r,5));
    if(serial>=3&&contacts>0)break;
  }
  return {start,end:{x:state.x,z:state.z},travel,steps,serials,contacts,blocked,metrics,err:node.dataset.prefetchError,gameplay:node.dataset.gameplayError};
 });
 console.log('REGISTERED_LONG_STREAM_REGION_REAL_PASS',JSON.stringify(result));assert.ok(result.serials.length>=3&&result.travel>500,'Real movement must cross multiple registered streaming boundaries');assert.equal(result.err,'');assert.equal(result.gameplay,undefined);assert.ok(result.metrics.every(x=>x.visibleRevision===x.actorRevision));
}finally{await browser.close()}
