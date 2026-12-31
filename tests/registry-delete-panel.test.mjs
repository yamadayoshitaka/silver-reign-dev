import test from "node:test";import assert from "node:assert/strict";
import {mountDeleteReview} from "../src/ui/registry-delete-panel.mjs";
const document={createElement(tag){return {tagName:tag,children:[],value:tag==="select"?"未選択":"",checked:false,appendChild(x){this.children.push(x)},addEventListener(k,fn){this.handler=fn}}}};
test("review panel blocks deletion until explicit approval and dependency plan",async()=>{
 let calls=0;const results=[],controller={async inspectRemoval(){return {id:"MASTER",tier:2,dependents:[{id:"CHILD",required:true}]}},async removeWithReview(r,review){calls++;return review({})}};
 const ui=await mountDeleteReview({document,container:{appendChild(){}},controller,record:{id:"MASTER"},onResult:x=>results.push(x)});
 await ui.confirm.handler();assert.equal(calls,0);ui.approval.checked=true;await ui.confirm.handler();assert.equal(calls,0);
 ui.plans.get("CHILD").action.value="delete";await ui.confirm.handler();assert.equal(calls,1);assert.equal(results.at(-1).ok,true);
});
test("protected deletion requires recovery plan through controller",async()=>{
 let decision;const controller={async inspectRemoval(){return {id:"P",tier:3,dependents:[]}},async removeWithReview(r,review){decision=review();return {deleted:"P"}}};
 const ui=await mountDeleteReview({document,container:{appendChild(){}},controller,record:{id:"P"}});ui.approval.checked=true;ui.recovery.value="restore from archive";await ui.confirm.handler();assert.equal(decision.protectedApproval,true);assert.equal(decision.recoveryPlan,"restore from archive");
});
