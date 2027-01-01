import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const script=new URL('../scripts/apply-inventory-mutations.mjs',import.meta.url).pathname;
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
