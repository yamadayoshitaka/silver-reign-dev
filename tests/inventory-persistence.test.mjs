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
