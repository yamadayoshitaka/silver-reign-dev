import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const internal=read('design/internal/screen-master.json');
const screens=read('design/screens.json').screens;
const layouts=read('design/screen-layouts.json').screens;
const nav=read('design/navigation.json').edges;
const arch=read('design/internal/data-driven-architecture.json');
test('all 28 external screens have unique internal screen IDs and layout contracts',()=>{
 assert.equal(screens.length,28);assert.equal(internal.screens.length,28);
 assert.equal(new Set(internal.screens.map(s=>s.internalId)).size,28);
 assert.deepEqual(new Set(internal.screens.map(s=>s.externalScreenId)),new Set(screens.map(s=>s.id)));
 for(const s of internal.screens){const l=layouts.find(x=>x.screenId===s.externalScreenId);assert.ok(l,s.externalScreenId);assert.equal(s.layout.layoutId,l.layoutId);assert.equal(s.layout.sections.length,l.sections.length);assert.ok(s.layout.sections.every(x=>x.sectionId));assert.equal(s.layout.presentation.breakpoints.length,3);assert.equal(s.validation.rules.length,3);assert.ok(s.navigation.back.targetScreenId);}
});
test('all declared internal navigation targets resolve',()=>{
 const ids=new Set(screens.map(s=>s.id));for(const s of internal.screens){assert.ok(ids.has(s.navigation.back.targetScreenId));for(const e of s.navigation.outgoing)assert.ok(ids.has(e.toScreenId));for(const e of s.events)if(e.nextScreenId)assert.ok(ids.has(e.nextScreenId));}
 for(const e of nav){assert.ok(ids.has(e.from));assert.ok(ids.has(e.to));}
});
test('program module paths and design inventory references are present',()=>{
 const inventory=read('design/internal/asset-inventory.json');const paths=new Set(inventory.records.filter(x=>x.exists).map(x=>x.path));
 for(const p of arch.existingPrograms){assert.ok(paths.has(p.path),p.path);assert.ok(p.programId);}
 assert.ok(paths.has('design/internal/screen-master.json'));
 assert.ok(paths.has('design/internal/data-driven-architecture.json'));
});

const catalog=read('design/function-spec-catalog.json');
test('all provisional and unresolved function mappings are fail-closed',()=>{
 const byScreen=new Map(catalog.items.map(x=>[x.screenId,new Set(x.functionContracts.map(y=>y.functionId))]));
 let unresolved=0;
 for(const screen of internal.screens){
  assert.ok(byScreen.has(screen.externalScreenId));
  for(const fn of screen.functions){
   const verified=fn.catalogMappingStatus==='semantic-verified';
   if(!verified){
    unresolved++;
    assert.notEqual(fn.status,'executable',fn.externalFunctionId);
    assert.equal(fn.programId,null,fn.externalFunctionId);
   }else{
    assert.ok(byScreen.get(screen.externalScreenId).has(fn.catalogFunctionId));
   }
  }
 }
 assert.equal(unresolved,77);
 assert.equal(internal.retiredFunctionIds.items.length,19);
 const active=new Set(internal.screens.flatMap(s=>s.functions.map(f=>f.externalFunctionId)));
 const retired=new Set(internal.retiredFunctionIds.items.map(x=>x.id));
 assert.equal(retired.size,19);
 for(const id of retired) assert.ok(!active.has(id),id);
 assert.equal(catalog.internalFunctionReconciliation.retiredPlaceholderCount,19);
});
test('navigation event references are internally consistent and do not imply deployment',()=>{
 const ids=new Set(internal.screens.map(x=>x.externalScreenId));
 for(const screen of internal.screens){
  const seen=new Set();
  for(const event of screen.events){
   assert.ok(event.uiId && event.eventId && event.handlerId);
   assert.ok(!seen.has(event.eventBindingId));
   seen.add(event.eventBindingId);
   if(event.nextScreenId) assert.ok(ids.has(event.nextScreenId),event.nextScreenId);
  }
 }
});

