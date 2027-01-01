// Synchronize only supplied changed development files. Existing IDs and historical records are retained.
import {readFile,writeFile,rename,unlink,mkdir,rmdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,relative,dirname,posix} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const inventoryPath='design/internal/asset-inventory.json';
const initialText=await readFile(resolve(root,inventoryPath),'utf8');
const inventory=JSON.parse(initialText);
const inventoryBefore=JSON.parse(initialText);
const byPath=new Map(inventory.records.map(x=>[x.path,x])),verified=new Map(inventory.verifiedFiles.map(x=>[x.path,x]));
const ids=new Set(inventory.records.map(x=>x.assetId));
const date=new Date().toISOString().slice(0,10);
// --git-changed derives the file list from the current Git worktree and a chosen base.
// Explicit paths remain supported for controlled single-file updates.
const args=process.argv.slice(2);
const gitChanged=args.includes('--git-changed');
const checkOnly=args.includes('--check');
const baseAt=args.indexOf('--base');
if(baseAt>=0&&!gitChanged)throw Error('--base requires --git-changed');
const base=baseAt>=0?args[baseAt+1]:undefined;
if(baseAt>=0&&(!base||base.startsWith('-')||!/^[a-zA-Z0-9_./^-]+$/.test(base)))throw Error('Invalid --base ref');
const excluded=new Set(['--git-changed','--check','--base',base]);
const explicit=args.filter(x=>!excluded.has(x));
// Reject deleted or untracked paths rather than silently inventing inventory records.
const invalidArgs=explicit.filter(x=>x.startsWith('--'));
if(invalidArgs.length)throw Error('Unknown arguments: '+invalidArgs.join(', '));
const gitPaths=gitChanged?execFileSync('git',['diff','--name-only','--diff-filter=ACMRT',base??'HEAD~1','HEAD'],{cwd:root,encoding:'utf8'}).split('\n').filter(Boolean):[];
const paths=[...new Set([...explicit,...gitPaths])].filter(p=>p!==inventoryPath).sort();
if(!paths.length){
 if(checkOnly&&gitChanged){console.log('Inventory verified: no changed assets (inventory-only commit)');process.exit(0)}
 throw Error('Supply repository-relative changed file paths');
}
const kind=p=>p.startsWith('tests/')?'test':p.endsWith('.glb')||p.endsWith('.glb.gz')?'glb':/\.(ogg|wav|mp3)$/.test(p)?'audio':p.endsWith('.json')?'json':p.endsWith('.md')?'document':p.endsWith('.yml')?'workflow':/\.(png|jpg|webp)$/.test(p)?'texture':'code';
let seq=Math.max(0,...[...ids].map(x=>+(x.match(/^FILE-(\d+)$/)?.[1]??0)));
const changed=new Map();
for(const p of paths){
 if(!p||p.startsWith('/')||p.includes('\\')||p.split('/').some(s=>s==='..'||s==='.')||relative(root,resolve(root,p))!==p)throw Error('Invalid path '+p);
 const bytes=await readFile(resolve(root,p)),sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
 let r=byPath.get(p),v=verified.get(p);const previous=r?.blobSha;
 if(!r){
  let assetId;do{assetId='FILE-'+String(++seq).padStart(3,'0')}while(ids.has(assetId));ids.add(assetId);
  r={assetId,kind:kind(p),repository:'yamadayoshitaka/silver-reign-dev',path:p,exists:true,version:1,dependencies:[],dependents:[],externalDesignIds:[],lifecycleStatus:'active',changeHistory:[]};
  inventory.records.push(r);byPath.set(p,r);
 }else if(previous!==sha)r.version=(r.version??1)+1;
 r.blobSha=sha;r.exists=true;r.contentMetadata={...r.contentMetadata,contentLength:bytes.length};
 if(previous!==sha)r.changeHistory=[...(r.changeHistory??[]),{event:previous?'updated-file':'added-file',date,previousBlobSha:previous??null,blobSha:sha,note:'New DEV change; CI verification pending'}];
 if(!v){v={path:p,kind:r.kind,exists:true,references:[]};inventory.verifiedFiles.push(v);verified.set(p,v)}
 Object.assign(v,{exists:true,blobSha:sha,contentLength:bytes.length,verifiedBy:'exact local Git blob hash'});
 changed.set(p,bytes);
}
// Preserve prior declared references; add exact relative imports/URLs that resolve to registered paths.
for(const [p,bytes] of changed){
 const r=byPath.get(p),v=verified.get(p);
 if(!/\.(mjs|js|json|html|md|yml|py)$/.test(p))continue;
 const content=bytes.toString('utf8');
 for(const m of content.matchAll(/['"]((?:\.\.?\/)+[^'"\s]+\.(?:mjs|js|json|html|md|glb|ogg|py))['"]/g)){
  const target=posix.normalize(posix.join(posix.dirname(p),m[1]));const t=byPath.get(target);
  if(!t||t===r||r.dependencies.some(d=>d.targetId===t.assetId))continue;
  r.dependencies.push({targetId:t.assetId,relation:'runtime-reference',required:true});
  t.dependents.push({targetId:r.assetId,relation:'referenced-by-file',required:true});
  v.references=[...new Set([...(v.references??[]),target])];
 }
}
// Always verify the full dependency graph before committing synchronized metadata.
const {validateInventory,reconcileInventoryReferences,assertActiveReferenceIntegrity}=await import('../src/core/inventory-integrity.mjs');
const normalized=reconcileInventoryReferences(inventory);
validateInventory(normalized);
assertActiveReferenceIntegrity(normalized);
const output=JSON.stringify(normalized,null,2)+'\n';
if(checkOnly){
 for(const p of paths){
 const oldRecord=inventoryBefore.records.find(x=>x.path===p);
 const newRecord=normalized.records.find(x=>x.path===p);
 const oldVerified=inventoryBefore.verifiedFiles.find(x=>x.path===p);
 const newVerified=normalized.verifiedFiles.find(x=>x.path===p);
 if(!oldRecord||!oldVerified||!newRecord||!newVerified||oldRecord.blobSha!==newRecord.blobSha||oldVerified.blobSha!==newVerified.blobSha||oldRecord.contentMetadata?.contentLength!==newRecord.contentMetadata?.contentLength||oldVerified.contentLength!==newVerified.contentLength)throw Error('Inventory synchronization required: '+p);
}
 console.log('Inventory verified:',paths.length);
}else{
 const lock=resolve(root,inventoryPath+'.lock'),tmp=resolve(root,inventoryPath+'.sync-'+process.pid);
 await mkdir(lock);
 try{
  if(await readFile(resolve(root,inventoryPath),'utf8')!==initialText)throw Error('Inventory changed concurrently');
  await writeFile(tmp,output,{flag:'wx'});
  await rename(tmp,resolve(root,inventoryPath));
 }catch(e){await unlink(tmp).catch(()=>{});throw e}
 finally{await rmdir(lock)}
 console.log('Synchronized',paths.length,'development files; pending CI');
}
