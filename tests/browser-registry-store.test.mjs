import test from "node:test";import assert from "node:assert/strict";import {readFile} from "node:fs/promises";
import {createBrowserRegistryStore} from "../src/ui/browser-registry-store.mjs";
test("browser CRUD persists across independent adapter instances",async()=>{const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};const a=createBrowserRegistryStore({storage});await a.apply({type:"create",record:{id:"A",kind:"material",references:[]}});const b=createBrowserRegistryStore({storage});assert.equal((await b.apply({type:"read",id:"A"})).version,1);await b.apply({type:"update",id:"A",expectedVersion:1,patch:{name:"Stone"}});assert.equal((await a.apply({type:"read",id:"A"})).name,"Stone");await assert.rejects(a.apply({type:"update",id:"A",expectedVersion:1,patch:{name:"stale"}}),/A/);});
test("browser registry page loads actual generic management and storage modules",async()=>{const html=await readFile(new URL("../prototype/data-driven/registry.html",import.meta.url),"utf8");assert.match(html,/browser-registry-store\.mjs/);assert.match(html,/registry-management-page\.mjs/);assert.match(html,/localStorage/);assert.doesNotMatch(html,/demo-data\.json/);});

test("failed persistent write does not report success or mutate prior snapshot",async()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>{if(v.includes('"id":"B"'))throw Error("quota");values.set(k,v)}};
 const store=createBrowserRegistryStore({storage});
 await store.apply({type:"create",record:{id:"A",kind:"material",references:[]}});
 await assert.rejects(store.apply({type:"create",record:{id:"B",kind:"material",references:[]}}),/quota/);
 assert.deepEqual((await store.read()).records.map(r=>r.id),["A"]);
});
test("invalid storage key fails closed",()=>assert.throws(()=>createBrowserRegistryStore({storage:{getItem(){},setItem(){}},key:""}),/nonempty key/));

test("shared mutation export is an explicit unapplied local draft",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const store=createBrowserRegistryStore({storage,key:"shared-draft"});
 await store.apply({type:"create",record:{id:"MAT-1",kind:"material",references:[]}});
 const exported=JSON.parse(await store.exportSharedOperations());
 assert.equal(exported.applied,false);assert.equal(exported.source,"browser-local-draft");
 assert.deepEqual(exported.operations.map(x=>x.type),["create"]);
 await store.importSnapshot(await store.exportSnapshot());
 assert.equal(JSON.parse(await store.exportSharedOperations()).operations.length,1);
});
test("failed shared operation journal write rolls back local registry",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(k.endsWith("-pending-shared-operations"))throw Error("quota");data.set(k,v)},removeItem:k=>data.delete(k)};
 const store=createBrowserRegistryStore({storage,key:"rollback"});
 await assert.rejects(store.apply({type:"create",record:{id:"MAT-1",kind:"material",references:[]}}),/quota/);
 assert.deepEqual((await store.read()).records,[]);
});

test("corrupted shared operation journal fails closed without changing registry",async()=>{
 const data=new Map([["corrupt-pending-shared-operations",JSON.stringify([{type:"unknown"}])]]);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"corrupt"});
 await assert.rejects(store.apply({type:"create",record:{id:"A",kind:"material",references:[]}}),/invalid pending shared operations/);
 assert.equal(data.has("corrupt"),false);
});
test("bounded shared operation journal rejects overflow before local write",async()=>{
 const data=new Map([["bounded-pending-shared-operations",JSON.stringify(Array.from({length:1000},()=>({type:"create"})))]]);
 const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"bounded"});
 await assert.rejects(store.apply({type:"create",record:{id:"A",kind:"material",references:[]}}),/journal limit reached/);
 assert.equal(data.has("bounded"),false);
});

test("concurrent local registry change is rejected before overwriting state",async()=>{
 const data=new Map();let reads=0;
 const storage={getItem(k){if(k==="race"&&++reads===2)data.set(k,JSON.stringify({records:[{id:"OTHER",version:1,references:[]}],tombstones:[]}));return data.get(k)??null},setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"race"});
 await assert.rejects(store.apply({type:"create",record:{id:"A",kind:"material",references:[]}}),/REGISTRY_CONFLICT/);
 assert.deepEqual(JSON.parse(data.get("race")).records.map(x=>x.id),["OTHER"]);
});

test("shared operation journal can only be acknowledged with an exact applied batch",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"ack",verifyRemoteReceipt:async()=>true});
 await store.apply({type:"create",record:{id:"A",kind:"material",references:[]}});
 const draft=JSON.parse(await store.exportSharedOperations());
 const remoteReceipt={repository:"yamadayoshitaka/silver-reign-dev",branch:"dev-walk3d",commitSha:"a".repeat(40),applied:true};
 await assert.rejects(store.acknowledgeSharedOperations({expectedOperations:draft.operations}),/remote receipt required/);
 await assert.rejects(store.acknowledgeSharedOperations({expectedOperations:[],remoteReceipt}),/REGISTRY_CONFLICT/);
 assert.equal(JSON.parse(await store.exportSharedOperations()).operations.length,1);
 assert.deepEqual(await store.acknowledgeSharedOperations({expectedOperations:draft.operations,remoteReceipt}),{acknowledged:1});
 assert.equal(JSON.parse(await store.exportSharedOperations()).operations.length,0);
 assert.equal((await store.read()).records[0].id,"A");
});

