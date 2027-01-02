import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegisteredDetailStream,prefetchRegisteredSceneRegion,generateDetailInstances,validateRegisteredDetailOwnership} from '../src/core/registered-dev2-scene-plan.mjs';
const cells=Array.from({length:8},(_,sx)=>Array.from({length:4},(_,sz)=>({sx,sz,key:sx+','+sz,instanceId:'base-'+sx+'-'+sz}))).flat();
const plan={revisionId:'saved-1',focus:{x:15,z:15},geometry:{originX:0,originZ:0,sectorSizeMeters:10,columns:8,rows:4},cells,collider:{type:'heightfield',width:9,depth:5,cellSizeMeters:10,originX:0,originZ:0,heights:Array(45).fill(3)},policy:{detailRadiusMeters:20,maxVegetationInstances:100,maxRailInstances:100,roadClearanceMarginMeters:0},vegetation:[],roads:[],seaLevel:0};
const createRegion=(focus,revisionId=plan.revisionId)=>({focus,revisionId,colliderIndex:{revisionId,focus}});
const move=(stream,x,targetX,z=15)=>stream.authorize({x,z,targetX,targetZ:z,radius:.5});
test('prepare next saved detail, stop safely at boundary, swap actual payload once then release old',async()=>{
 const initial=createRegion(plan.focus),released=[],swaps=[],prepared=[];
 let complete;
 const stream=createRegisteredDetailStream({plan,initial,prefetchFraction:.5,lookaheadFraction:.25,
  prepare(next,ticket){prepared.push({next,ticket});return new Promise(resolve=>{complete=()=>resolve(createRegion(next.focus))})},
  swap:(next,previous)=>swaps.push([next,previous]),release:r=>released.push(r)});
 assert.equal(move(stream,15,23),initial.colliderIndex);
 assert.equal(move(stream,23,26),initial.colliderIndex);
 await Promise.resolve();assert.equal(prepared.length,1);assert.equal(prepared[0].next.revisionId,plan.revisionId);assert.equal(prepared[0].next.focus.x,31);assert.ok(prepared[0].ticket.cells.length);
 assert.equal(move(stream,31,33),null);assert.equal(swaps.length,0);assert.equal(released.length,0);
 complete();await stream.whenPrepared();
 const newIndex=move(stream,31,33);assert.notEqual(newIndex,initial.colliderIndex);assert.equal(newIndex.focus.x,31);
 assert.equal(swaps.length,1);assert.equal(released[0],initial);assert.equal(stream.getState().serial,1);
 assert.equal(move(stream,33,35),newIndex);stream.dispose();assert.equal(released.length,2);assert.equal(move(stream,35,36),null);
});
test('reject stale ready payload and keep previous saved collider until valid',async()=>{
 const initial=createRegion(plan.focus),released=[],statuses=[];
 const stream=createRegisteredDetailStream({plan,initial,prefetchFraction:.5,lookaheadFraction:.25,
  prepare:next=>createRegion(next.focus,'stale'),swap(){assert.fail('stale swap')},release:r=>released.push(r),onStatus:s=>statuses.push(s)});
 move(stream,23,26);await stream.whenPrepared();
 assert.equal(released.length,1);assert.equal(released[0].revisionId,'stale');assert.ok(statuses.some(x=>x.state==='error'));
 assert.equal(move(stream,24,25),initial.colliderIndex);assert.equal(move(stream,31,33),null);stream.dispose();
});
test('discard an in-flight region after the old viewport is disposed',async()=>{
 const initial=createRegion(plan.focus),released=[];let complete;
 const stream=createRegisteredDetailStream({plan,initial,prefetchFraction:.5,lookaheadFraction:.25,
  prepare:next=>new Promise(resolve=>{complete=()=>resolve(createRegion(next.focus))}),swap(){assert.fail('disposed swap')},release:r=>released.push(r)});
 move(stream,23,26);await Promise.resolve();stream.dispose();complete();await stream.whenPrepared();
 assert.equal(released.length,2);assert.equal(released[0],initial);assert.equal(move(stream,23,24),null);
});
test('reject holes even when another registered base is nearby',()=>{
 const hole={...plan,cells:plan.cells.filter(c=>c.key!=='2,1')};
 assert.throws(()=>prefetchRegisteredSceneRegion(hole,{x:25,z:15,radiusMeters:20}),/No saved collider/);
 assert.ok(prefetchRegisteredSceneRegion(hole,{x:15,z:15,radiusMeters:20}).cells.length);
 const stream=createRegisteredDetailStream({plan:hole,initial:createRegion(plan.focus),prefetchFraction:.5,lookaheadFraction:.25,
  prepare(){assert.fail('hole prefetch')},swap(){assert.fail('hole switch')},release(){}});
 assert.equal(move(stream,19,20),null);stream.dispose();
});
test('deterministic source instance IDs and transforms persist across overlapping windows',()=>{
 const recipe={renderProfile:'lowpoly_rock_instanced_v1',visualVariants:[{scale:1}]};
 const source={...plan,vegetation:[{id:'saved-rock',masterId:'registered-rock',recipe,cell:{...cells[9],baseId:'base-master'},count:50,region:[0,0,1,1],seed:12345,scale:1,rotation:0,slopeLimit:40,componentIndex:0}]};
 const snapshot=generateDetailInstances(source),moved=generateDetailInstances({...source,focus:{x:20,z:15}});
 const a=snapshot.entries.get('registered-rock').instances,b=moved.entries.get('registered-rock').instances,byId=new Map(a.map(x=>[x.childIndex,x]));
 assert.ok(b.length>0);for(const row of b)if(byId.has(row.childIndex))assert.deepEqual(row,byId.get(row.childIndex));
});

