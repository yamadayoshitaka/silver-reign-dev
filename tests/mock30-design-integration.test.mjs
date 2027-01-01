import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const c=read('design/screen-integration-30.json'), n=read('design/navigation-30.json'), i=read('design/internal/screen-master-30.json'), m=read('design/internal/mock30-component-master.json'), stage=read('design/internal/stage-map-contract-30.json'), schema=read('schemas/mock30-registry.schema.json'), gate=read('design/mock30-gate.json');
const unique=a=>assert.equal(new Set(a).size,a.length);
const ids=a=>new Set(a.map(x=>x.id));
const screenIds=new Set(c.screens.map(s=>s.id)),programs=ids(m.programs),functions=ids(m.functions),events=ids(m.events),components=ids(m.components),guardIds=ids(i.guards);
test('30 approved sources, 28 old mappings, no unresolved decision',()=>{
 assert.equal(c.screens.length,30);unique(c.screens.map(s=>s.id));unique(c.screens.map(s=>s.internalId));unique(c.screens.map(s=>s.route));
 for(const s of c.screens){const src=read(s.source);if(s.source.endsWith('screen-layouts.json'))assert.ok(src.screens.find(x=>x.screenId===s.id)?.approvedVisualSpec);else{assert.equal(src.screenId,s.id);assert.match(src.approval,/^approved/)}}
 const legacy=read('design/screens.json').screens.map(s=>s.id);assert.equal(legacy.length,28);assert.equal(c.legacyCrosswalk.length,28);assert.deepEqual(new Set(legacy),new Set(c.legacyCrosswalk.map(x=>x.legacyId)));for(const x of c.legacyCrosswalk)assert.ok(screenIds.has(x.targetId));assert.ok(c.openDecisions.every(x=>x.status.startsWith('user-approved')));
});
test('all 30 screens reachable, 8 original menu cards, navigation guards/events resolve',()=>{
 unique(n.edges.map(e=>e.id));unique(n.edges.map(e=>e.eventId));unique(n.edges.map(e=>e.uiId));
 for(const e of n.edges){assert.ok(screenIds.has(e.from)&&screenIds.has(e.to));assert.ok(programs.has(e.programId));assert.ok(e.guardIds.every(g=>guardIds.has(g)));assert.ok(!e.status.startsWith('pending'));assert.ok(m.events.some(x=>x.id===e.eventId&&x.uiId===e.uiId&&x.transitionId===e.id));for(const p of e.beforeNavigateProgramIds||[])assert.ok(programs.has(p));}
 const reach=new Set([n.startScreenId]);for(let pass=0;pass<30;pass++)for(const e of n.edges)if(reach.has(e.from))reach.add(e.to);assert.equal(reach.size,30);
 const menu=m.screens.find(s=>s.screenId===n.startScreenId);assert.equal(menu.menuPolicy.primaryCards.length,8);assert.deepEqual(menu.menuPolicy.primaryCards.map(id=>m.components.find(x=>x.id===id).label),read('design/screen-layouts.json').screens.find(s=>s.screenId===n.startScreenId).approvedVisualSpec.navigationCards);assert.ok(components.has(menu.menuPolicy.launcher.componentId));assert.ok(n.history.cancel&&n.history.save&&n.history.dirtyGuard);
});
test('every control, binding, event, function, payload and program ID resolves',()=>{
 assert.equal(m.screens.length,30);unique(m.screens.map(x=>x.screenId));for(const arr of [m.components,m.events,m.functions,m.programs,m.bindings,m.styles])unique(arr.map(x=>x.id));
 for(const s of m.screens){assert.ok(screenIds.has(s.screenId));unique(s.componentIds);assert.ok(s.componentIds.every(x=>components.has(x)));assert.ok(s.contextFields.every(x=>i.contextSchema.fields.includes(x)));assert.ok(m.bindings.some(x=>x.id===s.bindingId));for(const x of m.components.filter(x=>x.screenId===s.screenId)){assert.ok(s.componentIds.includes(x.id));assert.ok(s.regions.some(r=>r.id===x.regionId));assert.ok(events.has(x.eventId));assert.ok(x.position.minHeightPx>=44);assert.ok(m.styles.some(z=>z.id===x.styleId));assert.ok(m.bindings.some(z=>z.id===x.bindingId));}for(const region of s.regions){assert.ok(region.width>0&&region.height>0&&region.minimumHeightPx>=44);assert.ok(region.mobile.unit==='grid-12');}}
 for(const e of m.events){assert.ok(components.has(e.uiId));assert.ok(functions.has(e.functionId));assert.ok(programs.has(e.programId));assert.equal(m.functions.find(x=>x.id===e.functionId).programId,e.programId);assert.equal(e.payloadSchemaId,m.payloadSchema.id);assert.ok(e.guardIds.every(g=>guardIds.has(g)));}
 assert.deepEqual(new Set(m.payloadSchema.properties.eventId.enum),events);for(const f of m.functions){assert.ok(screenIds.has(f.screenId));assert.ok(programs.has(f.programId));assert.equal(f.testId,'TEST-MOCK30-DESIGN');}
});
test('legacy function trace is complete (semantic, not executable proof)',()=>{
 const a=m.legacyFunctionReconciliation.external,b=m.legacyFunctionReconciliation.internal;assert.equal(a.length,87);assert.equal(b.length,77);for(const x of [...a,...b]){assert.ok(functions.has(x.targetFunctionId),x.legacyFunctionId);assert.ok(programs.has(x.targetProgramId));assert.equal(m.functions.find(y=>y.id===x.targetFunctionId).programId,x.targetProgramId);}
 for(const p of i.reuseCandidates){const src=readFileSync(new URL('../'+p.existingCandidate,import.meta.url),'utf8');assert.match(src,new RegExp('export\\s+(?:async\\s+)?(?:class|function|const)\\s+'+p.exportName+'\\b'));}
});
test('registry schemas, scope, shared 2D store and ownership graph',()=>{
 for(const [k,r] of Object.entries(m.records)){const def=schema.$defs[k];assert.ok(def,k);assert.ok(def.required.includes(r.idField));assert.ok(def.required.includes('version'));assert.equal(def.properties.environment.const,'test');assert.ok(r.storageKey.startsWith('mock30:test:'));for(const f of r.fields){assert.ok(def.properties[f.fieldId],k+'.'+f.fieldId);if(f.targetMasterKind)assert.ok(m.records[f.targetMasterKind],f.targetMasterKind);}for(const f of r.requiredFields)assert.ok(def.required.includes(f));}
 for(const s of m.screens.filter(s=>['map2d','stage-map','instance'].includes(s.kind))){assert.equal(s.recordKind,'placement');assert.equal(s.canonicalMapStorage.placementKey,'mock30:test:placement');}
 assert.deepEqual(schema.$defs.placement.properties.masterKind.enum,['base','object']);assert.deepEqual(schema.$defs['map-revision'].properties.scopeKind.enum,['continent','stage']);assert.ok(m.records['stage-placement']);assert.ok(!m.records.stage.fields.some(x=>x.fieldId==='position'));
 function acyclic(edges){const done=new Set(),stack=new Set();function visit(x){assert.ok(!stack.has(x),'cycle: '+x);if(done.has(x))return;stack.add(x);for(const [a,b] of edges)if(a===x)visit(b);stack.delete(x);done.add(x)}for(const [a] of edges)visit(a)}
 acyclic(stage.ownership);acyclic(i.dependencyGraph);acyclic(m.policies.ownershipGraph);for(const step of stage.pipeline)assert.ok(programs.has(step.programId));assert.equal(stage.pipeline[1].id,'STEP-SAVE');assert.ok(stage.constraints.some(x=>x.includes('No stage nesting')));assert.equal(stage.schema,'schemas/mock30-registry.schema.json');assert.ok(schema.$defs['map-revision'].required.includes('snapshot'));assert.equal(schema.$defs['map-revision'].properties.snapshot.items.$ref,'#/$defs/placement');assert.ok(stage.canonicalStorage.readRule.includes('never current draft'));
});
test('design stage gate safe; runtime, real release and publication not claimed',()=>{
 assert.equal(gate.openDecisions.length,0);assert.ok(['design-contract-complete-pending-ci','design-verified'].includes(gate.status));assert.equal(gate.mockPublicationAllowed,false);assert.equal(gate.productionPublicationAllowed,false);assert.ok(m.programs.every(x=>x.implementationStatus==='planned'));assert.equal(m.components.find(x=>x.screenId==='EX-23-RELEASE-MANAGEMENT'&&x.label==='公開').visibility,'always-disabled-in-mock');
});
