import test from "node:test";
import assert from "node:assert/strict";
import {createRegistryController} from "../src/ui/registry-controller.mjs";
const schema={type:"object",required:["id"],properties:{id:{type:"string"},name:{type:"string"},version:{type:"integer",readOnly:true}}};
const doc={createElement(tag){return {tagName:tag,children:[],appendChild(x){this.children.push(x)},addEventListener(k,fn){this.handler=fn},value:"",checked:false}}};
test("generic form creates registry record via store adapter",async()=>{
 const ops=[],events=[],container={appendChild(x){this.child=x}},store={async apply(op){ops.push(op);return {id:"A"}},async read(){return {records:[]}}};
 const ui=createRegistryController({document:doc,schema,store,container,onChange:e=>events.push(e)});
 const form=await ui.edit(null);form.inputs.get("id").value="A";form.inputs.get("name").value="Stone";
 await container.child.handler({preventDefault(){}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(ops[0],{type:"create",record:{id:"A",name:"Stone"}});assert.equal(events[0].ok,true);
});
test("versioned update and deletion flow through store",async()=>{
 const ops=[],store={async apply(op){ops.push(op);return {ok:true}},async read(){return {records:[]}}};
 const ui=createRegistryController({document:doc,schema,store,container:{appendChild(){}},onChange:()=>{}});
 const record={id:"A",name:"Old",version:4};const form=await ui.edit(record);form.inputs.get("name").value="New";
 await form.element.handler({preventDefault(){}});await new Promise(resolve=>setImmediate(resolve));
 assert.equal(ops[0].type,"update");assert.equal(ops[0].expectedVersion,4);assert.equal(ops[0].patch.name,"New");assert.equal(Object.hasOwn(ops[0].patch,"id"),false);
 await ui.remove(record,{confirmImpact:true,replacements:[]});assert.equal(ops[1].type,"delete");assert.equal(ops[1].expectedVersion,4);
});
