import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const internal=read('design/internal/screen-master.json');
const screens=read('design/screens.json').screens;
const layouts=read('design/screen-layouts.json').screens;
const nav=read('design/navigation.json').edges;
const arch=read('design/internal/data-driven-architecture.json');
test('all 28 external screens have unique internal screen IDs and layout contracts',()=>{
 assert.equal(screens.length,28);assert.equal(internal.screens.length,28);
 assert.equal(new Set(internal.screens.map(s=>s.internalId)).size,28);
 assert.deepEqual(new Set(internal.screens.map(s=>s.externalScreenId)),new Set(screens.map(s=>s.id)));
 for(const s of internal.screens){const l=layouts.find(x=>x.screenId===s.externalScreenId);assert.ok(l,s.externalScreenId);assert.equal(s.layout.layoutId,l.layoutId);assert.equal(s.layout.sections.length,l.sections.length);assert.ok(s.layout.sections.every(x=>x.sectionId));assert.equal(s.layout.presentation.breakpoints.length,3);assert.equal(s.validation.rules.length,3);assert.ok(s.navigation.back.targetScreenId);}
});
test('all declared internal navigation targets resolve',()=>{
 const ids=new Set(screens.map(s=>s.id));for(const s of internal.screens){assert.ok(ids.has(s.navigation.back.targetScreenId));for(const e of s.navigation.outgoing)assert.ok(ids.has(e.toScreenId));for(const e of s.events)if(e.nextScreenId)assert.ok(ids.has(e.nextScreenId));}
 for(const e of nav){assert.ok(ids.has(e.from));assert.ok(ids.has(e.to));}
});
test('program module paths and design inventory references are present',()=>{
 const inventory=read('design/internal/asset-inventory.json');const paths=new Set(inventory.records.filter(x=>x.exists).map(x=>x.path));
 for(const p of arch.existingPrograms){assert.ok(paths.has(p.path),p.path);assert.ok(p.programId);}
 assert.ok(paths.has('design/internal/screen-master.json'));
 assert.ok(paths.has('design/internal/data-driven-architecture.json'));
});
