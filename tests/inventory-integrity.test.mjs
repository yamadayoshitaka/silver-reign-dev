import test from "node:test";import assert from "node:assert/strict";
import {validateInventory,reverseDependencies,impactedAssets,assertAssetDeletable,mutateInventory,reconcileInventoryReferences,impactedByPaths,previewInventoryMutation,mutateInventoryBatch,selectImpactedTests,assertActiveReferenceIntegrity,InventoryError} from "../src/core/inventory-integrity.mjs";
const record=(assetId,dependencies=[])=>({assetId,kind:"json",repository:"example/repo",path:assetId+".json",exists:false,dependencies,dependents:[],externalDesignIds:[],lifecycleStatus:"draft"});
test("valid records and reverse dependency",()=>{const data={schemaVersion:1,records:[record("a"),record("b",[{targetId:"a",relation:"uses",required:true}])]};assert.equal(validateInventory(data).recordCount,2);assert.deepEqual(reverseDependencies(data,"a"),["b"])});
test("reject missing reference",()=>assert.throws(()=>validateInventory({schemaVersion:1,records:[record("b",[{targetId:"a",relation:"uses",required:true}])]}),{code:"INVENTORY_MISSING_REFERENCE"}));
test("reject duplicate ID",()=>assert.throws(()=>validateInventory({schemaVersion:1,records:[record("a"),record("a")]}),{code:"INVENTORY_DUPLICATE"}));
test("reject unverified existing file",()=>assert.throws(()=>validateInventory({schemaVersion:1,records:[{...record("a"),exists:true}]}),{code:"INVENTORY_UNVERIFIED"}));
test("reject path traversal",()=>assert.throws(()=>validateInventory({schemaVersion:1,records:[{...record("a"),path:"../secret"}]}),{code:"INVENTORY_SCHEMA"}));

test("transitive impact closure follows registered dependencies exactly once, including cycles",()=>{
 const data={schemaVersion:1,records:[record("a"),record("b",[{targetId:"a",relation:"uses",required:true}]),record("c",[{targetId:"b",relation:"uses",required:true}]),record("d")]};
 assert.deepEqual(impactedAssets(data,"a"),["a","b","c"]);
 assert.deepEqual(impactedAssets(data,"d"),["d"]);
 assert.throws(()=>impactedAssets(data,"missing"),{code:"INVENTORY_MISSING_REFERENCE"});
});
test("deletion rejects active transitive dependents, permits unreferenced assets",()=>{
 const sha="0".repeat(40),active=(id,deps=[])=>({...record(id,deps),exists:true,blobSha:sha,lifecycleStatus:"active"});
 const data={schemaVersion:1,records:[active("a"),active("b",[{targetId:"a",relation:"uses",required:true}]),active("c",[{targetId:"b",relation:"uses",required:true}]),active("d")]};
 assert.throws(()=>assertAssetDeletable(data,"a"),{code:"INVENTORY_DELETE_PROTECTED"});
 assert.deepEqual(assertAssetDeletable(data,"d"),{assetId:"d",impacted:["d"]});
 data.records[1].exists=false;data.records[2].exists=false;
 assert.deepEqual(assertAssetDeletable(data,"a").impacted,["a","b","c"]);
});

test("immutable registry CRUD validates references, revisions, and guarded deletion",()=>{
 const original={schemaVersion:1,records:[{...record("a"),version:1}]};
 const created=mutateInventory(original,"create",{...record("b",[{targetId:"a",relation:"uses",required:true}]),version:1});
 assert.equal(original.records.length,1);
 assert.equal(created.records.length,2);
 assert.throws(()=>mutateInventory(created,"create",record("a")),{code:"INVENTORY_DUPLICATE"});
 assert.throws(()=>mutateInventory(original,"create",record("c",[{targetId:"unknown",relation:"uses",required:true}])) ,{code:"INVENTORY_MISSING_REFERENCE"});
 const active={...created,records:created.records.map(x=>({...x,exists:true,blobSha:"0".repeat(40),lifecycleStatus:"active"}))};
 assert.throws(()=>mutateInventory(active,"delete","a"),{code:"INVENTORY_DELETE_PROTECTED"});
 const updated=mutateInventory(created,"update",{...created.records[1],path:"new-b.json"});
 assert.equal(updated.records[1].version,2);
 assert.equal(created.records[1].path,"b.json");
 assert.throws(()=>mutateInventory(updated,"update",created.records[1]),{code:"INVENTORY_REVISION_CONFLICT"});
 const deleted=mutateInventory(updated,"delete","b");
 assert.equal(deleted.records[1].lifecycleStatus,"deleted");
 assert.equal(updated.records[1].lifecycleStatus,"draft");
});

test("reference reconciliation creates exact reciprocal edges without mutating input",()=>{
 const original={schemaVersion:1,records:[record("a"),record("b",[{targetId:"a",relation:"uses",required:true}]),record("c",[{targetId:"a",relation:"uses",required:true}])]};
 const result=reconcileInventoryReferences(original);
 assert.deepEqual(result.records[0].dependents,[{targetId:"b",relation:"uses",required:true},{targetId:"c",relation:"uses",required:true}]);
 assert.deepEqual(original.records[0].dependents,[]);
 assert.deepEqual(reconcileInventoryReferences(result),result);
});

