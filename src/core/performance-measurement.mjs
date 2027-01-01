// Comparable scene benchmark contract. No synthetic FPS or device claims.
export function validateSceneMeasurement(sample,protocol){
 const fields=protocol?.requiredFields;
 if(!Array.isArray(fields)||!fields.length||fields.some(key=>typeof key!=='string'||!key))throw Error('Benchmark protocol required');
 for(const key of fields)if(sample?.[key]===null||sample?.[key]===undefined||sample[key]==='')throw Error('Missing benchmark field: '+key);
 for(const key of ['viewportWidthCssPx','viewportHeightCssPx','devicePixelRatio','stageRevision','sampleDurationSeconds','fpsP50','fpsP95FrameTimeMs','gpuMemoryEstimateMb']){
  if(!Number.isFinite(sample[key])||sample[key]<=0)throw Error('Invalid benchmark metric: '+key);
 }
 for(const key of ['cameraX','cameraY','cameraZ','drawDistanceMeters'])if(!Number.isFinite(sample[key]))throw Error('Invalid benchmark camera: '+key);
 if(sample.drawDistanceMeters<=0)throw Error('Invalid benchmark draw distance');
 if(sample.fpsP50>1000||sample.fpsP95FrameTimeMs>100000)throw Error('Implausible benchmark metric');
 return Object.freeze({...sample});
}
export function compareSceneMeasurements(a,b,protocol){
 const fixed=['deviceModel','osVersion','browserVersion','viewportWidthCssPx','viewportHeightCssPx','devicePixelRatio','stageId','stageRevision','cameraX','cameraY','cameraZ','drawDistanceMeters','lodProfileId','weatherId','timeOfDay','sampleDurationSeconds'];
 validateSceneMeasurement(a,protocol);validateSceneMeasurement(b,protocol);
 const differences=fixed.filter(key=>a[key]!==b[key]);
 return {comparable:differences.length===0,differences,deltaFpsP50:differences.length?null:b.fpsP50-a.fpsP50};
}
