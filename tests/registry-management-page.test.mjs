import test from "node:test";import assert from "node:assert/strict";
import {mountRegistryManagementPage} from "../src/ui/registry-management-page.mjs";
const doc={createElement(tag){return {tagName:tag,children:[],textContent:"",appendChild(x){this.children.push(x)},removeChild(x){this.children.splice(this.children.indexOf(x),1)},get firstChild(){return this.children[0]},addEventListener(k,fn){this.handler=fn},value:"",checked:false}}};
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
