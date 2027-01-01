import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const c=read('design/screen-integration-30.json'), n=read('design/navigation-30.json'), i=read('design/internal/screen-master-30.json'), stage=read('design/internal/stage-map-contract-30.json'), schema=read('schemas/mock30-map-data.schema.json'), gate=read('design/mock30-gate.json');
const unique=a=>assert.equal(new Set(a).size,a.length);
const screenIds=new Set(c.screens.map(s=>s.id));
test('exactly 30 distinct approved source records and 28 old mappings',()=>{
  assert.equal(c.screens.length,30);unique(c.screens.map(s=>s.id));unique(c.screens.map(s=>s.internalId));unique(c.screens.map(s=>s.route));
  for(const s of c.screens){const src=read(s.source);if(s.source.endsWith('screen-layouts.json'))assert.ok(src.screens.find(x=>x.screenId===s.id)?.approvedVisualSpec);else {assert.equal(src.screenId,s.id);assert.match(src.approval,/^approved/);}}
  const legacy=read('design/screens.json').screens.map(s=>s.id);assert.equal(legacy.length,28);assert.equal(c.legacyCrosswalk.length,28);unique(c.legacyCrosswalk.map(x=>x.legacyId));assert.deepEqual(new Set(legacy),new Set(c.legacyCrosswalk.map(x=>x.legacyId)));for(const x of c.legacyCrosswalk)assert.ok(screenIds.has(x.targetId));
});
test('candidate navigation and event IDs resolve; approved eight cards are preserved',()=>{
  unique(n.edges.map(e=>e.id));unique(n.edges.map(e=>e.eventId));unique(n.edges.map(e=>e.uiId));
  const programs=new Set(i.programs.map(p=>p.id));unique(i.programs.map(p=>p.id));const guards=new Set(i.guards.map(g=>g.id));
  for(const e of n.edges){assert.ok(screenIds.has(e.from)&&screenIds.has(e.to));assert.ok(programs.has(e.programId));assert.ok(e.guardIds.every(g=>guards.has(g)));assert.ok(i.layouts.find(l=>l.screenId===e.from)?.controls.some(ctrl=>ctrl.eventId===e.eventId&&ctrl.uiId===e.uiId));}
  assert.equal(n.edges.filter(e=>e.from===n.startScreenId&&e.status==='source-supported').length,8);
  const reach=new Set([n.startScreenId]);for(let pass=0;pass<30;pass++)for(const e of n.edges)if(reach.has(e.from))reach.add(e.to);assert.equal(reach.size,30);
  const approvedReach=new Set([n.startScreenId]);for(let pass=0;pass<30;pass++)for(const e of n.edges)if(!e.status.startsWith('pending')&&approvedReach.has(e.from))approvedReach.add(e.to);
  if(gate.openDecisions.includes('DEC-MOCK30-NAV'))assert.ok(approvedReach.size<30);else assert.equal(approvedReach.size,30);
});
test('internal controls, context, and existing candidate exports resolve (not runtime execution)',()=>{
  assert.equal(i.layouts.length,30);unique(i.layouts.map(x=>x.screenId));unique(i.layouts.flatMap(x=>x.controls.map(y=>y.uiId)));unique(i.layouts.flatMap(x=>x.controls.map(y=>y.eventId)));
  const programs=new Set(i.programs.map(p=>p.id));for(const l of i.layouts){assert.ok(screenIds.has(l.screenId));assert.ok(l.contextFields.every(x=>i.contextSchema.fields.includes(x)));for(const ctrl of l.controls){assert.ok(programs.has(ctrl.programId));assert.ok(i.styles.some(x=>x.id===ctrl.styleId));if(ctrl.dataBindingId)assert.equal(ctrl.dataBindingId,l.binding.id);}}
  for(const p of i.programs.filter(x=>x.existingCandidate)){const src=readFileSync(new URL('../'+p.existingCandidate,import.meta.url),'utf8');assert.match(src,new RegExp('export\\s+(?:async\\s+)?(?:class|function|const)\\s+'+p.exportName+'\\b'));}
});
test('stage ownership and save pipeline are acyclic, data schema references exist',()=>{
  function acyclic(edges){const done=new Set(), stack=new Set();function visit(x){assert.ok(!stack.has(x),'cycle: '+x);if(done.has(x))return;stack.add(x);for(const [a,b] of edges)if(a===x)visit(b);stack.delete(x);done.add(x)}for(const [a] of edges)visit(a)}
  acyclic(stage.ownership);acyclic(i.dependencyGraph);assert.deepEqual(schema.$defs.scopeKind.enum,['continent','stage']);assert.deepEqual(schema.$defs.placement.properties.masterKind.enum,['base','object']);assert.equal(schema.$defs.stage.properties.usageType.const,'test');
  for(const [kind,fields] of Object.entries(stage.referenceRules)){assert.ok(schema.$defs[kind]);for(const [field,target] of Object.entries(fields)){assert.ok(schema.$defs[kind].properties[field]);assert.ok(schema.$defs[target]);}}
  for(const step of stage.pipeline)assert.ok(i.programs.some(p=>p.id===step.programId));assert.equal(stage.pipeline[1].id,'STEP-SAVE');
});
test('unresolved design blocks implementation and all releases',()=>{assert.equal(gate.status,'blocked');assert.equal(gate.mockImplementationAllowed,false);assert.equal(gate.mockPublicationAllowed,false);assert.equal(gate.productionPublicationAllowed,false);assert.ok(gate.blockers.length);});
