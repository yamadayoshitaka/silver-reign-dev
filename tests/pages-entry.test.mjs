import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const read=async p=>readFile(new URL("../"+p,import.meta.url),"utf8");
test("management UI is withdrawn while design and game assets remain",async()=>{
 const html=await read("index.html");
 assert.match(html,/<!doctype html>/i);
 assert.match(html,/管理画面を再設計しています/);
 assert.doesNotMatch(html,/ui\/screen\.html|mock\/index\.html/);
});
test("external design retains all 8 proposed menu IDs and 28 screen definitions",async()=>{
 const design=JSON.parse(await read("design/external.json"));
 const screens=JSON.parse(await read("design/screens.json"));
 const navigation=JSON.parse(await read("design/navigation.json"));
 const layouts=JSON.parse(await read("design/screen-layouts.json"));
 assert.equal(design.screens[0].items.length,8);
 assert.equal(new Set(design.screens[0].items.map(x=>x.uiId)).size,8);
 assert.equal(screens.screens.length,28);
 assert.equal(layouts.screens.length,28);
 for(const item of design.screens[0].items){assert.ok(screens.screens.some(x=>x.id===item.destination));assert.ok(navigation.edges.some(x=>x.from==="EX-00-MENU"&&x.to===item.destination));}
 for(const s of layouts.screens){assert.equal(s.route,null);assert.ok(s.layoutId);assert.ok(Array.isArray(s.functionIds));}
});
