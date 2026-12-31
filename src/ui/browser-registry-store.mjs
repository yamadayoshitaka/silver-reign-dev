// DD-04/06: persistent browser registry adapter. Synchronous localStorage transactions.
import {transact} from "../core/registry-crud.mjs";
import {exportRegistrySnapshot,importRegistrySnapshot} from "./registry-transfer.mjs";
export function createBrowserRegistryStore({storage,key="silver-reign-registry-v1"}){
 if(!storage?.getItem||!storage?.setItem)throw Error("browser storage required");
 function read(){const raw=storage.getItem(key);return raw?JSON.parse(raw):{records:[],tombstones:[]}}
 async function apply(op){
  const {state,result}=transact(read(),op);
  if(op.type!=="read")storage.setItem(key,JSON.stringify(state));
  return result;
 }
 async function exportSnapshot(){return exportRegistrySnapshot(read())}
 async function importSnapshot(json){const state=importRegistrySnapshot(json);storage.setItem(key,JSON.stringify(state));return state}
 return {read:async()=>read(),apply,exportSnapshot,importSnapshot};
}
