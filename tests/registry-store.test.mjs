import test from "node:test";import assert from "node:assert/strict";import {mkdtemp,rm} from "node:fs/promises";import {tmpdir} from "node:os";import {join} from "node:path";import {createRegistryStore} from "../src/core/registry-store.mjs";
test("create and update survive reopening JSON store",async()=>{const dir=await mkdtemp(join(tmpdir(),"sr-reg-"));try{const file=join(dir,"nested","registry.json");const a=createRegistryStore(file);await a.apply({type:"create",record:{id:"MAT-A",references:[]}});const b=createRegistryStore(file);assert.equal((await b.apply({type:"read",id:"MAT-A"})).version,1);await b.apply({type:"update",id:"MAT-A",expectedVersion:1,patch:{name:"stone"}});assert.equal((await a.apply({type:"read",id:"MAT-A"})).name,"stone")}finally{await rm(dir,{recursive:true,force:true})}});
test("concurrent writes in one store are serialized",async()=>{const dir=await mkdtemp(join(tmpdir(),"sr-reg-"));try{const store=createRegistryStore(join(dir,"registry.json"));await Promise.all(Array.from({length:8},(_,i)=>store.apply({type:"create",record:{id:"A"+i,references:[]}})));assert.equal((await store.read()).records.length,8)}finally{await rm(dir,{recursive:true,force:true})}});

test("concurrent writes from independent store instances do not lose records",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"sr-reg-shared-"));
 try{
  const file=join(dir,"registry.json");
  const stores=Array.from({length:12},()=>createRegistryStore(file));
  await Promise.all(stores.map((store,i)=>store.apply({type:"create",record:{id:"CROSS-"+i,references:[]}})));
  const records=(await stores[0].read()).records;
  assert.equal(records.length,12);
  assert.equal(new Set(records.map(r=>r.id)).size,12);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test("concurrent separate Node processes preserve every registry write",async()=>{
 const {execFile}=await import("node:child_process");
 const {promisify}=await import("node:util");
 const run=promisify(execFile),dir=await mkdtemp(join(tmpdir(),"sr-reg-process-"));
 try{
  const file=join(dir,"registry.json"),moduleUrl=new URL("../src/core/registry-store.mjs",import.meta.url).href;
  await Promise.all(Array.from({length:5},(_,i)=>run(process.execPath,["--input-type=module","-e",`import {createRegistryStore} from ${JSON.stringify(moduleUrl)};await createRegistryStore(${JSON.stringify(file)}).apply({type:"create",record:{id:"PROC-${i}",references:[]}})`])));
  assert.equal((await createRegistryStore(file).read()).records.length,5);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test("registry lock cannot be stolen while a separate writer owns it",async()=>{
 const {mkdir,utimes}=await import("node:fs/promises");
 const dir=await mkdtemp(join(tmpdir(),"sr-reg-locked-"));
 try{
  const file=join(dir,"registry.json"),lock=file+".lock";
  await mkdir(lock);
  const old=new Date(Date.now()-120000);await utimes(lock,old,old);
  const store=createRegistryStore(file);
  const pending=store.apply({type:"create",record:{id:"LOCKED",references:[]}});
  await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal((await store.read()).records.length,0);
  await rm(lock,{recursive:true,force:true});
  await pending;
  assert.equal((await store.read()).records.length,1);
 }finally{await rm(dir,{recursive:true,force:true})}
});

test("orphaned process lock recovers after owner exits",async()=>{
 const {spawn}=await import("node:child_process");
 const {stat,readFile}=await import("node:fs/promises");
 const dir=await mkdtemp(join(tmpdir(),"sr-orphan-"));
 try{
  const path=join(dir,"registry.json");
  const url=new URL("../src/core/registry-store.mjs",import.meta.url).href;
  const code=`import {withFileLock} from ${JSON.stringify(url)};await withFileLock(${JSON.stringify(path)},()=>new Promise(()=>setInterval(()=>{},1000)));`;
  const child=spawn(process.execPath,["--input-type=module","-e",code],{stdio:"ignore"});
  let locked=false;
  for(let i=0;i<100;i++){try{const owner=JSON.parse(await readFile(path+".lock/owner.json","utf8"));if(owner.pid===child.pid){locked=true;break}}catch{await new Promise(r=>setTimeout(r,20))}}
  assert.equal(locked,true);const exited=new Promise(resolve=>child.once("exit",resolve));child.kill("SIGKILL");
  await exited;
  await new Promise(r=>setTimeout(r,2100));
  const {withFileLock}=await import("../src/core/registry-store.mjs");
  assert.equal(await withFileLock(path,async()=>42),42);
  await assert.rejects(stat(path+".lock"),{code:"ENOENT"});
 }finally{await rm(dir,{recursive:true,force:true})}
});
