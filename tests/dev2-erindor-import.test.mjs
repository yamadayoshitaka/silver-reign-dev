import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {importDev2Erindor} from "../src/core/dev2-erindor-import.mjs";
import {buildTerrainLayer1,sampleTerrainHeight} from "../src/core/terrain-layer1.mjs";
const folder=new URL("../data/migration/dev2-erindor/",import.meta.url);
const read=name=>JSON.parse(readFileSync(new URL(name+".json",folder)));
const input={
  bases:read("erindor-natural-base-placements"),sectors:read("erindor-800-sectors"),
  roads:read("erindor-stage-road-network"),locations:read("erindor-location-route-coordinate-registry"),
  manifest:read("source-manifest")
};
const imported=importDev2Erindor(input);

test("four archived DEV2 files are the exact pinned Git blobs",()=>{
  for(const f of input.manifest.sourceFiles){
    const bytes=readFileSync(new URL("../"+f.localPath,import.meta.url));
    const sha=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
    assert.equal(bytes.length,f.bytes);
    assert.equal(sha,f.blobSha);
  }
});

test("source map retains all 800 sectors, 105 roads and every saved forest/layer-3 ID",()=>{
  assert.deepEqual(imported.counts,{sectors:800,bases:800,materials:800,layer3Definitions:3019,forestDefinitions:3010,
    roads:105,stages:86,locations:35,routes:13});
  assert.equal(imported.sourceHeightfield.width,41);
  assert.equal(imported.sourceHeightfield.depth,21);
  assert.deepEqual(imported.sourceHeightfield.heights,input.bases.sharedVertexGrid.heightsM.flat());
  assert.equal(new Set(imported.idMap.layer3).size,3019);
  assert.deepEqual(imported.idMap.layer3,input.bases.basePlacements.flatMap(p=>p.surfaceObjectPlacements.map(s=>s.placementId)));
  assert.equal(imported.provenance.qualityStatus,"migration-candidate");
  assert.ok(imported.unresolvedAssetIds.includes("ERD_FOREST_TEXTURE_CLUSTER_V1"));
});

test("derived coastline, islands, inland elevations and L1 collision match DEV2 reference samples",()=>{
  assert.equal(imported.heightfield.width,321);
  assert.equal(imported.heightfield.depth,161);
  assert.equal(imported.heightfield.cellSizeMeters,32);
  assert.equal(imported.seaLevelMeters,-5);
  assert.equal(imported.oceanFloorMeters,-18);
  const l=buildTerrainLayer1({baseMaster:{id:"TEST-NEW-BASE"},heightfield:imported.heightfield,revision:1});
  assert.equal(l.vertices.length,321*161);
  // Reference values observed using pinned DEV2 terrain math offline; old code is not a dependency.
  for(const [x,z,expected] of [[0,0,-18],[10240,5120,-18],[5120,2560,339],[4992,2432,329.2666015625],
    [1024,614.4,24],[9216,614.4,33],[1200,4550,27.566390709222517],[9318.4,4505.6,19.87542356546507],
    [4000,2017,359.59814374148846],[500,2400,-17.99241705510699],[10000,2600,-17.340207823046242],
    [5120,128,-15.028458416814512]]){
    assert.ok(Math.abs(sampleTerrainHeight(l.collider,x,z)-expected)<1e-8,"reference height "+x+","+z);
  }
  assert.equal(l.vertices[0][0],0);
  assert.equal(l.vertices.at(-1)[0],10240);
  assert.equal(l.vertices.at(-1)[2],5120);
});

test("test spawn is the existing mapped provisional road junction, not a synthetic location",()=>{
  const spawn=imported.spawn;
  const stage=input.roads.stages.find(s=>s.id===spawn.stageId);
  assert.equal(spawn.testOnly,true);
  assert.deepEqual([spawn.stageId,spawn.sectorId,spawn.x,spawn.z],[stage.id,stage.sectorId,stage.x,stage.z]);
  assert.equal(spawn.y,329.2666015625);
  assert.ok(spawn.y>imported.seaLevelMeters);
  assert.ok(spawn.slopeDegrees<input.manifest.testSpawn.maxSlopeDegrees);
});

test("reject corrupt shared corners and unresolved road references",()=>{
  const bad1=structuredClone(input);
  bad1.bases.basePlacements[0].geometry.cornerHeightsM[0]=9;
  assert.throws(()=>importDev2Erindor(bad1),/shared edge mismatch/);
  const bad2=structuredClone(input);
  bad2.roads.roads[0].toStageId="MISSING";
  assert.throws(()=>importDev2Erindor(bad2),/invalid road/);
});

test("actual saved Erindor junction supports four-direction walking without ground penetration", async()=>{
 const {spawnTerrainActor,stepTerrainActor,terrainSupport}=await import("../src/core/terrain-locomotion.mjs");
 const runtime=JSON.parse(readFileSync(new URL("../design/walk3d-runtime-masters.json",import.meta.url)));
 const p=runtime.physicsPolicy;
 const l=buildTerrainLayer1({baseMaster:runtime.baseMaster,heightfield:imported.heightfield,revision:1,policy:{physicsPolicyId:p.id}});
 let actor=spawnTerrainActor(l.collider,imported.spawn,p);
 for(const input of [{x:0,y:-1},{x:0,y:1},{x:1,y:0},{x:-1,y:0}]){
  const start={...actor};
  for(let i=0;i<30;i++){
   actor=stepTerrainActor(l.collider,actor,input,.05,p);
   assert.ok(actor.grounded);
   assert.ok(actor.footY>=terrainSupport(l.collider,actor.x,actor.z,p).footY-1e-8);
  }
  assert.ok(Math.abs(actor.x-start.x-input.x*4.8)<1e-8);
  assert.ok(Math.abs(actor.z-start.z-input.y*4.8)<1e-8);
 }
});
