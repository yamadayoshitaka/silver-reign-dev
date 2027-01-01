// INF-10: reject unsupported infrastructure completion claims before running CI.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const ledger=JSON.parse(await readFile(resolve(root,'design/internal/new-dev-infrastructure-ledger.json'),'utf8'));
export function validateAcceptance(ledger){
 if(ledger?.schemaVersion!==1||ledger.total!==10||!Array.isArray(ledger.items)||ledger.items.length!==ledger.total)throw Error('INF10_INVALID_LEDGER');
 const ids=new Set();let complete=0;
 for(const item of ledger.items){
  if(!/^INF-(?:0[1-9]|10)$/.test(item.id)||ids.has(item.id)||!['complete','in_progress','pending'].includes(item.status))throw Error('INF10_INVALID_ITEM');
  ids.add(item.id);
  if(item.status==='complete'){
   complete++;
   const e=item.evidence;
   if(!e||!(/^[a-f0-9]{40}$/.test(e.verifiedCommit))||!Number.isSafeInteger(e.coreRunId)||!Number.isSafeInteger(e.androidRunId)||!Array.isArray(e.designPaths)||!e.designPaths.includes('design/internal/asset-inventory.json'))throw Error('INF10_MISSING_EVIDENCE: '+item.id);
  }
 }
 if(complete!==ledger.completed)throw Error('INF10_COMPLETION_MISMATCH');
 if(ids.size!==10||Array.from({length:10},(_,i)=>'INF-'+String(i+1).padStart(2,'0')).some(id=>!ids.has(id)))throw Error('INF10_MISSING_ITEM');
 if(ledger.scope?.repository!=='yamadayoshitaka/silver-reign-dev'||ledger.scope?.branch!=='dev-walk3d')throw Error('INF10_WRONG_TARGET');
 if(ledger.ciEvidence?.conclusion!=='success'||!Number.isSafeInteger(ledger.ciEvidence.coreRunId)||!Number.isSafeInteger(ledger.ciEvidence.androidRunId))throw Error('INF10_INVALID_CI_EVIDENCE');
 if(ledger.scope?.productionDeployment!==false||!['legacy DEV','DEV2','mannequin'].every(x=>ledger.scope?.protected?.includes(x)))throw Error('INF10_PROTECTED_SCOPE');
 return {complete,total:ledger.total};
}
if(process.argv[1]&&resolve(process.argv[1])===resolve(import.meta.filename))console.log(JSON.stringify(validateAcceptance(ledger)));
