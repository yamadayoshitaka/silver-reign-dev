import test from "node:test";import assert from "node:assert/strict";
import {exportRegistrySnapshot,importRegistrySnapshot} from "../src/ui/registry-transfer.mjs";
import {createBrowserRegistryStore} from "../src/ui/browser-registry-store.mjs";
test("portable registry snapshot roundtrips and rejects broken references",()=>{
 const state={records:[{id:"A",kind:"material",version:1,references:[]}],tombstones:[]};
 assert.deepEqual(importRegistrySnapshot(exportRegistrySnapshot(state)),state);
 const invalid=JSON.parse(exportRegistrySnapshot(state));invalid.registry.records[0].references=["MISSING"];
 assert.throws(()=>importRegistrySnapshot(JSON.stringify(invalid)),/broken registry reference/);
});
test("invalid browser import cannot overwrite existing registry",async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const store=createBrowserRegistryStore({storage});await store.apply({type:"create",record:{id:"A",kind:"material",references:[]}});
 const exported=await store.exportSnapshot();await assert.rejects(store.importSnapshot('{"format":"unknown"}'),/unsupported/);
 assert.equal(await store.exportSnapshot(),exported);
 await store.importSnapshot(exported);assert.equal((await store.read()).records[0].id,"A");
});

test("rejects malformed reference collections and duplicate IDs before import",()=>{
 const state={records:[{id:"A",version:1,references:[]}],tombstones:[]};
 const malformed={format:"silver-reign-registry",schemaVersion:1,registry:structuredClone(state)};
 malformed.registry.records[0].references="A";assert.throws(()=>importRegistrySnapshot(JSON.stringify(malformed)),/invalid references/);
 malformed.registry.records[0].references=[];malformed.registry.records.push({...state.records[0]});
 assert.throws(()=>importRegistrySnapshot(JSON.stringify(malformed)),/invalid registry record/);
});
