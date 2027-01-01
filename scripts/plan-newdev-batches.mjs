import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const ledgerPath=new URL('../design/internal/new-dev-instant-ledger.json',import.meta.url);
export function planBatches(ledger,{maxBatch=ledger.executionPolicy?.maxBatch??7}={}){
 if(!Number.isSafeInteger(maxBatch)||maxBatch<1)throw Error('Invalid batch limit');
 const all=new Map(ledger.children.map(x=>[x.id,x]));
 if(all.size!==ledger.children.length)throw Error('Duplicate child ID');
 for(const c of all.values())for(const d of c.dependsOn??[])if(!all.has(d))throw Error('Unknown dependency '+d);
 const done=new Set(ledger.children.filter(x=>x.status==='complete').map(x=>x.id));
 const pending=new Set(ledger.children.filter(x=>x.status==='pending').map(x=>x.id));
 const waves=[];
 while(pending.size){
  const eligible=[...pending].map(id=>all.get(id)).filter(c=>(c.dependsOn??[]).every(d=>done.has(d))).sort((a,b)=>a.id.localeCompare(b.id));
  if(!eligible.length)break;
  const selected=[],locks=new Set();
  for(const c of eligible){
   const paths=c.writeLocks?.length?c.writeLocks:c.targetFiles??[];
   if(paths.some(p=>locks.has(p)))continue;
   selected.push(c);paths.forEach(p=>locks.add(p));
   if(selected.length>=maxBatch)break;
  }
  if(!selected.length)throw Error('No nonconflicting eligible tasks');
  waves.push({wave:waves.length+1,ids:selected.map(c=>c.id),groups:[...new Set(selected.map(c=>c.group))],commands:[...new Set(selected.map(c=>c.command).filter(Boolean))],lockedFiles:[...locks].sort(),requiresCi:true,autoComplete:false});
  for(const c of selected){pending.delete(c.id);done.add(c.id)}
 }
 const blocked=ledger.children.filter(c=>c.status==='blocked').map(c=>c.id);
 const deferred=[...pending].sort();
 return {baselineCompleted:ledger.children.filter(c=>c.status==='complete').length,waves,blocked,deferred,plannedCount:waves.reduce((n,w)=>n+w.ids.length,0),policy:'Planning only. Simulated wave completion is not evidence; promote only after implementation, acceptance, dual CI and inventory sync.'};
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const ledger=JSON.parse(readFileSync(ledgerPath,'utf8'));
 const limit=process.argv[2]===undefined?undefined:Number(process.argv[2]);
 process.stdout.write(JSON.stringify(planBatches(ledger,limit===undefined?{}:{maxBatch:limit}),null,2)+'\n');
}
