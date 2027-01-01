import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const script=new URL('../scripts/apply-inventory-mutations.mjs',import.meta.url).pathname;
import {createBrowserRegistryStore} from '../src/ui/browser-registry-store.mjs';
const rec=id=>({assetId:id,kind:'json',repository:'test/repo',path:id+'.json',exists:false,dependencies:[],dependents:[],externalDesignIds:[],lifecycleStatus:'draft',version:1});
test('batch persistence dry run, atomic write, duplicate rollback and exclusive lock',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'registry-test-'));
 const registry=join(dir,'inventory.json'),request=join(dir,'operations.json');
 const before={schemaVersion:1,records:[rec('a')]};
 const env={...process.env,NODE_ENV:'test',INVENTORY_TEST_FILE:registry};
 const run=(write=false)=>execFileSync(process.execPath,[script,request],{env:{...env,INVENTORY_MUTATION_DRY_RUN:write?'0':'1'},encoding:'utf8'});
 try{
  await writeFile(registry,JSON.stringify(before)+'\n');
  await writeFile(request,JSON.stringify({operations:[{operation:'create',record:rec('b')}]}));
  assert.match(run(),/"dryRun": true/);
  assert.equal(JSON.parse(await readFile(registry,'utf8')).records.length,1);
  assert.match(run(true),/"saved": true/);
  assert.equal(JSON.parse(await readFile(registry,'utf8')).records.length,2);
  assert.throws(()=>run(true));
  assert.equal(JSON.parse(await readFile(registry,'utf8')).records.length,2);
  assert.equal((await readFile(registry,'utf8')).includes('"assetId": "c"'),false);
  await writeFile(request,JSON.stringify({operations:[{operation:'create',record:rec('c')},{operation:'create',record:rec('c')}]}));
  assert.throws(()=>run(true));
  assert.equal(JSON.parse(await readFile(registry,'utf8')).records.length,2);
  await writeFile(request,JSON.stringify({operations:[{operation:'create',record:rec('c')}]}));
  await mkdir(registry+'.lock');
  assert.throws(()=>run(true));
  assert.throws(()=>execFileSync(process.execPath,[script,request],{env:{...env,INVENTORY_MUTATION_DRY_RUN:'0',INVENTORY_LOCK_RETRIES:'2'},encoding:'utf8'}));
  assert.equal(JSON.parse(await readFile(registry,'utf8')).records.length,2);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('browser shared draft translates into persistent inventory create with dry-run and explicit save',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'shared-draft-'));
 const registry=join(dir,'inventory.json'),request=join(dir,'request.json');
 const env={...process.env,NODE_ENV:'test',INVENTORY_TEST_FILE:registry};
 const run=write=>execFileSync(process.execPath,[script,request],{env:{...env,INVENTORY_MUTATION_DRY_RUN:write?'0':'1'},encoding:'utf8'});
 try{
  await writeFile(registry,JSON.stringify({schemaVersion:1,records:[]}));
  await writeFile(request,JSON.stringify({format:'silver-reign-shared-operations',schemaVersion:1,source:'browser-local-draft',applied:false,operations:[{type:'create',record:{...rec('MAT-1'),id:'MAT-1'}}]}));
  assert.match(run(false),/"dryRun": true/);
  assert.equal(JSON.parse(await readFile(registry,'utf8')).records.length,0);
  assert.match(run(true),/"saved": true/);
  assert.equal(JSON.parse(await readFile(registry,'utf8')).records[0].assetId,'MAT-1');
 }finally{await rm(dir,{recursive:true,force:true})}
});
test('browser-only shared drafts fail closed without writing inventory',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'shared-reject-'));
 const registry=join(dir,'inventory.json'),request=join(dir,'request.json');
 try{
  const initial=JSON.stringify({schemaVersion:1,records:[]});await writeFile(registry,initial);
  await writeFile(request,JSON.stringify({format:'silver-reign-shared-operations',schemaVersion:1,source:'browser-local-draft',applied:false,operations:[{type:'create',record:{id:'A',kind:'material',references:[]}}]}));
  assert.throws(()=>execFileSync(process.execPath,[script,request],{env:{...process.env,NODE_ENV:'test',INVENTORY_TEST_FILE:registry,INVENTORY_MUTATION_DRY_RUN:'0'},encoding:'utf8'}));
  assert.equal(await readFile(registry,'utf8'),initial);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('sequential shared draft updates enforce versions across the same batch',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'shared-sequential-'));
 const registry=join(dir,'inventory.json'),request=join(dir,'request.json');
 const env={...process.env,NODE_ENV:'test',INVENTORY_TEST_FILE:registry,INVENTORY_MUTATION_DRY_RUN:'0'};
 const run=()=>execFileSync(process.execPath,[script,request],{env,encoding:'utf8'});
 try{
  const initial=JSON.stringify({schemaVersion:1,records:[rec('A')]});await writeFile(registry,initial);
  const batch={format:'silver-reign-shared-operations',schemaVersion:1,source:'browser-local-draft',applied:false,operations:[{type:'update',id:'A',expectedVersion:1,patch:{kind:'material'}},{type:'update',id:'A',expectedVersion:2,patch:{kind:'texture'}}]};
  await writeFile(request,JSON.stringify(batch));assert.match(run(),/"saved": true/);
  const saved=JSON.parse(await readFile(registry,'utf8'));assert.equal(saved.records[0].version,3);assert.equal(saved.records[0].kind,'texture');
  await writeFile(registry,initial);batch.operations[1].expectedVersion=1;await writeFile(request,JSON.stringify(batch));
  assert.throws(run);assert.equal(await readFile(registry,'utf8'),initial);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('persistent mutation entrypoint rejects unknown envelope and oversized batches',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'request-guard-'));
 const registry=join(dir,'inventory.json'),request=join(dir,'request.json');
 const initial=JSON.stringify({schemaVersion:1,records:[]});
 const env={...process.env,NODE_ENV:'test',INVENTORY_TEST_FILE:registry,INVENTORY_MUTATION_DRY_RUN:'0'};
 const run=()=>execFileSync(process.execPath,[script,request],{env,encoding:'utf8',stdio:'pipe'});
 try{
  await writeFile(registry,initial);
  await writeFile(request,JSON.stringify({format:'unknown',operations:[{operation:'create',record:rec('A')}]}));assert.throws(run);
  await writeFile(request,JSON.stringify({operations:Array.from({length:1001},()=>({operation:'delete',record:'A'}))}));assert.throws(run);
  await writeFile(request,JSON.stringify({format:'silver-reign-shared-operations',schemaVersion:1,source:'browser-local-draft',applied:false,operations:[{type:'create',record:{...rec('A'),id:'A'},unexpected:true}]}));assert.throws(run);
  assert.equal(await readFile(registry,'utf8'),initial);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('shared draft delete requires explicit approval and matching version',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'delete-guard-'));
 const registry=join(dir,'inventory.json'),request=join(dir,'request.json');
 const initial=JSON.stringify({schemaVersion:1,records:[rec('A')]});
 const env={...process.env,NODE_ENV:'test',INVENTORY_TEST_FILE:registry,INVENTORY_MUTATION_DRY_RUN:'0'};
 const run=()=>execFileSync(process.execPath,[script,request],{env,encoding:'utf8',stdio:'pipe'});
 try{
  await writeFile(registry,initial);
  const draft={format:'silver-reign-shared-operations',schemaVersion:1,source:'browser-local-draft',applied:false,operations:[{type:'delete',id:'A',expectedVersion:1}]};
  await writeFile(request,JSON.stringify(draft));assert.throws(run);assert.equal(await readFile(registry,'utf8'),initial);
  draft.confirmDestructive=true;draft.operations[0].expectedVersion=2;await writeFile(request,JSON.stringify(draft));assert.throws(run);
  draft.operations[0].expectedVersion=1;await writeFile(request,JSON.stringify(draft));assert.match(run(),/"saved": true/);
  assert.equal(JSON.parse(await readFile(registry,'utf8')).records[0].lifecycleStatus,'deleted');
 }finally{await rm(dir,{recursive:true,force:true})}
});