test("shared acknowledgement rejects production branch and unverified receipt",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"receipt"});
 await store.apply({type:"create",record:{id:"A",kind:"material",references:[]}});
 const operations=JSON.parse(await store.exportSharedOperations()).operations;
 await assert.rejects(store.acknowledgeSharedOperations({expectedOperations:operations,remoteReceipt:{repository:"yamadayoshitaka/silver-reign-dev",branch:"main",commitSha:"a".repeat(40),applied:true}}),/remote receipt required/);
 assert.equal(JSON.parse(await store.exportSharedOperations()).operations.length,1);
});

test("shared create export can attach explicit inventory metadata without modifying local draft",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"metadata"});
 await store.apply({type:"create",record:{id:"MAT-2",kind:"material",references:[]}});
 const metadata={path:"assets/materials/MAT-2.json",repository:"yamadayoshitaka/silver-reign-dev",dependencies:[],dependents:[],externalDesignIds:[]};
 const request=JSON.parse(await store.exportSharedOperations({assetMetadata:{"MAT-2":metadata},confirmRemoteCommit:true}));
 assert.equal(request.confirmRemoteCommit,true);assert.equal(request.operations[0].record.assetId,"MAT-2");assert.equal(request.operations[0].record.path,metadata.path);assert.equal(request.operations[0].record.exists,false);
 assert.equal(JSON.parse(await store.exportSharedOperations()).operations[0].record.assetId,undefined);
 await assert.rejects(store.exportSharedOperations({assetMetadata:{"MAT-2":{...metadata,repository:"other/repo"}}}),/SHARED_DRAFT_ASSET_METADATA_REQUIRED/);
});

test("shared asset metadata rejects identity override, path traversal and malformed dependency IDs",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"metadata-guards"});
 await store.apply({type:"create",record:{id:"MAT-3",kind:"material",references:[]}});
 const base={path:"assets/MAT-3.json",repository:"yamadayoshitaka/silver-reign-dev",dependencies:[],dependents:[],externalDesignIds:[]};
 for(const patch of [{id:"OVERRIDE"},{path:"../outside.json"},{path:"/absolute.json"},{dependencies:[null]},{kind:"malicious"}]){
  await assert.rejects(store.exportSharedOperations({assetMetadata:{"MAT-3":{...base,...patch}}}),/SHARED_DRAFT_ASSET_METADATA_REQUIRED/);
 }
 assert.equal(JSON.parse(await store.exportSharedOperations({assetMetadata:{"MAT-3":base}})).operations[0].record.kind,"material");
});

test("shared receipt refuses fabricated commit without remote verifier",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"unverified"});
 await store.apply({type:"create",record:{id:"A",kind:"material",references:[]}});
 const operations=JSON.parse(await store.exportSharedOperations()).operations;
 const remoteReceipt={repository:"yamadayoshitaka/silver-reign-dev",branch:"dev-walk3d",commitSha:"a".repeat(40),applied:true};
 await assert.rejects(store.acknowledgeSharedOperations({expectedOperations:operations,remoteReceipt}),/REGISTRY_REMOTE_UNVERIFIED/);
 assert.equal(JSON.parse(await store.exportSharedOperations()).operations.length,1);
});
test("shared receipt refuses remote verification failure without clearing pending journal",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"reject",verifyRemoteReceipt:async()=>false});
 await store.apply({type:"create",record:{id:"A",kind:"material",references:[]}});
 const operations=JSON.parse(await store.exportSharedOperations()).operations;
 await assert.rejects(store.acknowledgeSharedOperations({expectedOperations:operations,remoteReceipt:{repository:"yamadayoshitaka/silver-reign-dev",branch:"dev-walk3d",commitSha:"b".repeat(40),applied:true}}),/REGISTRY_REMOTE_UNVERIFIED/);
 assert.equal(JSON.parse(await store.exportSharedOperations()).operations.length,1);
});

test("remote receipt rejects unreachable commit without clearing local changes",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage,key:"remote-unreachable",verifyRemoteReceipt:async()=>false});
 await store.apply({type:"create",record:{id:"A",kind:"material",references:[]}});
 const expectedOperations=await store.readPendingSharedOperations();
 await assert.rejects(store.acknowledgeSharedOperations({expectedOperations,remoteReceipt:{repository:"yamadayoshitaka/silver-reign-dev",branch:"dev-walk3d",commitSha:"a".repeat(40),applied:true}}),/REGISTRY_REMOTE_UNVERIFIED/);
 assert.equal((await store.readPendingSharedOperations()).length,1);
});

test("remote receipt never clears a newer local journal created during async verification",async()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},key="pending-race";
 let finish;
 const a=createBrowserRegistryStore({storage,key,verifyRemoteReceipt:()=>new Promise(resolve=>{finish=resolve})});
 const b=createBrowserRegistryStore({storage,key});
 await a.apply({type:"create",record:{id:"A",references:[]}});
 const expectedOperations=await a.readPendingSharedOperations();
 const pending=a.acknowledgeSharedOperations({expectedOperations,remoteReceipt:{repository:"yamadayoshitaka/silver-reign-dev",branch:"dev-walk3d",commitSha:"a".repeat(40),applied:true}});
 await b.apply({type:"create",record:{id:"B",references:[]}});
 finish(true);
 await assert.rejects(pending,/REGISTRY_CONFLICT/);
 assert.deepEqual((await a.readPendingSharedOperations()).map(op=>op.record.id),["A","B"]);
});