test('reject foreign owner and altered prefetch ticket before region payload reaches renderer',()=>{
 const registered={...plan,cells:plan.cells.map(c=>({...c,baseId:'base-master'}))};
 const ticket=prefetchRegisteredSceneRegion(registered,{...registered.focus,radiusMeters:registered.policy.detailRadiusMeters});
 const row={baseInstanceId:ticket.cells[0].instanceId,baseId:'base-master'},detail={entries:new Map([['object',{instances:[row]}]])};
 assert.equal(validateRegisteredDetailOwnership(registered,ticket,detail,new Map()).baseCount,ticket.cells.length);
 assert.throws(()=>validateRegisteredDetailOwnership(registered,{...ticket,cells:ticket.cells.slice(1)},detail,new Map()),/チケット不一致/);
 assert.throws(()=>validateRegisteredDetailOwnership(registered,ticket,{entries:new Map([['object',{instances:[{...row,baseInstanceId:'foreign'}]}]])},new Map()),/領域外の植生所有者/);
 assert.throws(()=>validateRegisteredDetailOwnership(registered,ticket,detail,new Map([['rail',[{...row,baseId:'foreign'}]]])),/領域外の街道柵所有者/);
});

test('saved vegetation coordinates respect nonzero continent origin and road exclusion',()=>{
 const shifted={...plan,geometry:{...plan.geometry,originX:100,originZ:200},collider:{...plan.collider,originX:100,originZ:200},focus:{x:115,z:215},vegetation:[{id:'saved-offset-rock',masterId:'registered-rock',recipe:{renderProfile:'lowpoly_rock_instanced_v1',visualVariants:[{scale:1}]},cell:{sx:1,sz:1,instanceId:'offset-cell',baseId:'base-master'},count:30,region:[0,0,1,1],seed:123,scale:1,rotation:0,slopeLimit:40,componentIndex:0}]};
 const first=generateDetailInstances(shifted).entries.get('registered-rock')?.instances??[];
 assert.ok(first.length>0);assert.ok(first.every(v=>v.x>=110&&v.x<=120&&v.z>=210&&v.z<=220));
 const excluded=generateDetailInstances({...shifted,roads:[{id:'saved-road',width:20,centerline:[{x:110,z:210},{x:120,z:220}]}]});
 assert.equal(excluded.count,0);
});

test('wide registered roads exclude vegetation even when their centerline is beyond detail radius',()=>{
 const recipe={renderProfile:'lowpoly_rock_instanced_v1',visualVariants:[{scale:1}]};
 const source={...plan,policy:{...plan.policy,detailRadiusMeters:5,roadClearanceMarginMeters:1},focus:{x:15,z:15},vegetation:[{id:'wide-road-rock',masterId:'registered-rock',recipe,cell:{sx:1,sz:1,instanceId:'base-1-1',baseId:'base-master'},count:100,region:[.4,.4,.6,.6],seed:3,scale:1,rotation:0,slopeLimit:40,componentIndex:0}]};
 assert.ok(generateDetailInstances(source).count>0);
 const road={id:'wide-road',width:50,centerline:[{x:35,z:0},{x:35,z:40}]};
 assert.equal(generateDetailInstances({...source,roads:[road]}).count,0);
});

test('registered vegetation slope limit uses physical metres on fine saved heightfields',()=>{
 const collider={type:'heightfield',width:81,depth:81,cellSizeMeters:.25,originX:0,originZ:0,heights:Array.from({length:81*81},(_,i)=>(i%81)*.25)};
 const source={...plan,collider,geometry:{...plan.geometry,sectorSizeMeters:10},focus:{x:15,z:15},vegetation:[{id:'slope-rock',masterId:'registered-rock',recipe:{renderProfile:'lowpoly_rock_instanced_v1',visualVariants:[{scale:1}]},cell:{sx:1,sz:1,instanceId:'base-1-1',baseId:'base-master'},count:30,region:[.4,.4,.6,.6],seed:9,scale:1,rotation:0,slopeLimit:40,componentIndex:0}]};
 assert.equal(generateDetailInstances(source).count,0);
 assert.ok(generateDetailInstances({...source,vegetation:source.vegetation.map(v=>({...v,slopeLimit:50}))}).count>0);
});
