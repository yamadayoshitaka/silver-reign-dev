import {createEventDispatcher} from '../src/core/event-dispatcher.mjs';
import {transact,inspectDelete,validateRegistryState} from '../src/core/registry-crud.mjs';
const copy=x=>structuredClone(x);
export const STORAGE_KEY='silver-reign:mock30:test:v1';
const fail=x=>{throw Error(x)};
export function createMockStore(master,schema,fixtures,storage){
 let data=copy(fixtures),history=[],tombstones=[];
 try{const raw=storage?.getItem(STORAGE_KEY);if(raw){const saved=JSON.parse(raw);if(saved.environment==='test'){data=saved.data;history=saved.history||[];tombstones=saved.tombstones||[]}}}catch{}
 const kindDef=k=>master.records[k]||fail('未定義マスタ '+k);
 const rid=(k,r)=>r[kindDef(k).idField];
 const list=k=>copy(data[k]||[]);
 const find=(k,id)=>data[k]?.find(r=>rid(k,r)===id);
 const references=(kind,r)=>{
  const a=[];for(const f of kindDef(kind).fields){if(!f.targetMasterKind||r[f.fieldId]===undefined||r[f.fieldId]==='')continue;for(const id of [].concat(r[f.fieldId]))a.push({kind:f.targetMasterKind,id});}
  for(const f of master.policies.dynamicReferences.filter(x=>x.recordKind===kind&&x.kindField)){if(r[f.idField]&&r[f.kindField])a.push({kind:r[f.kindField],id:r[f.idField]});}
  if(kind==='map-revision')for(const p of r.snapshot||[])a.push(...references('placement',p));
  return a;
 };
 const normalized=()=>({records:Object.entries(data).flatMap(([kind,rs])=>rs.map(r=>({id:rid(kind,r),version:r.version,kind:'mock-'+kind,record:copy(r),references:references(kind,r).map(x=>x.id)}))),tombstones:copy(tombstones)});
 function validate(kind,r){
  const def=schema.$defs[kind]||fail('スキーマなし');if(r.environment!=='test')fail('テストデータ以外は禁止');
  for(const key of def.required||[])if(r[key]===undefined||r[key]===null||r[key]==='')fail('必須項目: '+key);
  for(const [key,value] of Object.entries(r)){const p=def.properties[key];if(!p)fail('未定義項目: '+key);if(p.const!==undefined&&value!==p.const)fail('値不正: '+key);if(p.enum&&!p.enum.includes(value))fail('選択値不正: '+key);if(p.type==='number'&&(!Number.isFinite(value)||value<(p.minimum??-Infinity)||value>(p.maximum??Infinity)))fail('数値不正: '+key);if(p.type==='integer'&&(!Number.isInteger(value)||value<(p.minimum??-Infinity)))fail('整数不正: '+key);if(p.type==='string'&&(typeof value!=='string'||value.length<(p.minLength??0)))fail('文字列不正: '+key);if(p.type==='boolean'&&typeof value!=='boolean')fail('真偽値不正: '+key);if(p.type==='array'&&(!Array.isArray(value)||value.length<(p.minItems??0)||value.length>(p.maxItems??Infinity)||p.items?.type==='number'&&value.some(x=>!Number.isFinite(x))))fail('配列不正: '+key);}
  for(const ref of references(kind,r))if(!find(ref.kind,ref.id))fail('参照未登録: '+ref.kind+' / '+ref.id);
  if(kind==='stage-placement'&&find('stage',r.stageId)?.continentId!==r.continentId)fail('大陸とステージの親ID不整合');
  if(kind==='placement'&&r.stageId&&!(r.scopeKind==='stage'&&r.stageId===r.scopeId))fail('ステージスコープ不整合');
  if(kind==='map-revision'&&r.snapshot.some(x=>x.scopeKind!==r.scopeKind||x.scopeId!==r.scopeId))fail('保存スコープ不整合');
  return true;
 }
 function sync(state,before,after,kind){const next={};for(const k of Object.keys(master.records))next[k]=[];for(const r of state.records){const k=r.kind.slice(5);next[k].push({...r.record,version:r.version});}data=next;tombstones=state.tombstones||[];history.push({kind,before,after,at:new Date().toISOString()});storage?.setItem(STORAGE_KEY,JSON.stringify({environment:'test',data,history,tombstones}));}
 function fresh(kind){const def=kindDef(kind), id='TEST-'+kind.toUpperCase()+'-'+(globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2));return {[def.idField]:id,version:1,environment:'test'};}
 function save(kind,r,expectedVersion){const key=rid(kind,r),before=find(kind,key);validate(kind,r);if(kind==='map-revision'&&before)fail('保存済み2Dスナップショットの変更禁止');const entry={id:key,version:r.version,kind:'mock-'+kind,record:copy(r),references:references(kind,r).map(x=>x.id)};const result=transact(normalized(),before?{type:'update',id:key,expectedVersion,patch:{record:entry.record,references:entry.references}}:{type:'create',record:entry});sync(result.state,before?copy(before):null,copy(r),kind);return copy(find(kind,key));}
 function impacts(kind,key){const n=normalized();return inspectDelete(n,key).dependents;}
 function remove(kind,key,expectedVersion,confirmed){if(!confirmed)fail('削除確認が必要');const before=find(kind,key);if(!before)fail('対象なし');if(kind==='map-revision')fail('保存履歴は削除不可');const imp=impacts(kind,key);if(imp.length)fail('参照中のため削除不可: '+imp.map(x=>x.id).join(', '));const result=transact(normalized(),{type:'delete',id:key,expectedVersion});sync(result.state,copy(before),null,kind);}
 function saveMap(scopeKind,scopeId){const snapshot=list('placement').filter(x=>x.scopeKind===scopeKind&&x.scopeId===scopeId);for(const p of snapshot)validate('placement',p);const revision=fresh('map-revision');Object.assign(revision,{scopeKind,scopeId,state:'saved',snapshot,sourceVersion:Math.max(1,...snapshot.map(x=>x.version))});return save('map-revision',revision);}
 function latestMap(scopeKind,scopeId){return list('map-revision').filter(r=>r.scopeKind===scopeKind&&r.scopeId===scopeId).at(-1)||null}
 validateRegistryState(normalized());
 return {list,find:(k,id)=>copy(find(k,id)),rid,fresh,save,remove,impacts,validate,saveMap,latestMap,history:()=>copy(history),references};
}
export function createMockDispatcher(master,handlers){
 const byEvent=new Map(master.events.map(e=>[e.id,e])),byFunc=new Map(master.functions.map(f=>[f.id,f]));
 const safe={};for(const p of master.programs)safe[p.handlerKey]=args=>{const e=byEvent.get(args.eventId),f=byFunc.get(e.functionId);if(args.payload.environment!=='test'||args.payload.screenId!==f.screenId)fail('テスト環境またはイベント元不正');const handler=handlers[p.handlerKey];if(typeof handler!=='function')fail('未登録ハンドラ '+p.handlerKey);return handler({...args,event:e,operation:f.operation});};
 return createEventDispatcher({events:master.events,programs:master.programs,handlers:safe});
}
