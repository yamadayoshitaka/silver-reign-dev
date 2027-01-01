import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateSceneMeasurement,compareSceneMeasurements} from '../src/core/performance-measurement.mjs';
const protocol=JSON.parse(readFileSync(new URL('../design/mobile-usability-audit.json',import.meta.url))).performanceMeasurementProtocol;
const a={deviceModel:'Pixel 8a',osVersion:'Android',browserVersion:'Chrome',viewportWidthCssPx:360,viewportHeightCssPx:800,devicePixelRatio:2,stageId:'ERINDOR',stageRevision:1,cameraX:1,cameraY:2,cameraZ:3,drawDistanceMeters:100,lodProfileId:'LOD-1',weatherId:'clear',timeOfDay:'noon',sampleDurationSeconds:60,fpsP50:45,fpsP95FrameTimeMs:30,gpuMemoryEstimateMb:200};
test('registered scene benchmark requires all measured fields',()=>{
 assert.equal(validateSceneMeasurement(a,protocol).fpsP50,45);
 assert.throws(()=>validateSceneMeasurement({...a,stageRevision:null},protocol),/Missing benchmark field/);
 assert.throws(()=>validateSceneMeasurement({...a,fpsP50:NaN},protocol),/Invalid benchmark metric/);
});
test('only identical scene conditions can be compared',()=>{
 assert.deepEqual(compareSceneMeasurements(a,{...a,fpsP50:50},protocol),{comparable:true,differences:[],deltaFpsP50:5});
 const r=compareSceneMeasurements(a,{...a,cameraZ:4},protocol);
 assert.equal(r.comparable,false);assert.deepEqual(r.differences,['cameraZ']);assert.equal(r.deltaFpsP50,null);
});

test('rejects invented or implausible benchmark values',()=>{
 assert.throws(()=>validateSceneMeasurement({...a,fpsP50:Infinity},protocol),/Invalid benchmark metric/);
 assert.throws(()=>validateSceneMeasurement({...a,fpsP50:10000},protocol),/Implausible benchmark metric/);
});

test('benchmark protocol rejects empty and malformed required-field names',()=>{
 assert.throws(()=>validateSceneMeasurement(a,{requiredFields:['']}),/Benchmark protocol required/);
 assert.throws(()=>validateSceneMeasurement(a,{requiredFields:[null]}),/Benchmark protocol required/);
});
