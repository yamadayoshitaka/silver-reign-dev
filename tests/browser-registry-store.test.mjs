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
