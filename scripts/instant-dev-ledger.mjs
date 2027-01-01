// Validate the immutable baseline, dependency graph and task evidence; plan a non-conflicting batch.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(import.meta.dirname,'..');
export const load=()=>({ledger:JSON.parse(readFileSync(resolve(root,'design/internal/new-dev-instant-ledger.json'))),parent:JSON.parse(readFileSync(resolve(root,'design/internal/new-dev-batch-ledger.json')))});
const must=(ok,msg)=>{if(!ok)throw Error(msg)};
const sha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const distinct=a=>new Set(a).size===a.length;
const overlap=(a,b)=>a===b||a.startsWith(b.replace(/\/$/,'')+'/')||b.startsWith(a.replace(/\/$/,'')+'/');
export function validate(ledger,parent){
 const {children,baseline}=ledger;
 must(ledger.targetRepository==='yamadayoshitaka/silver-reign-dev'&&ledger.targetBranch==='dev-walk3d','wrong target');
 must(ledger.baselineCommit==='e10b613631f8231059f39c2d0fafd2cca7e17d3d','changed baseline SHA');
 must(parent.workItems.length===45&&parent.qualityChecks.length===150,'parent counts');
 must(baseline.completedParentIds.length===25&&distinct(baseline.completedParentIds)&&baseline.passedQualityIds.length===110&&distinct(baseline.passedQualityIds),'baseline counts');
 const parents=new Map(parent.workItems.map(x=>[x.id,x])),qmap=new Map(parent.qualityChecks.map(x=>[x.id,x])),byId=new Map(children.map(x=>[x.id,x]));
 for(const id of baseline.completedParentIds)must(parents.get(id)?.status==='complete','baseline parent regressed '+id);
 for(const id of baseline.passedQualityIds)must(qmap.get(id)?.status==='passed','baseline quality regressed '+id);
 const remaining=parent.workItems.filter(x=>!baseline.completedParentIds.includes(x.id));
 must(remaining.length===20&&children.length===120&&ledger.childTotal===120&&byId.size===120,'child counts');
 const seen=new Set(),active=new Set();
 function visit(id){if(seen.has(id))return;must(!active.has(id),'cycle '+id);active.add(id);const c=byId.get(id);must(c,'unknown dependency '+id);for(const d of c.dependsOn)visit(d);active.delete(id);seen.add(id)}
 for(const p of remaining){
  const rows=children.filter(c=>c.parentId===p.id);must(rows.length===6,'six children required '+p.id);
  const qset=new Set(rows.flatMap(c=>c.qualityIds));
  for(const q of p.acceptanceIds.filter(q=>!baseline.passedQualityIds.includes(q)))must(qset.has(q),'uncovered pending '+q);
  if(p.status==='complete')must(rows.every(x=>x.status==='complete')&&p.acceptanceIds.every(q=>qmap.get(q)?.status==='passed'),'premature parent promotion '+p.id);
 }
 for(const c of children){
  must(remaining.some(p=>p.id===c.parentId)&&new RegExp('^'+c.parentId+'-S0[1-6]$').test(c.id),'invalid child '+c.id);
  must(ledger.groups[c.group]&&c.title&&c.implementation&&c.acceptance&&c.command&&c.workflows.length,'missing execution contract '+c.id);
  must(c.qualityIds.length&&distinct(c.qualityIds)&&c.qualityIds.every(q=>qmap.get(q)?.workId===c.parentId),'quality link '+c.id);
  must(c.externalDesignIds?.length&&distinct(c.externalDesignIds),'external design trace '+c.id);
  must(c.targetFiles.length&&distinct(c.targetFiles)&&c.targetFiles.every(p=>ledger.targetCatalog[p]&&!p.startsWith('/')&&!p.split('/').includes('..')),'bad target '+c.id);
  must(c.writeLocks.every(p=>c.targetFiles.includes(p))&&distinct(c.dependsOn),'locks/dependencies '+c.id);
  must(['pending','running','blocked','complete'].includes(c.status),'status '+c.id);
  visit(c.id);
  if(c.status==='blocked')must(typeof c.blockedReason==='string'&&c.blockedReason.trim(),'blocked reason '+c.id);
  if(c.status==='running')must(c.dependsOn.every(d=>byId.get(d)?.status==='complete'),'running with unmet dependency '+c.id);
  if(c.status==='complete'){
   must(c.dependsOn.every(d=>byId.get(d)?.status==='complete'),'completed with unmet dependency '+c.id);
   must(Array.isArray(c.evidence)&&c.evidence.some(e=>c.evidenceRequired.every(k=>Array.isArray(e[k])?e[k].length>0:!!e[k])&&sha(e.implementationCommit)&&sha(e.ciCommit)&&/^\d+$/.test(String(e.ciRunId))&&e.ciConclusion==='success'&&e.acceptanceResult==='passed'&&e.testResult==='passed'&&(!c.manualRequired||e.manualReview?.result==='passed')),'missing passing evidence '+c.id);
  }
 }
 const running=children.filter(c=>c.status==='running');
 for(let i=0;i<running.length;i++)for(let j=i+1;j<running.length;j++)must(running[i].group!==running[j].group&&!running[i].writeLocks.some(a=>running[j].writeLocks.some(b=>overlap(a,b))),'parallel write conflict');
 must(ledger.completedChildren===children.filter(c=>c.status==='complete').length,'child count drift');
 must(parent.completedWorkItems===parent.workItems.filter(p=>p.status==='complete').length&&parent.completedQualityChecks===parent.qualityChecks.filter(q=>q.status==='passed').length,'parent counters drift');
 return {parents:parent.completedWorkItems,quality:parent.completedQualityChecks,children:ledger.completedChildren,total:children.length};
}
export function readyBatch(ledger,limit=7){
 const byId=new Map(ledger.children.map(c=>[c.id,c]));
 const running=ledger.children.filter(c=>c.status==='running');
 const locks=running.flatMap(c=>c.writeLocks),groups=new Set(running.map(c=>c.group)),out=[];
 for(const c of ledger.children){
  if(out.length>=Math.max(0,limit-running.length))break;
  if(c.status!=='pending'||groups.has(c.group)||!c.dependsOn.every(d=>byId.get(d)?.status==='complete')||c.writeLocks.some(p=>locks.some(q=>overlap(p,q))))continue;
  out.push(c); groups.add(c.group);locks.push(...c.writeLocks);
 }
 return out;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const {ledger,parent}=load();const stats=validate(ledger,parent);
 const mode=process.argv[2];
 if(mode==='--ready')console.log(JSON.stringify(readyBatch(ledger).map(({id,group,title,targetFiles,writeLocks,dependsOn,command,workflows,acceptance,manualRequired})=>({id,group,title,targetFiles,writeLocks,dependsOn,command,workflows,acceptance,manualRequired})),null,2));
 else if(mode==='--task'){const c=ledger.children.find(c=>c.id===process.argv[3]);must(c,'unknown task');console.log(JSON.stringify(c,null,2))}
 else console.log('Instant DEV ledger validated:',JSON.stringify(stats));
}
