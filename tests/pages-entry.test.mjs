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

test("root menu mirrors external design and deep links",async()=>{const html=await readFile(root,"utf8");const design=JSON.parse(await readFile(new URL("../design/external.json",import.meta.url),"utf8"));for(const item of design.screens[0].items){assert.ok(html.includes('id="'+item.uiId+'"'));assert.ok(html.includes('#'+item.uiId+'"'));assert.ok(html.includes(item.label));}assert.equal(design.screens[0].items.length,5);const mock=await readFile(new URL("../mock/index.html",import.meta.url),"utf8");assert.ok(mock.includes("location.hash.slice(1)"));});
