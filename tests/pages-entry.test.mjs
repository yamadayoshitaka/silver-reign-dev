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

test("root menu is generated from external design IDs and order",async()=>{
 const html=await readFile(root,"utf8");
 const design=JSON.parse(await readFile(new URL("../design/external.json",import.meta.url),"utf8"));
 const menu=design.screens.find(screen=>screen.id==="EX-00-MENU");
 assert.equal(menu.items.length,5);
 assert.equal(new Set(menu.items.map(item=>item.uiId)).size,5);
 assert.ok(html.includes('fetch("./design/external.json"'));
 assert.ok(html.includes('link.id=item.uiId'));
 assert.ok(html.includes('link.textContent=item.label'));
 assert.ok(html.includes('sort((a,b)=>a.order-b.order)'));
 assert.ok(html.includes('encodeURIComponent(item.destination)'));
 const mock=await readFile(new URL("../mock/index.html",import.meta.url),"utf8");
 assert.ok(mock.includes("location.hash.slice(1)"));\n const standalone=await readFile(new URL("../ui/screen.html",import.meta.url),"utf8");\n assert.ok(standalone.includes("new URLSearchParams(location.search)"));
});

test("deep links open the destination screen without an intermediate click",async()=>{const mock=await readFile(new URL("../mock/index.html",import.meta.url),"utf8");assert.ok(mock.includes("document.getElementById(item.uiId+'-OPEN')?.click()"));const design=JSON.parse(await readFile(new URL("../design/external.json",import.meta.url),"utf8"));for(const item of design.screens[0].items){assert.ok(item.destination);assert.ok(item.uiId);}});

test("every menu link resolves to a declared destination and matching navigation edge",async()=>{
 const design=JSON.parse(await readFile(new URL("../design/external.json",import.meta.url),"utf8"));
 const navigation=JSON.parse(await readFile(new URL("../design/navigation.json",import.meta.url),"utf8"));
 const menu=design.screens.find(s=>s.id==="EX-00-MENU");
 const screenInventory=JSON.parse(await readFile(new URL("../design/screens.json",import.meta.url),"utf8"));
 const screenIds=new Set(screenInventory.screens.map(s=>s.id));
 const ids=new Set(),orders=new Set();
 for(const item of menu.items){
  assert.ok(item.id&&item.uiId&&item.actionId&&item.label&&item.destination);
  assert.ok(!ids.has(item.uiId),"duplicate menu UI ID");ids.add(item.uiId);
  assert.ok(Number.isInteger(item.order)&&!orders.has(item.order),"invalid or duplicate order");orders.add(item.order);
  assert.ok(screenIds.has(item.destination),"missing destination "+item.destination);
  assert.equal(navigation.edges.filter(e=>e.from==="EX-00-MENU"&&e.to===item.destination&&e.triggerUiId===item.uiId).length,1);
 }
 assert.equal(navigation.edges.filter(e=>e.from==="EX-00-MENU").length,menu.items.length);
});
