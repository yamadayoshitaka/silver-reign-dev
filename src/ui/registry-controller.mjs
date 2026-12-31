// DD-06: generic schema-driven form to persistent CRUD adapter.
import {createRegistryForm} from "./registry-form.mjs";
export function createRegistryController({document,schema,store,container,onChange=()=>{}}){
 if(!store?.apply||!container?.appendChild)throw Error("CRUD store and container required");
 async function edit(record){
  const values=record??{};
  const form=createRegistryForm({document,schema,values,onSubmit:async input=>{
   const {id:submittedId,...patch}=input;
   if(record&&submittedId!==record.id)throw Error("record ID cannot change");
   const op=record?{type:"update",id:record.id,expectedVersion:record.version,patch}:{type:"create",record:input};
   try{const result=await store.apply(op);onChange({ok:true,result})}
   catch(error){onChange({ok:false,error})}
  }});
  container.appendChild(form.element);
  return form;
 }
 async function remove(record,{confirmImpact=false,replacements=[],protectedApproval=false,recoveryPlan=""}={}){
  if(!record?.id||!Number.isSafeInteger(record.version))throw Error("versioned record required");
  try{const result=await store.apply({type:"delete",id:record.id,expectedVersion:record.version,confirmImpact,replacements,protectedApproval,recoveryPlan});onChange({ok:true,result});return result}
  catch(error){onChange({ok:false,error});throw error}
 }
 return {edit,remove,read:()=>store.read()};
}
