import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planBatches} from '../scripts/plan-newdev-batches.mjs';
const actual=JSON.parse(readFileSync(new URL('../design/internal/new-dev-instant-ledger.json',import.meta.url)));
test('real ledger plans independent, bounded and disjoint file-lock waves',()=>{
 const p=planBatches(actual);
 assert.equal(p.baselineCompleted,actual.completedChildren);
 if(p.waves.length===0){const byId=new Map(actual.children.map(c=>[c.id,c]));assert.ok(p.blocked.length>0);assert.ok(p.deferred.every(id=>byId.get(id).dependsOn.some(d=>byId.get(d).status!=='complete')));}
 for(const w of p.waves){assert.ok(w.ids.length<=actual.executionPolicy.maxBatch);assert.equal(new Set(w.lockedFiles).size,w.lockedFiles.length);}
 assert.equal(p.plannedCount+p.deferred.length+p.blocked.length+p.baselineCompleted,actual.childTotal);
 assert.deepEqual(p,planBatches(actual));
});
test('dependencies and shared locks serialize tasks',()=>{
 const ledger={executionPolicy:{maxBatch:3},children:[
 {id:'A',status:'pending',dependsOn:[],writeLocks:['a'],group:'X'},
 {id:'B',status:'pending',dependsOn:[],writeLocks:['a'],group:'Y'},
 {id:'C',status:'pending',dependsOn:[],writeLocks:['b'],group:'Z'},
 {id:'D',status:'pending',dependsOn:['A'],writeLocks:['c'],group:'Z'}
 ]};
 const p=planBatches(ledger);assert.deepEqual(p.waves[0].ids,['A','C']);assert.ok(p.waves[1].ids.includes('D'));assert.ok(p.waves[1].ids.includes('B'));
 assert.throws(()=>planBatches({...ledger,children:[...ledger.children,{id:'E',status:'pending',dependsOn:['MISSING']}] }),/Unknown dependency/);
});
