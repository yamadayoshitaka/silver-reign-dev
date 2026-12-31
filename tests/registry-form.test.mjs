import test from "node:test";
import assert from "node:assert/strict";
import {fieldsFromSchema,parseRegistryForm,createRegistryForm} from "../src/ui/registry-form.mjs";
const schema={type:"object",required:["id","count"],properties:{id:{type:"string",title:"ID"},count:{type:"integer"},enabled:{type:"boolean"},references:{type:"array"},version:{type:"integer",readOnly:true}}};
test("schema drives generic form fields without immutable version",()=>{assert.deepEqual(fieldsFromSchema(schema).map(x=>x.name),["id","count","enabled","references"])});
test("typed JSON values and required fields validated",()=>{const fields=fieldsFromSchema(schema);assert.deepEqual(parseRegistryForm(fields,{id:"X",count:"3",enabled:"true",references:'["A"]'}),{id:"X",count:3,enabled:true,references:["A"]});assert.throws(()=>parseRegistryForm(fields,{id:"X",count:"NaN"}),/invalid numeric/);assert.throws(()=>parseRegistryForm(fields,{id:"",count:1}),/required field/)});
test("form renders controls from schema and submits typed record",()=>{
 const doc={createElement(tag){return {tagName:tag,children:[],appendChild(x){this.children.push(x)},addEventListener(name,fn){this.handler=fn},value:"",checked:false}}};
 let submitted;const ui=createRegistryForm({document:doc,schema,onSubmit:x=>submitted=x});
 assert.equal(ui.inputs.size,4);ui.inputs.get("id").value="A";ui.inputs.get("count").value="2";ui.inputs.get("references").value="[]";ui.element.handler({preventDefault(){}});assert.equal(submitted.count,2);assert.deepEqual(submitted.references,[]);
});

test("invalid JSON form submission reports error without calling CRUD",async()=>{
 const doc={createElement(tag){return {tagName:tag,children:[],appendChild(x){this.children.push(x)},addEventListener(name,fn){this.handler=fn},value:"",checked:false}}};
 let error,submitted=false;
 const ui=createRegistryForm({document:doc,schema,onSubmit:()=>{submitted=true},onError:e=>{error=e}});
 ui.inputs.get("id").value="A";ui.inputs.get("count").value="1";ui.inputs.get("references").value="{";
 await ui.element.handler({preventDefault(){}});
 assert.equal(submitted,false);assert.match(error.message,/invalid JSON field/);
});