test("CRUD automatically maintains reciprocal reference graph on create and update",()=>{
 const original={schemaVersion:1,records:[{...record("a"),version:1},{...record("b"),version:1}]};
 const created=mutateInventory(original,"create",{...record("c",[{targetId:"a",relation:"uses",required:true}]),version:1});
 assert.deepEqual(created.records[0].dependents,[{targetId:"c",relation:"uses",required:true}]);
 const changed=mutateInventory(created,"update",{...created.records[2],dependencies:[{targetId:"b",relation:"uses",required:true}]});
 assert.deepEqual(changed.records[0].dependents,[]);
 assert.deepEqual(changed.records[1].dependents,[{targetId:"c",relation:"uses",required:true}]);
 assert.deepEqual(created.records[0].dependents,[{targetId:"c",relation:"uses",required:true}]);
});

test("changed paths select only registered transitive impacts",()=>{
 const data={schemaVersion:1,records:[record("a"),record("b",[{targetId:"a",relation:"uses",required:true}]),record("c",[{targetId:"b",relation:"uses",required:true}]),record("d")]};
 assert.deepEqual(impactedByPaths(data,["a.json"]),["a","b","c"]);
 assert.deepEqual(impactedByPaths(data,["untracked.json"]),[]);
 assert.deepEqual(impactedByPaths(data,["a.json","d.json"]),["a","b","c","d"]);
 assert.throws(()=>impactedByPaths(data,["../escape"]),{code:"INVENTORY_SCHEMA"});
});
test("mutation preview includes impacted IDs and leaves original untouched",()=>{
 const original={schemaVersion:1,records:[{...record("a"),version:1},{...record("b",[{targetId:"a",relation:"uses",required:true}]),version:1}]};
 const result=previewInventoryMutation(original,"update",{...original.records[0],path:"changed.json"});
 assert.deepEqual(result.affected,["a","b"]);
 assert.equal(result.inventory.records[0].path,"changed.json");
 assert.equal(original.records[0].path,"a.json");
});

test("ordered batch returns coherent snapshot and journal without changing original",()=>{
 const original={schemaVersion:1,records:[{...record("a"),version:1}]};
 const batch=mutateInventoryBatch(original,[{operation:"create",record:{...record("b",[{targetId:"a",relation:"uses",required:true}]),version:1}},{operation:"update",record:{...record("a"),version:1,path:"new-a.json"}}]);
 assert.equal(original.records.length,1);
 assert.equal(batch.inventory.records.length,2);
 assert.deepEqual(batch.inventory.records[0].dependents,[{targetId:"b",relation:"uses",required:true}]);
 assert.deepEqual(batch.changes.map(x=>x.assetId),["b","a"]);
 assert.deepEqual(batch.changes[1].affected,["a","b"]);
});
test("batch rejects a later invalid operation without mutating its input",()=>{
 const original={schemaVersion:1,records:[{...record("a"),version:1}]};
 assert.throws(()=>mutateInventoryBatch(original,[{operation:"create",record:{...record("b"),version:1}},{operation:"create",record:record("a")}]),{code:"INVENTORY_DUPLICATE"});
 assert.equal(original.records.length,1);
 assert.throws(()=>mutateInventoryBatch(original,[]),{code:"INVENTORY_OPERATION"});
});

test("canonical IDs and relative paths reject malformed records",()=>{
 for(const id of ["bad space","../escape","bad/slash","-prefix"]){
  assert.throws(()=>validateInventory({schemaVersion:1,records:[{...record("a"),assetId:id}]}),{code:"INVENTORY_SCHEMA"});
 }
 for(const path of ["./a.json","a//b.json","a/./b.json","a/../b.json"]){
  assert.throws(()=>validateInventory({schemaVersion:1,records:[{...record("a"),path}]}),{code:"INVENTORY_SCHEMA"});
 }
});

test("select impacted tests and fail closed for unmapped paths",()=>{
 const inventory={schemaVersion:1,records:[record("core"),record("test-a",[{targetId:"core",relation:"tests",required:true}]),record("test-b")]};
 assert.deepEqual(selectImpactedTests(inventory,["core.json"],["test-a.json","test-b.json"]).tests,["test-a.json"]);
 assert.equal(selectImpactedTests(inventory,["new-file.json"],["test-a.json","test-b.json"]).mode,"full");
 assert.equal(selectImpactedTests(inventory,["test-b.json"],["test-a.json"]).mode,"full");
});

test("active required references cannot point to tombstoned or missing assets",()=>{
 const a={...record("a"),exists:true,blobSha:"a".repeat(40),lifecycleStatus:"active"};
 const b={...record("b",[{targetId:"a",relation:"uses",required:true}]),exists:true,blobSha:"b".repeat(40),lifecycleStatus:"active"};
 assert.equal(assertActiveReferenceIntegrity({schemaVersion:1,records:[a,b]}).checked,2);
 assert.throws(()=>assertActiveReferenceIntegrity({schemaVersion:1,records:[{...a,exists:false,lifecycleStatus:"deleted"},b]}),{code:"INVENTORY_INACTIVE_REFERENCE"});
 assert.equal(assertActiveReferenceIntegrity({schemaVersion:1,records:[{...a,exists:false,lifecycleStatus:"deleted"},{...b,dependencies:[{targetId:"a",relation:"optional",required:false}]}]}).checked,2);
});
