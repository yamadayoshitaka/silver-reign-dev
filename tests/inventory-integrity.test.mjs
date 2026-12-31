import test from "node:test";import assert from "node:assert/strict";
import {validateInventory,reverseDependencies,InventoryError} from "../src/core/inventory-integrity.mjs";
const record=(assetId,dependencies=[])=>({assetId,kind:"json",repository:"example/repo",path:assetId+".json",exists:false,dependencies,dependents:[],externalDesignIds:[],lifecycleStatus:"draft"});
test("valid records and reverse dependency",()=>{const data={schemaVersion:1,records:[record("a"),record("b",[{targetId:"a",relation:"uses",required:true}])]};assert.equal(validateInventory(data).recordCount,2);assert.deepEqual(reverseDependencies(data,"a"),["b"])});
test("reject missing reference",()=>assert.throws(()=>validateInventory({schemaVersion:1,records:[record("b",[{targetId:"a",relation:"uses",required:true}])]}),{code:"INVENTORY_MISSING_REFERENCE"}));
test("reject duplicate ID",()=>assert.throws(()=>validateInventory({schemaVersion:1,records:[record("a"),record("a")]}),{code:"INVENTORY_DUPLICATE"}));
test("reject unverified existing file",()=>assert.throws(()=>validateInventory({schemaVersion:1,records:[{...record("a"),exists:true}]}),{code:"INVENTORY_UNVERIFIED"}));
test("reject path traversal",()=>assert.throws(()=>validateInventory({schemaVersion:1,records:[{...record("a"),path:"../secret"}]}),{code:"INVENTORY_SCHEMA"}));
