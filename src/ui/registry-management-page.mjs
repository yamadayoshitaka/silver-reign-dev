// DD-06: mount a functional generic registry management screen against an injected CRUD store.
import {createRegistryController} from "./registry-controller.mjs";
import {mountDeleteReview} from "./registry-delete-panel.mjs";
export async function mountRegistryManagementPage({document,container,schema,store}){
 if(!document?.createElement||!container?.appendChild||!store?.read||!store?.apply)throw Error("document, container and CRUD store required");
 const root=document.createElement("section"),status=document.createElement("p"),list=document.createElement("div"),editor=document.createElement("div"),review=document.createElement("div");
 root.appendChild(status);root.appendChild(list);root.appendChild(editor);root.appendChild(review);container.appendChild(root);
 const clear=node=>{while(node.firstChild)node.removeChild(node.firstChild)};
 const controller=createRegistryController({document,schema,store,container:editor,onChange:async event=>{status.textContent=event.ok?"保存しました":String(event.error?.message??"操作失敗");if(event.ok)await refresh()}});
 async function showEditor(record=null){clear(editor);return controller.edit(record)}
 async function showDelete(record){clear(review);return mountDeleteReview({document,container:review,controller,record,onResult:async event=>{status.textContent=event.ok?"削除しました":event.cancelled?"削除を中止しました":String(event.error?.message??"削除失敗");if(event.ok){clear(review);await refresh()}}})}
 async function refresh(){
  const state=await controller.read();clear(list);
  const create=document.createElement("button");create.type="button";create.textContent="新規登録";create.addEventListener("click",()=>showEditor());list.appendChild(create);
  for(const record of state.records??[]){
   const row=document.createElement("div"),name=document.createElement("span");name.textContent=record.id+" (v"+record.version+")";row.appendChild(name);
   const edit=document.createElement("button");edit.type="button";edit.textContent="編集";edit.addEventListener("click",()=>showEditor(record));row.appendChild(edit);
   const remove=document.createElement("button");remove.type="button";remove.textContent="削除";remove.addEventListener("click",()=>showDelete(record));row.appendChild(remove);list.appendChild(row);
  }
  return state;
 }
 await refresh();return {element:root,status,list,editor,review,refresh,showEditor,showDelete};
}
