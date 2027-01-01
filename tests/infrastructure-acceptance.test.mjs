import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateAcceptance} from '../scripts/validate-infrastructure-acceptance.mjs';
const source=JSON.parse(await readFile(new URL('../design/internal/new-dev-infrastructure-ledger.json',import.meta.url),'utf8'));
const copy=x=>structuredClone(x);
test('infrastructure ledger count and evidence are valid',()=>assert.deepEqual(validateAcceptance(source),{complete:8,total:10}));
test('reject unsupported completion count',()=>{const l=copy(source);l.completed++;assert.throws(()=>validateAcceptance(l),/INF10_COMPLETION_MISMATCH/)});
test('reject completion without evidence',()=>{const l=copy(source);l.items.find(x=>x.id==='INF-03').status='complete';l.items.find(x=>x.id==='INF-03').evidence=null;l.completed++;assert.throws(()=>validateAcceptance(l),/INF10_MISSING_EVIDENCE/)});
test('reject production deployment and protected scope removal',()=>{const l=copy(source);l.scope.productionDeployment=true;assert.throws(()=>validateAcceptance(l),/INF10_PROTECTED_SCOPE/)});

test('infrastructure gate is wired before all core checks and cannot be skipped',async()=>{
 const workflow=await readFile(new URL('../.github/workflows/data-driven-core-tests.yml',import.meta.url),'utf8');
 const gate=workflow.indexOf('node scripts/validate-infrastructure-acceptance.mjs');
 const inventory=workflow.indexOf('node scripts/validate-internal-inventory.mjs');
 const regression=workflow.indexOf('node --test');
 assert.ok(gate>=0&&inventory>gate&&regression>gate,'acceptance gate must precede inventory and regression');
});
test('ledger rejects duplicate IDs and protected-scope drift',()=>{
 const duplicate=copy(source);duplicate.items[1].id=duplicate.items[0].id;
 assert.throws(()=>validateAcceptance(duplicate),/INF10_INVALID_ITEM/);
 const scope=copy(source);scope.scope.protected=['legacy DEV','DEV2'];
 assert.throws(()=>validateAcceptance(scope),/INF10_PROTECTED_SCOPE/);
});

test('ledger rejects omitted expected INF ID even with ten unique entries',()=>{
 const l=copy(source);l.items.find(x=>x.id==='INF-03').id='INF-99';
 assert.throws(()=>validateAcceptance(l),/INF10_INVALID_ITEM|INF10_MISSING_ITEM/);
});
test('ledger rejects branch or repository substitution and unsupported CI evidence',()=>{
 const wrongBranch=copy(source);wrongBranch.scope.branch='main';assert.throws(()=>validateAcceptance(wrongBranch),/INF10_WRONG_TARGET/);
 const wrongRepo=copy(source);wrongRepo.scope.repository='another/repo';assert.throws(()=>validateAcceptance(wrongRepo),/INF10_WRONG_TARGET/);
 const badCI=copy(source);badCI.ciEvidence.conclusion='failure';assert.throws(()=>validateAcceptance(badCI),/INF10_INVALID_CI_EVIDENCE/);
});
