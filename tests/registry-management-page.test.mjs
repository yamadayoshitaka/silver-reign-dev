import test from "node:test";import assert from "node:assert/strict";
import {mountRegistryManagementPage} from "../src/ui/registry-management-page.mjs";
const doc={createElement(tag){return {tagName:tag,children:[],textContent:"",appendChild(x){this.children.push(x)},removeChild(x){this.children.splice(this.children.indexOf(x),1)},get firstChild(){return this.children[0]},addEventListener(k,fn){this.handler=fn},setAttribute(k,v){this[k]=v},value:"",checked:false}}};
test("generic management screen lists registered masters and opens create/edit/delete flows",async()=>{
 const state={records:[{id:"A",version:1,references:[]}],tombstones:[]};
 const store={async read(){return state},async apply(op){if(op.type==="create"){state.records.push({...op.record,version:1});return op.record}return {ok:true}}};
 const schema={type:"object",required:["id"],properties:{id:{type:"string"},name:{type:"string"}}};
 const host={appendChild(x){this.child=x}};
 const page=await mountRegistryManagementPage({document:doc,container:host,schema,store});
 assert.equal(page.list.children.length,2);
 assert.equal(page.list.children[1].children[0].textContent,"A (v1)");
 await page.showEditor();assert.equal(page.editor.children.length,1);
 await page.showDelete(state.records[0]);assert.equal(page.review.children.length,1);
 await page.refresh();assert.equal(page.list.children.length,2);
});

test("registry import requires explicit approval and retains prior snapshot",async()=>{
 const state={records:[{id:"OLD",version:1,references:[]}],tombstones:[]};
 let imported=0;const store={async read(){return state},async apply(){},async exportSnapshot(){return JSON.stringify(state)},async importSnapshot(json){imported++;state.records=JSON.parse(json).records}};
 const page=await mountRegistryManagementPage({document:doc,container:{appendChild(){}},schema:{properties:{id:{type:"string"}}},store});
 const transfer=page.element.children[1],input=transfer.children[0],approval=transfer.children[2].children[0],importButton=transfer.children[3],backup=transfer.children[4];
 input.value=JSON.stringify({records:[{id:"NEW",version:1,references:[]}],tombstones:[]});
 await importButton.handler();assert.equal(imported,0);assert.equal(state.records[0].id,"OLD");
 approval.checked=true;await importButton.handler();assert.equal(imported,1);assert.equal(state.records[0].id,"NEW");assert.match(backup.value,/OLD/);assert.equal(approval.checked,false);
});

test("shared operation export UI explicitly marks the draft as unapplied",async()=>{
 const store={async read(){return {records:[]}},async apply(){},async exportSharedOperations(){return JSON.stringify({applied:false,operations:[{type:"create"}]})}};
 const page=await mountRegistryManagementPage({document:doc,container:{appendChild(){}},schema:{properties:{id:{type:"string"}}},store});
 const shared=page.element.children[1];
 assert.match(shared.children[2].textContent,/未適用/);
 await shared.children[2].handler();
 assert.match(shared.children[3].value,/"applied":false/);
 assert.match(page.status.textContent,/未実施/);
});
test("local-only registry does not show shared-write affordance",async()=>{
 const page=await mountRegistryManagementPage({document:doc,container:{appendChild(){}},schema:{properties:{id:{type:"string"}}},store:{async read(){return {records:[]}},async apply(){}}});
 assert.equal(page.element.children.length,4);
});

test("shared export UI forwards explicit asset metadata and rejects malformed JSON",async()=>{
 let passed;const store={async read(){return {records:[]}},async apply(){},async exportSharedOperations(opts){passed=opts;return JSON.stringify({applied:false,operations:[]})}};
 const page=await mountRegistryManagementPage({document:doc,container:{appendChild(){}},schema:{properties:{id:{type:"string"}}},store});
 const shared=page.element.children[1],button=shared.children[2],preview=shared.children[3],metadata=shared.children[0];
 metadata.value='{"MAT-2":{"path":"assets/MAT-2.json"}}';await button.handler();assert.equal(passed.assetMetadata["MAT-2"].path,"assets/MAT-2.json");
 metadata.value='{invalid';await button.handler();assert.equal(preview.value,"");assert.notEqual(page.status.textContent,"変更要求を生成しました。共有台帳への適用は未実施です");
});

test("shared acknowledgement rejects exported request that differs from pending operations",async()=>{
 const pending=[{type:"create",record:{id:"CURRENT"}}];let called=0;
 const store={async read(){return {records:[]}},async apply(){},async exportSharedOperations(){return JSON.stringify({format:"silver-reign-shared-operations",confirmRemoteCommit:true,operations:[{type:"create",record:{id:"OTHER"}}]})},async readPendingSharedOperations(){return pending},async acknowledgeSharedOperations(){called++}};
 const page=await mountRegistryManagementPage({document:doc,container:{appendChild(){}},schema:{properties:{id:{type:"string"}}},store});
 const shared=page.element.children[1];shared.children[1].children[0].checked=true;
 await shared.children[2].handler();shared.children[4].value=JSON.stringify({applied:true});await shared.children[5].handler();
 assert.equal(called,0);assert.match(page.status.textContent,/REGISTRY_CONFLICT/);
});
