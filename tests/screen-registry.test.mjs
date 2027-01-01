import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createScreenRegistry} from '../src/core/screen-registry.mjs';
const master=JSON.parse(readFileSync(new URL('../design/internal/screen-master.json',import.meta.url),'utf8'));
test('28 screen routes are unique and reversible',()=>{const registry=createScreenRegistry(master);assert.equal(registry.count,28);for(const s of master.screens){assert.equal(registry.resolvePath(s.route.path)?.externalScreenId,s.externalScreenId);assert.equal(registry.resolveId(s.externalScreenId)?.route.path,s.route.path);assert.equal(registry.back(s.externalScreenId),'/screens/ex-00-menu/');}});
test('all screen event navigation is resolved from registered IDs',()=>{const registry=createScreenRegistry(master);for(const s of master.screens)for(const e of s.events.filter(x=>x.nextScreenId))assert.equal(registry.navigate(s.externalScreenId,e.eventBindingId),registry.resolveId(e.nextScreenId).route.path);});
test('unregistered screens and events are rejected',()=>{const registry=createScreenRegistry(master);assert.throws(()=>registry.navigate('MISSING','E'));assert.throws(()=>registry.navigate('EX-00-MENU','MISSING'));assert.equal(registry.resolvePath('/screens/missing/'),null);});
