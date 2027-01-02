import {createEventDispatcher} from '../src/core/event-dispatcher.mjs';
import {transact,inspectDelete,validateRegistryState} from '../src/core/registry-crud.mjs';
const copy=x=>structuredClone(x);
export const STORAGE_KEY='silver-reign:mock30:test:v1';
const fail=x=>{throw Error(x)};
// Registered DEV2 copies are immutable source inputs. A versioned, test-only
// delta journal preserves user changes across reload without replacing the source.
export async function registeredTestStorageKey(data,cryptoImpl=globalThis.crypto){
 if(!cryptoImpl?.subtle)throw Error('テスト保存用のソース署名が利用できません');
 const bytes=new TextEncoder().encode(JSON.stringify(data));
 const digest=Array.from(new Uint8Array(await cryptoImpl.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return 'silver-reign:mock30:registered-test:v1:'+digest;
}
// Copy only a declared previous registered test scope, after the full new
// registry validates the delta. The old bytes remain available for recovery.
export function migrateRegisteredTestStorage({master,schema,fixtures,storage,storageKey,compatibleKeys=[]}){
 if(storage.getItem(storageKey)!==null)return false;
 for(const old of compatibleKeys){
  if(!/^silver-reign:mock30:registered-test:v1:[0-9a-f]{64}$/.test(old)||old===storageKey)throw Error('Invalid prior registered scope');
 }
 const found=compatibleKeys.map(key=>({key,value:storage.getItem(key)})).filter(r=>r.value!==null);
 if(!found.length)return false;
 if(found.length!==1)throw Error('複数の旧テスト保存があります。自動統合はしません');
 const raw=found[0].value,probe={getItem:()=>raw,setItem(){throw Error('Read-only migration validation')}};
 createMockStore(master,schema,fixtures,probe,{storageKey,deltaStorage:true});
 if(storage.getItem(storageKey)!==null)throw Error('REGISTRY_CONFLICT: 新しい保存が作成されました');
 storage.setItem(storageKey,raw);return true;
}
export function createMockStore(master,schema,fixtures,storage,{storageKey=STORAGE_KEY,deltaStorage=false}={}){
 if(deltaStorage&&!/^silver-reign:mock30:registered-test:v1:[0-9a-f]{64}$/.test(storageKey))fail('登録データ保存先のスコープ不正');
 let data=copy(fixtures),history=[],tombstones=[],lastStored=storage?.getItem(storageKey)??null;
 const kindDef=k=>master.records[k]||fail('未定義マスタ '+k);
 const rid=(k,r)=>r[kindDef(k).idField];
 const kinds=Object.keys(master.records),baseline=new Map(kinds.map(k=>[k,new Map((fixtures[k]||[]).map(r=>[rid(k,r),r]))]));
 // Saved revisions retain immutable full snapshots in RAM, but store only
 // their differences from the signed source placement set (not a prior revision).
 const sourceSnapshot=r=>(fixtures.placement||[]).filter(p=>p.scopeKind===r.scopeKind&&p.scopeId===r.scopeId);
 const compactRevision=r=>{
  const source=sourceSnapshot(r),base=new Map(source.map(p=>[rid('placement',p),p])),ids=new Set(r.snapshot.map(p=>rid('placement',p)));
  const removed=source.filter(p=>!ids.has(rid('placement',p))).map(p=>rid('placement',p)),upsert=r.snapshot.filter(p=>JSON.stringify(base.get(rid('placement',p)))!==JSON.stringify(p));
  const natural=[...source.filter(p=>ids.has(rid('placement',p))).map(p=>rid('placement',p)),...upsert.filter(p=>!base.has(rid('placement',p))).map(p=>rid('placement',p))],order=r.snapshot.map(p=>rid('placement',p));
  const {snapshot,...head}=r;
  return {...head,snapshotPatch:{baselineKey:storageKey,removed,upsert,...(natural.every((id,i)=>id===order[i])&&natural.length===order.length?{}:{order})}};
 };
 const expandRevision=r=>{
  if(!Object.hasOwn(r,'snapshotPatch'))return r; // legacy v1 full snapshots
  const {snapshotPatch:d,...head}=r;
  if(Object.hasOwn(head,'snapshot')||d?.baselineKey!==storageKey||!Array.isArray(d?.removed)||!Array.isArray(d?.upsert))fail('保存スナップショット差分不正');
  const source=sourceSnapshot(r),base=new Map(source.map(p=>[rid('placement',p),p])),removed=new Set(d.removed),updates=new Map();
  if(removed.size!==d.removed.length||[...removed].some(id=>!base.has(id)))fail('保存スナップショット削除ID不正');
  for(const p of d.upsert){const id=rid('placement',p);if(typeof id!=='string'||!id||updates.has(id)||removed.has(id)||p.scopeKind!==r.scopeKind||p.scopeId!==r.scopeId||p.environment!=='test')fail('保存スナップショット差分ID不正');updates.set(id,p)}
  let snapshot=[...source.filter(p=>!removed.has(rid('placement',p))).map(p=>updates.get(rid('placement',p))||p),...d.upsert.filter(p=>!base.has(rid('placement',p)))];
  if(Object.hasOwn(d,'order')){const rows=new Map(snapshot.map(p=>[rid('placement',p),p]));if(!Array.isArray(d.order)||d.order.length!==rows.size||new Set(d.order).size!==d.order.length||d.order.some(id=>!rows.has(id)))fail('保存スナップショット順序不正');snapshot=d.order.map(id=>rows.get(id))}
  return {...head,snapshot};
 };
 const encodeDelta=next=>{
  const result={};
  for(const k of kinds){const base=baseline.get(k),rows=next[k]||[],ids=new Set(rows.map(r=>rid(k,r))),removed=[...base.keys()].filter(id=>!ids.has(id)),upsert=rows.filter(r=>!base.has(rid(k,r))||JSON.stringify(base.get(rid(k,r)))!==JSON.stringify(r));
   if(removed.length||upsert.length)result[k]={removed,upsert:k==='map-revision'?upsert.map(compactRevision):upsert};
  }return result;
 };
 const restoreDelta=delta=>{
  if(!delta||typeof delta!=='object'||Array.isArray(delta))fail('登録テスト差分形式不正');
  for(const [k,d] of Object.entries(delta)){if(!baseline.has(k)||!Array.isArray(d?.removed)||!Array.isArray(d?.upsert))fail('登録テスト差分種別不正');
   const base=baseline.get(k),removed=new Set(d.removed);if(removed.size!==d.removed.length||[...removed].some(id=>!base.has(id)))fail('登録テスト差分削除ID不正');
   const updates=new Map();for(const raw of d.upsert){const r=k==='map-revision'?expandRevision(raw):raw;const id=rid(k,r);if(typeof id!=='string'||!id||r.environment!=='test'||updates.has(id)||removed.has(id))fail('登録テスト差分ID不正');updates.set(id,r)}
   const prior=(fixtures[k]||[]).filter(r=>!removed.has(rid(k,r))).map(r=>updates.get(rid(k,r))||r);
   const additions=[...updates.values()].filter(r=>!base.has(rid(k,r)));data[k]=copy([...prior,...additions]);
  }
 };
 if(lastStored){try{const saved=JSON.parse(lastStored);if(saved.environment!=='test')fail('テスト以外の保存値は禁止');
  if(deltaStorage){if(saved.format!=='registered-delta-v1')fail('登録テスト差分形式不正');restoreDelta(saved.delta)}
  else data=saved.data;
  history=saved.history||[];tombstones=saved.tombstones||[];
 }catch(e){if(deltaStorage)throw Error('登録テスト保存データを復元できません: '+e.message);data=copy(fixtures);history=[];tombstones=[];}}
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
 function sync(state,before,after,kind){const next={};for(const k of kinds)next[k]=[];for(const r of state.records){const k=r.kind.slice(5);next[k].push({...r.record,version:r.version});}
  const summarize=r=>deltaStorage&&kind==='map-revision'&&r?{...r,snapshot:undefined,snapshotCount:r.snapshot?.length??0}:r;
  const nextHistory=[...history,{kind,before:summarize(before),after:summarize(after),at:new Date().toISOString()}],nextTombstones=state.tombstones||[];
  if(storage){if((storage.getItem(storageKey)??null)!==lastStored)fail('REGISTRY_CONFLICT: 別タブでテストデータが更新されました。再読込してください');
   const record={environment:'test',history:nextHistory,tombstones:nextTombstones,...(deltaStorage?{format:'registered-delta-v1',delta:encodeDelta(next)}:{data:next})},serialized=JSON.stringify(record);
   // A quota or storage failure must not change in-memory records or report success.
   storage.setItem(storageKey,serialized);lastStored=serialized;
  }
  data=next;tombstones=nextTombstones;history=nextHistory;
 }
 function fresh(kind){const def=kindDef(kind), id='TEST-'+kind.toUpperCase()+'-'+(globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2));return {[def.idField]:id,version:1,environment:'test'};}
 function save(kind,r,expectedVersion){const key=rid(kind,r),before=find(kind,key);validate(kind,r);if(kind==='map-revision'&&before)fail('保存済み2Dスナップショットの変更禁止');const entry={id:key,version:r.version,kind:'mock-'+kind,record:copy(r),references:references(kind,r).map(x=>x.id)};const result=transact(normalized(),before?{type:'update',id:key,expectedVersion,patch:{record:entry.record,references:entry.references}}:{type:'create',record:entry});sync(result.state,before?copy(before):null,copy(r),kind);return copy(find(kind,key));}
 function impacts(kind,key){const n=normalized();return inspectDelete(n,key).dependents;}
 function remove(kind,key,expectedVersion,confirmed){if(!confirmed)fail('削除確認が必要');const before=find(kind,key);if(!before)fail('対象なし');if(kind==='map-revision')fail('保存履歴は削除不可');const imp=impacts(kind,key);if(imp.length)fail('参照中のため削除不可: '+imp.map(x=>x.id).join(', '));const result=transact(normalized(),{type:'delete',id:key,expectedVersion});sync(result.state,copy(before),null,kind);}
 function saveMap(scopeKind,scopeId){const snapshot=list('placement').filter(x=>x.scopeKind===scopeKind&&x.scopeId===scopeId);for(const p of snapshot)validate('placement',p);const revision=fresh('map-revision');Object.assign(revision,{scopeKind,scopeId,state:'saved',snapshot,sourceVersion:Math.max(1,...snapshot.map(x=>x.version))});return save('map-revision',revision);}
 function latestMap(scopeKind,scopeId){return list('map-revision').filter(r=>r.scopeKind===scopeKind&&r.scopeId===scopeId).at(-1)||null}
 validateRegistryState(normalized());
 if(deltaStorage&&lastStored)for(const [k,rows] of Object.entries(data))for(const r of rows)if(!baseline.get(k)?.has(rid(k,r))||JSON.stringify(baseline.get(k).get(rid(k,r)))!==JSON.stringify(r))validate(k,r);
 return {list,find:(k,id)=>copy(find(k,id)),rid,fresh,save,remove,impacts,validate,saveMap,latestMap,history:()=>copy(history),references};
}
export function createMockDispatcher(master,handlers){
 const byEvent=new Map(master.events.map(e=>[e.id,e])),byFunc=new Map(master.functions.map(f=>[f.id,f]));
 const safe={};for(const p of master.programs)safe[p.handlerKey]=args=>{const e=byEvent.get(args.eventId),f=byFunc.get(e.functionId);if(args.payload.environment!=='test'||args.payload.screenId!==f.screenId)fail('テスト環境またはイベント元不正');const handler=handlers[p.handlerKey];if(typeof handler!=='function')fail('未登録ハンドラ '+p.handlerKey);return handler({...args,event:e,operation:f.operation});};
 return createEventDispatcher({events:master.events,programs:master.programs,handlers:safe});
}
