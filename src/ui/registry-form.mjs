// DD-06: schema-driven, generic record form; no object-specific field controls.
export function fieldsFromSchema(schema){
 if(!schema||typeof schema!=="object"||!schema.properties)throw Error("JSON schema properties required");
 return Object.entries(schema.properties).filter(([key,def])=>def&&typeof def==="object"&&!def.readOnly&&key!=="version").map(([name,def])=>({name,label:def.title??name,required:(schema.required??[]).includes(name),type:def.type??"string",enum:def.enum??null}));
}
export function parseRegistryForm(fields,values){
 const record={};
 for(const field of fields){
  const raw=values[field.name];
  if((raw===undefined||raw==="")&&!field.required)continue;
  if((raw===undefined||raw==="")&&field.required)throw Error("required field: "+field.name);
  let value=raw;
  if(field.type==="integer"||field.type==="number"){value=Number(raw);if(!Number.isFinite(value)||(field.type==="integer"&&!Number.isSafeInteger(value)))throw Error("invalid numeric field: "+field.name)}
  else if(field.type==="boolean")value=raw===true||raw==="true";
  else if(field.type==="array"||field.type==="object"){if(typeof raw==="string")try{value=JSON.parse(raw)}catch{throw Error("invalid JSON field: "+field.name)}if(field.type==="array"?!Array.isArray(value):!value||typeof value!=="object"||Array.isArray(value))throw Error("invalid structured field: "+field.name)}
  else if(typeof raw!=="string")throw Error("invalid text field: "+field.name);
  if(field.enum&&!field.enum.includes(value))throw Error("invalid enum field: "+field.name);
  record[field.name]=value;
 }
 return record;
}
export function createRegistryForm({document,schema,values={},onSubmit,onError=()=>{}}){
 if(!document?.createElement||typeof onSubmit!=="function")throw Error("document and onSubmit required");
 const fields=fieldsFromSchema(schema),form=document.createElement("form"),inputs=new Map();
 for(const field of fields){
  const label=document.createElement("label");label.textContent=field.label;
  const input=document.createElement(field.enum?"select":field.type==="boolean"?"input":field.type==="object"||field.type==="array"?"textarea":"input");
  if(field.enum)for(const option of field.enum){const element=document.createElement("option");element.value=String(option);element.textContent=String(option);input.appendChild(element)}
  if(field.type==="boolean")input.type="checkbox";
  else if(!field.enum&&["number","integer"].includes(field.type))input.type="number";
  else if(!field.enum&&input.tagName?.toLowerCase()==="input")input.type="text";
  if(field.required)input.required=true;
  if(Object.hasOwn(values,field.name)){if(field.type==="boolean")input.checked=!!values[field.name];else input.value=typeof values[field.name]==="object"?JSON.stringify(values[field.name]):String(values[field.name])}
  label.appendChild(input);form.appendChild(label);inputs.set(field.name,input);
 }
 const submit=document.createElement("button");submit.type="submit";submit.textContent="保存";form.appendChild(submit);
 form.addEventListener("submit",async event=>{event.preventDefault();const raw={};for(const field of fields){const input=inputs.get(field.name);raw[field.name]=field.type==="boolean"?input.checked:input.value}try{await onSubmit(parseRegistryForm(fields,raw))}catch(error){onError(error)}});
 return {element:form,fields,inputs};
}
