import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createScreenRegistry} from '../src/core/screen-registry.mjs';
import {createScreenDataBindingResolver} from '../src/core/screen-data-binding.mjs';
const data=JSON.parse(readFileSync(new URL('../design/internal/screen-master.json',import.meta.url),'utf8'));
test('unbound screen data never renders arbitrary test assets',()=>{const registry=createScreenRegistry(data);const resolver=createScreenDataBindingResolver({screenRegistry:registry,masters:{}});for(const s of data.screens){const b=s.dataBindings[0];assert.equal(resolver.resolve(s.externalScreenId,b.bindingId).status,'unbound');}});
test('registered master and matching instance resolve only by ID',()=>{const screen=structuredClone(data.screens[0]);screen.dataBindings[0].masterId='MASTER-A';screen.dataBindings[0].instanceId='INSTANCE-A';const registry=createScreenRegistry({screens:[screen]});const resolver=createScreenDataBindingResolver({screenRegistry:registry,masters:{'MASTER-A':{id:'MASTER-A'}},instances:{'INSTANCE-A':{masterId:'MASTER-A',position:[1,2,3]}}});assert.equal(resolver.resolve(screen.externalScreenId,screen.dataBindings[0].bindingId).status,'ready');assert.throws(()=>resolver.resolve(screen.externalScreenId,'MISSING'));});