test('retired IDs are absent from active binding policies and active function audits',()=>{
 const retired=new Set(internal.retiredFunctionIds.items.map(x=>x.id));
 for(const screen of internal.screens){
  for(const id of screen.functionBindingPolicy?.unboundFunctionIds??[]) assert.ok(!retired.has(id),id);
  for(const item of screen.functionContractAudit??[]) assert.ok(!retired.has(item.internalFunctionId),item.internalFunctionId);
 }
});

test('external function IDs are unique, declared, and never equal to retired placeholders',()=>{
 const retired=new Set(internal.retiredFunctionIds.items.map(x=>x.id));
 const allContracts=catalog.items.flatMap(x=>x.functionContracts.map(c=>({screenId:x.screenId,...c})));
 const externalIds=allContracts.map(x=>x.functionId);
 assert.equal(new Set(externalIds).size,externalIds.length);
 assert.equal(externalIds.length,87);
 assert.equal(internal.screens.reduce((n,x)=>n+x.functions.length,0),77);
 for(const c of allContracts){assert.ok(c.screenId && c.operation && c.specId);assert.ok(!retired.has(c.functionId));}
 for(const screen of internal.screens){
  const local=new Set(allContracts.filter(c=>c.screenId===screen.externalScreenId).map(c=>c.functionId));
  for(const fn of screen.functions){
   assert.ok(local.has(fn.catalogFunctionId),fn.externalFunctionId);
   assert.ok(!retired.has(fn.externalFunctionId));
   assert.equal(fn.programId,null);
  }
 }
 assert.equal(internal.verification.functionCatalogCrosswalk.totalInternalFunctions,77);
 assert.equal(internal.verification.functionCatalogCrosswalk.retiredCount,19);
});

test('retired placeholders are referenced only in historical audit or tombstone records',()=>{
 const retired=new Set(internal.retiredFunctionIds.items.map(x=>x.id));
 const historicalKeys=new Set(['retiredFunctionIds','historicalUnmapped','issues']);
 const walk=(value,path=[],historical=false)=>{
  if(Array.isArray(value)){value.forEach((item,i)=>walk(item,[...path,String(i)],historical));return;}
  if(value&&typeof value==='object'){
   for(const [key,item] of Object.entries(value))walk(item,[...path,key],historical||historicalKeys.has(key));
   return;
  }
  if(typeof value==='string'&&!historical){
   for(const id of retired) assert.ok(!value.includes(id),path.join('.')+' references '+id);
  }
 };
 walk(internal);
});

test('per-screen active function counts and unbound references are reconciled',()=>{
 for(const screen of internal.screens){
  assert.equal(screen.functionBindingPolicy.functionCount,screen.functions.length,screen.externalScreenId);
  const ids=new Set(screen.functions.map(x=>x.externalFunctionId));
  assert.equal(ids.size,screen.functions.length);
  for(const id of screen.functionBindingPolicy.unboundFunctionIds) assert.ok(ids.has(id),id);
 }
});

test('87 operation-semantic function IDs are unique and 77 internal aliases resolve',()=>{
 const byId=new Map();
 const semanticIds=new Set();
 for(const item of catalog.items)for(const c of item.functionContracts){
  assert.ok(c.semanticFunctionId.startsWith(item.screenId+'-FUNC-'));
  assert.ok(c.operation);
  assert.ok(!semanticIds.has(c.semanticFunctionId),c.semanticFunctionId);
  semanticIds.add(c.semanticFunctionId);
  byId.set(c.functionId,c);
 }
 assert.equal(semanticIds.size,87);
 let count=0;
 for(const screen of internal.screens)for(const fn of screen.functions){
  const c=byId.get(fn.catalogFunctionId);
  assert.ok(c,fn.catalogFunctionId);
  assert.equal(fn.semanticFunctionId,c.semanticFunctionId);
  assert.equal(fn.semanticOperation,c.operation);
  assert.equal(fn.externalFunctionId,fn.semanticFunctionId);
  assert.ok(fn.legacyInternalFunctionId.endsWith('-FN-'+fn.legacyInternalFunctionId.split('-FN-').at(-1)));
  assert.equal(fn.handlerId,'INT-HANDLER-'+fn.semanticFunctionId);
  assert.equal(fn.programId,null);
  count++;
 }
 assert.equal(count,77);
});

