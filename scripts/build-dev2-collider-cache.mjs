// Batch derivation for the saved registered 2D revision. No DEV2 repository
// writes, no invented sources, no remote runtime dependency. Optional exported
// map revision input: node scripts/build-dev2-collider-cache.mjs [revision.json] [output.json]
import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {loadRegisteredDev2Catalog} from '../src/core/load-dev2-registered-catalog.mjs';
import {planRegisteredDev2Scene,generateDetailInstances} from '../src/core/registered-dev2-scene-plan.mjs';
import {generateRegisteredRailInstances,buildRegisteredBaseColliders} from '../src/core/registered-base-colliders.mjs';
const root=new URL('../',import.meta.url),bytes=p=>readFile(new URL(p,root)),json=async p=>JSON.parse(await bytes(p)),sha=b=>createHash('sha256').update(b).digest('hex');
const catalog=await loadRegisteredDev2Catalog(json),data=catalog.data,canonical=data['map-revision'][0];
const revision=process.argv[2]?JSON.parse(await readFile(resolve(process.argv[2]))):canonical;
if(revision.state!=='saved'||revision.scopeId!==canonical.scopeId||typeof revision.revisionId!=='string'||!revision.revisionId.trim()||!Array.isArray(revision.snapshot))throw Error('Saved 2D revision with stable revisionId required');
const byId=new Map(revision.snapshot.map(p=>[p.instanceId,p]));
// All protected source placement identities remain attached to the same master
// even when a supported 2D placement transform/condition has been edited.
for(const original of canonical.snapshot){const row=byId.get(original.instanceId);if(!row||row.masterId!==original.masterId)throw Error('Protected placement missing/replaced: '+original.instanceId)}
const store={find:(kind,id)=>kind==='map-revision'?revision.revisionId===id?revision:null:data[kind]?.find(r=>Object.values(r).includes(id)),list:kind=>data[kind]??[]};
const g=catalog.geometry,focus={x:g.originX+g.columns*g.sectorSizeMeters/2,z:g.originZ+g.rows*g.sectorSizeMeters/2};
const plan=planRegisteredDev2Scene({store,catalog,revision,focus});
const profile=await json('design/dev2-world-runtime-profile.json'),policy=profile.collision;
const fullPlan={...plan,policy:{...plan.policy,detailRadiusMeters:Math.hypot(g.columns,g.rows)*g.sectorSizeMeters,maxVegetationInstances:Number.MAX_SAFE_INTEGER,maxRailInstances:Number.MAX_SAFE_INTEGER}};
const detail=generateDetailInstances(fullPlan),rails=generateRegisteredRailInstances(fullPlan,policy),railBoundsByPath=new Map();
const manifest=await json('data/migration/dev2-erindor/runtime-asset-manifest.json');
for(const path of rails.keys()){
 const binary=await bytes(path),record=manifest.files.find(f=>f.localPath===path);
 if(!record||binary.toString('ascii',0,4)!=='glTF'||sha(binary)!==record.sha256)throw Error('Rail binary hash missing/mismatch: '+path);
 const document=JSON.parse(binary.toString('utf8',20,20+binary.readUInt32LE(12)));
 if(!document.nodes.every(n=>n.mesh!==undefined&&!n.children&&!n.translation&&!n.rotation&&!n.scale&&!n.matrix))throw Error('Rail GLB hierarchy needs registered transform support: '+path);
 const a=document.meshes.flatMap(m=>m.primitives.map(p=>document.accessors[p.attributes.POSITION])),span=i=>Math.max(...a.map(x=>x.max[i]))-Math.min(...a.map(x=>x.min[i]));
 railBoundsByPath.set(path,{spanX:span(0),spanY:span(1),spanZ:span(2)});
}
const index=buildRegisteredBaseColliders({plan:fullPlan,detail,rails,policy,materialIds:new Set(data.material.map(m=>m.materialId)),railBoundsByPath});
const rows=index.list();
const summary={schemaVersion:1,status:'test-only-derived',revisionId:revision.revisionId,revisionHash:sha(JSON.stringify(revision)),policyId:policy.id,policyHash:sha(JSON.stringify(policy)),sourceCommit:catalog.imported.provenance.commitSha,protectedCounts:plan.counts,forestDefinitions:catalog.imported.counts.forestDefinitions,vegetationInstances:detail.count,railInstances:[...rails.values()].flat().length,solidComponents:rows.length,coveredBasePlacements:new Set(rows.map(r=>r.baseInstanceId)).size,terrainCollider:{type:plan.collider.type,width:plan.collider.width,depth:plan.collider.depth,cellSizeMeters:plan.collider.cellSizeMeters},limitations:'World-wide derived test collider cache; near-detail viewer material/geometry streaming and full collision-engine support still required.'};
const payload={...summary,bases:Object.fromEntries(plan.cells.map(c=>[c.instanceId,index.forBase(c.instanceId)])),terrain:plan.collider};
const out=resolve(process.argv[3]??'build/dev2-world/collider-cache.json');
await mkdir(dirname(out),{recursive:true});
const tmp=out+'.tmp-'+process.pid;await writeFile(tmp,JSON.stringify(payload)+'\n');await rename(tmp,out);
console.log(JSON.stringify({...summary,output:out},null,2));
