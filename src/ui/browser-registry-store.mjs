// DD-04/06: persistent browser registry adapter. Synchronous localStorage transactions.
import {transact} from "../core/registry-crud.mjs";
import {exportRegistrySnapshot,importRegistrySnapshot} from "./registry-transfer.mjs";
export function createBrowserRegistryStore({storage,key="silver-reign-registry-v1"}){
 if(!storage?.getItem||!storage?.setItem||typeof key!=="string"||!key)throw Error("browser storage and nonempty key required");
 function read(){const raw=storage.getItem(key);return raw?JSON.parse(raw):{records:[],tombstones:[]}}\n function write(state){const serialized=JSON.stringify(state);storage.setItem(key,serialized)}
 async function apply(op){
  const {state,result}=transact(read(),op);
  if(op.type!=="read")write(state);
  return result;
 }
 async function exportSnapshot(){return exportRegistrySnapshot(read())}
 async function importSnapshot(json){const state=importRegistrySnapshot(json);write(state);return state}
 return {read:async()=>read(),apply,exportSnapshot,importSnapshot};
}
