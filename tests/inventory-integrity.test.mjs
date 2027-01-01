import test from "node:test";import assert from "node:assert/strict";
import {validateInventory,reverseDependencies,impactedAssets,assertAssetDeletable,InventoryError} from "../src/core/inventory-integrity.mjs";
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
