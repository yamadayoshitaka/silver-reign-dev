import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const root=new URL("../index.html",import.meta.url);
test("Pages root has a valid navigation entry point",async()=>{
 const html=await readFile(root,"utf8");
 assert.match(html,/<!doctype html>/i);
 assert.match(html,/<html lang="ja">/);
 for(const [id,path] of [["NAV-EXTERNAL-MOCK","mock/index.html"],["NAV-REGISTRY","prototype/data-driven/registry.html"],["NAV-VIEWER","prototype/data-driven/viewer.html"]]){
  assert.ok(html.includes(`id="${id}"`));
  assert.ok(html.includes(`href="./${path}"`));
  assert.ok((await readFile(new URL("../"+path,import.meta.url),"utf8")).includes("<html"));
 }
});