test('canonical function IDs and per-screen binding policies use semantic IDs only',()=>{
 for(const screen of internal.screens){
  const ids=new Set(screen.functions.map(x=>x.semanticFunctionId));
  assert.equal(ids.size,screen.functions.length);
  for(const id of screen.functionBindingPolicy.unboundFunctionIds)assert.ok(ids.has(id),id);
  for(const audit of screen.functionContractAudit){
   assert.ok(ids.has(audit.internalFunctionId),audit.internalFunctionId);
   assert.equal(audit.verification,'semantic-catalog-operation-linked-not-runtime');
  }
 }
});

test('27 navigation events distinguish exact declared function linkage from route-only navigation',()=>{
 let linked=0,routeOnly=0;
 for(const screen of internal.screens){
  const functions=new Map(screen.functions.map(fn=>[fn.externalFunctionId,fn]));
  for(const event of screen.events){
   assert.ok(event.functionBindingStatus && event.executionGate);
   if(event.functionId){
    const fn=functions.get(event.functionId);
    assert.ok(fn,event.functionId);
    assert.equal(fn.semanticOperation,screen.externalScreenId+'-ACT-'+event.transitionId.split('-NAV-').at(-1));
    assert.equal(fn.programId,null);
    linked++;
   }else{
    assert.equal(event.functionBindingStatus,'navigation-route-only-no-invented-business-function');
    assert.equal(event.programId,'PRG-SCREEN-REGISTRY');
    routeOnly++;
   }
  }
 }
 assert.equal(linked,1);
 assert.equal(routeOnly,26);
 assert.equal(internal.verification.eventFunctionMapping.runtimeVerified,0);
});

test('architecture reconciliation matches active, retired and event design records',()=>{
 const r=arch.eventExecutionContract.reconciliation;
 const active=internal.screens.flatMap(s=>s.functions);
 const events=internal.screens.flatMap(s=>s.events);
 const contracts=catalog.items.flatMap(x=>x.functionContracts);
 assert.equal(r.externalCount,contracts.length);
 assert.equal(r.activeInternalCount,active.length);
 assert.equal(r.retiredLegacyCount,internal.retiredFunctionIds.items.length);
 assert.equal(r.unmappedActiveCount,0);
 assert.equal(arch.eventExecutionContract.designCoverage.navigationEvents,events.length);
 assert.equal(arch.eventExecutionContract.designCoverage.declaredFunctionLinkedNavigationEvents,events.filter(x=>x.functionId).length);
 assert.equal(arch.eventExecutionContract.designCoverage.routeOnlyNavigationEvents,events.filter(x=>!x.functionId).length);
 assert.equal(arch.eventExecutionContract.designCoverage.verifiedBusinessProgramBindings,0);
 assert.equal(arch.eventExecutionContract.runtimeImplementation,'not-implemented-awaiting-mock-review-and-design-approval');
});

test('all 28 layout function references are canonical and retired IDs are absent',()=>{
 const retired=new Set(internal.retiredFunctionIds.items.map(x=>x.id));
 let count=0;
 for(const layout of layouts){
  const screen=internal.screens.find(s=>s.externalScreenId===layout.screenId);
  assert.ok(screen,layout.screenId);
  const canonical=new Set(screen.functions.map(fn=>fn.semanticFunctionId));
  assert.deepEqual(new Set(layout.functionIds),canonical,layout.screenId);
  for(const id of layout.functionIds)assert.ok(!retired.has(id),id);
  count+=layout.functionIds.length;
 }
 assert.equal(count,77);
});
