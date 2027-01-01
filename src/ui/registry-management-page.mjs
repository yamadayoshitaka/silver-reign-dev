// DD-06: mount a functional generic registry management screen against an injected CRUD store.
import {createRegistryController} from "./registry-controller.mjs";
import {mountDeleteReview} from "./registry-delete-panel.mjs";
export async function mountRegistryManagementPage({document,container,schema,store}){
 if(!document?.createElement||!container?.appendChild||!store?.read||!store?.apply)throw Error("document, container and CRUD store required");
 const root=document.createElement("section"),status=document.createElement("p"),list=document.createElement("div"),editor=document.createElement("div"),review=document.createElement("div");
 root.appendChild(status);
 if(store.exportSnapshot&&store.importSnapshot){
  const transfer=document.createElement("section"),data=document.createElement("textarea"),exportButton=document.createElement("button"),importButton=document.createElement("button"),approval=document.createElement("input"),approvalLabel=document.createElement("label"),backup=document.createElement("textarea");
  approval.type="checkbox";approvalLabel.textContent="既存のローカル台帳を置き換えることを承認する";approvalLabel.appendChild(approval);backup.readOnly=true;backup.rows=4;backup.placeholder="置換前の自動バックアップ";
  data.placeholder="マスタ台帳JSONのバックアップ / 復元";data.rows=8;
  exportButton.type="button";exportButton.textContent="JSONを書き出す";exportButton.addEventListener("click",async()=>{try{data.value=await store.exportSnapshot();status.textContent="JSONを書き出しました"}catch(error){status.textContent=error.message}});
  importButton.type="button";importButton.textContent="JSONを読み込む（既存台帳を置換）";importButton.addEventListener("click",async()=>{try{if(!approval.checked)throw Error("既存台帳の置換には明示的な承認が必要です");const before=await store.exportSnapshot();await store.importSnapshot(data.value);backup.value=before;approval.checked=false;await refresh();status.textContent="JSONを読み込みました。置換前のバックアップを保持しています"}catch(error){status.textContent=error.message}});
  transfer.appendChild(data);transfer.appendChild(exportButton);transfer.appendChild(approvalLabel);transfer.appendChild(importButton);transfer.appendChild(backup);root.appendChild(transfer);
 }
 if(store.exportSharedOperations){
  const shared=document.createElement("section"),preview=document.createElement("textarea"),button=document.createElement("button"),metadata=document.createElement("textarea"),approval=document.createElement("input"),approvalLabel=document.createElement("label"),receipt=document.createElement("textarea"),ack=document.createElement("button");
  approval.type="checkbox";approvalLabel.textContent="共有台帳へのGitHub保存要求を明示的に承認する";approvalLabel.appendChild(approval);receipt.rows=4;receipt.placeholder="GitHubで検証した保存受領JSON（repository, branch, commitSha, applied）";ack.type="button";ack.textContent="保存済みの変更を受領確認する";
  metadata.rows=5;metadata.setAttribute("aria-label","共有台帳の資産メタデータJSON");metadata.placeholder='資産ID別メタデータJSON（repository, path, dependencies, dependents, externalDesignIds）';
  preview.readOnly=true;preview.rows=8;preview.setAttribute("aria-label","共有台帳の変更要求JSON");
  button.type="button";button.textContent="共有台帳向け変更要求を書き出す（未適用）";
  button.addEventListener("click",async()=>{try{const assetMetadata=metadata.value.trim()?JSON.parse(metadata.value):{};if(!assetMetadata||typeof assetMetadata!=="object"||Array.isArray(assetMetadata))throw Error("資産メタデータはID別JSONオブジェクトが必要です");preview.value=await store.exportSharedOperations({assetMetadata,confirmRemoteCommit:approval.checked});status.textContent=approval.checked?"GitHub Actions用の承認済み変更要求を生成しました。GitHubへの適用は未実施です":"変更要求を生成しました。共有台帳への適用は未実施です"}catch(error){preview.value="";status.textContent=error.message}});
  ack.addEventListener("click",async()=>{try{if(!store.acknowledgeSharedOperations||!store.readPendingSharedOperations)throw Error("受領確認には対応していません");const request=JSON.parse(preview.value);if(request.format!=="silver-reign-shared-operations"||request.confirmRemoteCommit!==true)throw Error("承認済みの変更要求が必要です");const remoteReceipt=JSON.parse(receipt.value);const pending=await store.readPendingSharedOperations();if(!Array.isArray(request.operations)||request.operations.length!==pending.length||request.operations.some((op,i)=>op.type!==pending[i].type||(op.type==="create"&&op.record?.id!==pending[i].record?.id)||(op.type!=="create"&&op.id!==pending[i].id)))throw Error("REGISTRY_CONFLICT: exported request differs from pending operations");await store.acknowledgeSharedOperations({expectedOperations:pending,remoteReceipt});status.textContent="共有変更の受領確認が完了しました"}catch(error){status.textContent=error.message}});
  shared.appendChild(metadata);shared.appendChild(approvalLabel);shared.appendChild(button);shared.appendChild(preview);shared.appendChild(receipt);shared.appendChild(ack);root.appendChild(shared);
 }
 root.appendChild(list);root.appendChild(editor);root.appendChild(review);container.appendChild(root);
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
