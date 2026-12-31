// DD-06: explicit impact review panel. Never deletes without user approval.
export async function mountDeleteReview({document,container,controller,record,onResult=()=>{}}){
 if(!document?.createElement||!container?.appendChild||!controller?.inspectRemoval||!controller?.removeWithReview)throw Error("review dependencies required");
 const impact=await controller.inspectRemoval(record),panel=document.createElement("section");
 const title=document.createElement("h3");title.textContent="削除影響確認: "+impact.id;panel.appendChild(title);
 const summary=document.createElement("p");summary.textContent="影響レベル "+impact.tier+" / 依存先 "+impact.dependents.length+" 件";panel.appendChild(summary);
 const plans=new Map();
 for(const dep of impact.dependents){
  const row=document.createElement("label");row.textContent=dep.id+(dep.required?" (必須参照)":" (任意参照)");
  const action=document.createElement("select");
  for(const option of ["未選択","rebind",...(dep.required?[]:["detach"]),"delete"]){const item=document.createElement("option");item.value=option;item.textContent=option;action.appendChild(item)}
  const replacement=document.createElement("input");replacement.placeholder="rebind先マスタID";
  row.appendChild(action);row.appendChild(replacement);panel.appendChild(row);plans.set(dep.id,{action,replacement});
 }
 const approval=document.createElement("input");approval.type="checkbox";
 const approvalLabel=document.createElement("label");approvalLabel.textContent="影響と削除内容を確認した";approvalLabel.appendChild(approval);panel.appendChild(approvalLabel);
 const recovery=document.createElement("input");recovery.placeholder="保護対象の復旧計画";if(impact.tier===3)panel.appendChild(recovery);
 const confirm=document.createElement("button");confirm.type="button";confirm.textContent="確認して削除";panel.appendChild(confirm);
 const cancel=document.createElement("button");cancel.type="button";cancel.textContent="キャンセル";panel.appendChild(cancel);
 confirm.addEventListener("click",async()=>{
  if(!approval.checked){onResult({ok:false,error:new Error("explicit confirmation required")});return}
  const replacements=[];
  for(const dep of impact.dependents){
   const {action,replacement}=plans.get(dep.id);
   if(action.value==="未選択"||(action.value==="rebind"&&!replacement.value.trim())){onResult({ok:false,error:new Error("dependency plan incomplete: "+dep.id)});return}
   replacements.push({dependentId:dep.id,action:action.value,...(action.value==="rebind"?{toId:replacement.value.trim()}:{})});
  }
  try{const result=await controller.removeWithReview(record,()=>({approved:true,replacements,protectedApproval:impact.tier===3,recoveryPlan:recovery.value}));onResult({ok:true,result})}
  catch(error){onResult({ok:false,error})}
 });
 cancel.addEventListener("click",()=>onResult({ok:false,cancelled:true}));
 container.appendChild(panel);
 return {element:panel,impact,plans,approval,recovery,confirm,cancel};
}