test('browser shared draft export persists through the real inventory CLI and rejects duplicate replay',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'browser-to-inventory-'));
 const registry=join(dir,'inventory.json'),request=join(dir,'request.json');
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 const browser=createBrowserRegistryStore({storage,key:'integrated'});
 const env={...process.env,NODE_ENV:'test',INVENTORY_TEST_FILE:registry,INVENTORY_MUTATION_DRY_RUN:'0'};
 try{
  await writeFile(registry,JSON.stringify({schemaVersion:1,records:[]}));
  await browser.apply({type:'create',record:{id:'MAT-INTEGRATED',kind:'material',references:[]}});
  const assetMetadata={'MAT-INTEGRATED':{repository:'yamadayoshitaka/silver-reign-dev',path:'assets/MAT-INTEGRATED.json',dependencies:[],dependents:[],externalDesignIds:[]}};
  const draft=await browser.exportSharedOperations({assetMetadata,confirmRemoteCommit:true});
  await writeFile(request,draft);
  assert.match(execFileSync(process.execPath,[script,request],{env,encoding:'utf8'}),/"saved": true/);
  const saved=JSON.parse(await readFile(registry,'utf8'));
  assert.equal(saved.records.length,1);assert.equal(saved.records[0].assetId,'MAT-INTEGRATED');assert.equal(saved.records[0].path,'assets/MAT-INTEGRATED.json');
  assert.throws(()=>execFileSync(process.execPath,[script,request],{env,stdio:'pipe'}));
  assert.deepEqual(JSON.parse(await readFile(registry,'utf8')),saved);
  assert.equal(JSON.parse(await browser.exportSharedOperations()).operations.length,1);
 }finally{await rm(dir,{recursive:true,force:true})}
});
