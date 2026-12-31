// DD-04/06: explicit portable registry snapshot; validate before replacing stored state.
import {transact} from "../core/registry-crud.mjs";
export function exportRegistrySnapshot(state){
 validateSnapshot(state);
 return JSON.stringify({format:"silver-reign-registry",schemaVersion:1,registry:state},null,2)+"\n";
}
export function validateSnapshot(state){
 if(!state||!Array.isArray(state.records)||!Array.isArray(state.tombstones))throw Error("invalid registry snapshot");
 const ids=new Set();
 for(const record of state.records){
  if(!record||typeof record.id!=="string"||!record.id||ids.has(record.id)||!Number.isSafeInteger(record.version)||record.version<1)throw Error("invalid registry record");
  ids.add(record.id);
 }
 for(const record of state.records){
  if(record.references!==undefined&&!Array.isArray(record.references))throw Error("invalid references: "+record.id);
  for(const ref of record.references??[]){
   const id=typeof ref==="string"?ref:ref?.targetId;
   if(!ids.has(id))throw Error("broken registry reference: "+record.id+" -> "+id);
  }
 }
 const tombstones=new Set();
 for(const tombstone of state.tombstones){
  if(!tombstone||typeof tombstone.id!=="string"||!tombstone.id||ids.has(tombstone.id)||tombstones.has(tombstone.id))throw Error("invalid tombstone");
  tombstones.add(tombstone.id);
 }
 // Reuse CRUD validation for typed record and master constraints.
 for(const record of state.records)transact(state,{type:"read",id:record.id});
 return true;
}
export function importRegistrySnapshot(json){
 const data=JSON.parse(json);
 if(data?.format!=="silver-reign-registry"||data.schemaVersion!==1)throw Error("unsupported registry snapshot");
 validateSnapshot(data.registry);
 return structuredClone(data.registry);
}
