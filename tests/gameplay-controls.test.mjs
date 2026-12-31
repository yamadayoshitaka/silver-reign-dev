import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {validateGameplayControls,loadGameplayControls,saveGameplayControls,leverVector} from "../src/ui/gameplay-controls.mjs";
const config=JSON.parse(readFileSync(new URL("../design/gameplay-controls.json",import.meta.url),"utf8"));
test("test and production each contain exactly two controls and distinct persistent keys",()=>{
 const t=validateGameplayControls(config,"test"),p=validateGameplayControls(config,"production");
 assert.equal(Object.keys(t.controls).length,2);assert.equal(Object.keys(p.controls).length,2);
 assert.notEqual(t.storageKey,p.storageKey);
});
test("persist test controls without affecting production",()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 const t=loadGameplayControls(config,"test",storage);t.controls.movementLever.leftPercent=20;
 saveGameplayControls(config,"test",t,storage);
 assert.equal(loadGameplayControls(config,"test",storage).controls.movementLever.leftPercent,20);
 assert.equal(loadGameplayControls(config,"production",storage).controls.movementLever.leftPercent,12);
});
test("analog deadzone and normalized movement",()=>{
 assert.deepEqual(leverVector(0,0,50),{x:0,y:0,strength:0});
 const r=leverVector(100,0,50);assert.equal(r.strength,1);assert.equal(r.x,1);
});
