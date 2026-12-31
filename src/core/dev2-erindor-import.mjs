// Read a byte-preserved, archived DEV2 map into the NEW terrain-layer1 contract.
// No old renderer/physics is loaded. All transforms operate on derived data only.
import {sampleTerrainHeight} from "./terrain-layer1.mjs";
const fail = message => { throw new Error("DEV2 Eryndor import: " + message); };
const check = (condition, message) => condition || fail(message);
const finite = Number.isFinite;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const blend = (from, to, t) => from + (to - from) * t;
const ease = (start, end, n) => {
  const t = clamp((n - start) / (end - start), 0, 1);
  return t * t * (3 - 2 * t);
};
const vec2 = x => Array.isArray(x) && x.length === 2 && x.every(finite);
const unique = (rows, key) => {
  const result = new Map();
  for (const row of rows) {
    const id = row?.[key];
    check(typeof id === "string" && id.length && !result.has(id), "duplicate or missing " + key);
    result.set(id, row);
  }
  return result;
};

// Uniform Catmull-Rom evaluated as cubic Hermite using averaged tangent slopes.
function curve(a, b, c, d, t) {
  const t2 = t * t, t3 = t2 * t;
  return (2*t3 - 3*t2 + 1)*b + (t3 - 2*t2 + t)*(c-a)/2 +
    (-2*t3 + 3*t2)*c + (t3 - t2)*(d-b)/2;
}

function coastElevations(grid, coast, settings) {
  check(coast?.type === "irregular_rounded_continent" &&
    coast.appliesTo === "shared_terrain_geometry" &&
    vec2(coast.centerUV) && vec2(coast.radiusUV) && coast.radiusUV.every(n => n > 0) &&
    finite(coast.seaLevelM) && finite(coast.oceanFloorHeightM) &&
    coast.oceanFloorHeightM < coast.seaLevelM &&
    finite(coast.coastFadeStart) && finite(coast.coastFadeEnd) && coast.coastFadeEnd > coast.coastFadeStart &&
    Array.isArray(coast.harmonics) && coast.harmonics.every(h => ["sin","cos"].includes(h.kind) && [h.amplitude,h.frequency,h.phase].every(finite)) &&
    Array.isArray(coast.islands) && coast.islands.every(i => vec2(i.centerUV) && vec2(i.radiusUV) && i.radiusUV.every(n => n > 0) && finite(i.peakHeightM)),
    "invalid coast or island definition");
  const {shorelineFadeStart, shorelineFadeEnd, beachBelowSeaMeters, beachElevationRangeMeters,
    inlandBlendStart, inlandBlendEnd, islandPlateauRadius, islandFadeRadius} = settings ?? {};
  check([shorelineFadeStart, shorelineFadeEnd, beachBelowSeaMeters, beachElevationRangeMeters,
    inlandBlendStart, inlandBlendEnd, islandPlateauRadius, islandFadeRadius].every(finite) &&
    shorelineFadeEnd > shorelineFadeStart && inlandBlendEnd > inlandBlendStart && islandFadeRadius > islandPlateauRadius,
    "coast derivation settings missing");
  return grid.map((line, z) => line.map((savedHeight, x) => {
    const u = x / (line.length - 1), v = z / (grid.length - 1);
    const east = (u - coast.centerUV[0]) / coast.radiusUV[0];
    const south = (v - coast.centerUV[1]) / coast.radiusUV[1];
    const angle = Math.atan2(south, east);
    let radialScale = 1;
    for (const wave of coast.harmonics) {
      const phase = wave.frequency * angle + wave.phase;
      radialScale += wave.amplitude * (wave.kind === "sin" ? Math.sin(phase) : Math.cos(phase));
    }
    check(radialScale > 0, "invalid coast radial scale");
    const radius = Math.hypot(east, south) / radialScale;
    const landWeight = 1 - ease(coast.coastFadeStart, coast.coastFadeEnd, radius);
    const beachHeight = coast.seaLevelM - beachBelowSeaMeters +
      beachElevationRangeMeters * (1 - ease(shorelineFadeStart, shorelineFadeEnd, radius));
    const inlandWeight = 1 - ease(inlandBlendStart, inlandBlendEnd, radius);
    let elevation = blend(coast.oceanFloorHeightM, beachHeight, landWeight) +
      Math.max(0, savedHeight - beachHeight) * inlandWeight;
    for (const island of coast.islands) {
      const islandDist = Math.hypot((u - island.centerUV[0]) / island.radiusUV[0],
        (v - island.centerUV[1]) / island.radiusUV[1]);
      elevation = Math.max(elevation, blend(island.peakHeightM, coast.oceanFloorHeightM,
        ease(islandPlateauRadius, islandFadeRadius, islandDist)));
    }
    return elevation;
  }));
}

function subdivide(grid, count) {
  const columns = grid[0].length - 1, rows = grid.length - 1;
  const width = columns * count + 1, depth = rows * count + 1;
  const heights = [];
  const at = (x,z) => grid[clamp(z,0,rows)][clamp(x,0,columns)];
  for (let z=0; z<depth; z++) {
    const cellZ = Math.min(Math.floor(z/count), rows-1), tz = z/count-cellZ;
    for (let x=0; x<width; x++) {
      const cellX = Math.min(Math.floor(x/count), columns-1), tx = x/count-cellX;
      const across = [-1,0,1,2].map(dz => curve(
        at(cellX-1,cellZ+dz),at(cellX,cellZ+dz),at(cellX+1,cellZ+dz),at(cellX+2,cellZ+dz),tx));
      const corners = [at(cellX,cellZ),at(cellX+1,cellZ),at(cellX,cellZ+1),at(cellX+1,cellZ+1)];
      heights.push(clamp(curve(...across,tz),Math.min(...corners),Math.max(...corners)));
    }
  }
  return {width,depth,heights};
}

function selectSpawn({heightfield, seaLevelMeters, stages, settings}) {
  // Spawn is a test-profile value, never a world-map edit.
  const {stageId, probeMeters, minimumHeightAboveSeaMeters, maxSlopeDegrees} = settings ?? {};
  check(typeof stageId === "string" && [probeMeters,minimumHeightAboveSeaMeters,maxSlopeDegrees].every(finite) &&
    probeMeters > 0 && minimumHeightAboveSeaMeters > 0 && maxSlopeDegrees > 0 && maxSlopeDegrees < 90,
    "invalid test spawn settings");
  const found = stages.get(stageId);
  check(found, "unregistered spawn stage");
  const {x,z} = found, collider={type:"heightfield",...heightfield};
  const h=sampleTerrainHeight(collider,x,z);
  const around = [[x-probeMeters,z],[x+probeMeters,z],[x,z-probeMeters],[x,z+probeMeters]]
    .map(([px,pz])=>sampleTerrainHeight(collider,px,pz));
  check(finite(h) && around.every(finite), "test spawn outside terrain");
  const slopeDegrees= Math.atan(Math.hypot((around[1]-around[0])/(2*probeMeters),
    (around[3]-around[2])/(2*probeMeters)))*180/Math.PI;
  check(Math.min(h,...around) >= seaLevelMeters+minimumHeightAboveSeaMeters && slopeDegrees<=maxSlopeDegrees,
    "test spawn is underwater or too steep");
  return {stageId,sectorId:found.sectorId,x,z,y:h,slopeDegrees,testOnly:true};
}

export function importDev2Erindor({bases,sectors,roads,locations,manifest}) {
  const w=manifest?.worldGeometry;
  check(w?.coordinateSystem==="WORLD_XZ_METERS" && w.positiveX==="east" && w.positiveZ==="south" &&
    w.triangleDiagonal==="NE-SW" && w.runtimeInterpolation==="bounded-catmull-rom" &&
    [w.originX,w.originZ,w.sectorSizeMeters].every(finite) && w.originX===0 && w.originZ===0 &&
    w.sectorSizeMeters>0 && [w.columns,w.rows,w.runtimeSubdivisionsPerSector].every(n=>Number.isInteger(n)&&n>0),
    "invalid world geometry policy");
  const {columns,rows,sectorSizeMeters:size,originX,originZ}=w;
  const grid=bases?.sharedVertexGrid;
  check(bases?.schemaVersion==="terrain-layer-stack-v3" && grid?.width===columns+1 && grid.height===rows+1 &&
    Array.isArray(grid.heightsM) && grid.heightsM.length===grid.height &&
    grid.heightsM.every(r=>Array.isArray(r)&&r.length===grid.width&&r.every(finite)), "invalid saved shared vertex grid");
  const sectorById=unique(sectors?.sectors??[],"id");
  check(sectorById.size===columns*rows && Array.isArray(bases.basePlacements) &&
    bases.basePlacements.length===columns*rows, "sector count mismatch");
  const ids=new Set(), coordinates=new Set(), materials=[], objects=[];
  for(const row of bases.basePlacements) {
    const expectedSector=sectorById.get(row.sectorId), g=row.geometry;
    check(expectedSector && !ids.has(row.sectorId) && Array.isArray(g?.gridIndex) &&
      g.gridIndex.length===2 && g.gridIndex.every(Number.isInteger), "invalid sector mapping");
    ids.add(row.sectorId);
    const [x,z]=g.gridIndex, key=x+","+z;
    check(!coordinates.has(key)&&x>=0&&z>=0&&x<columns&&z<rows&&
      expectedSector.index[0]===x&&expectedSector.index[1]===z&&
      g.sizeM?.[0]===size&&g.sizeM?.[1]===size&&g.cornerOrder===w.sharedVertices.cornerOrder&&g.sharedVertexGridId===grid.id,
      "sector coordinate contract mismatch for "+row.sectorId);
    coordinates.add(key);
    const nw=grid.heightsM[z][x],ne=grid.heightsM[z][x+1],se=grid.heightsM[z+1][x+1],sw=grid.heightsM[z+1][x];
    check(g.cornerHeightsM?.length===4&&[nw,ne,se,sw].every((v,i)=>v===g.cornerHeightsM[i]), "shared edge mismatch");
    materials.push(...Object.values(row.faces).flatMap(f=>f.materials));
    objects.push(...row.surfaceObjectPlacements);
  }
  unique(bases.basePlacements,"basePlacementId");
  unique(materials,"materialPlacementId");
  unique(objects,"placementId");
  const stageById=unique(roads?.stages??[],"id"), roadById=unique(roads?.roads??[],"id");
  check(roads?.canonical===true && roads.coordinateSystem===w.coordinateSystem, "road coordinate frame mismatch");
  const pointInWorld = p => p && finite(p.x) && finite(p.z) && p.x>=originX && p.z>=originZ &&
    p.x<=originX+columns*size && p.z<=originZ+rows*size;
  for (const stage of stageById.values()) check(sectorById.has(stage.sectorId)&&pointInWorld(stage), "invalid stage coordinates");
  for (const road of roadById.values()) check(stageById.has(road.fromStageId)&&stageById.has(road.toStageId)&&
    Array.isArray(road.centerline)&&road.centerline.length>=2&&road.centerline.every(pointInWorld), "invalid road");
  const locationById=unique(locations?.locations??[],"id"), routeById=unique(locations?.routes??[],"id");
  for (const route of routeById.values()) check(locationById.has(route.from)&&locationById.has(route.to), "invalid story route");
  const counts={sectors:sectorById.size,bases:bases.basePlacements.length,materials:materials.length,
    layer3Definitions:objects.length,forestDefinitions:objects.filter(p=>p.assetId===manifest.forestAssetId).length,
    roads:roadById.size,stages:stageById.size,locations:locationById.size,routes:routeById.size};
  const declared=manifest.sourceFiles.find(f=>f.role==="canonical-terrain-and-layer-definitions")?.counts;
  const roadCounts=manifest.sourceFiles.find(f=>f.role==="canonical-provisional-road-network")?.counts;
  const storyCounts=manifest.sourceFiles.find(f=>f.role==="original-story-coordinates-untransformed")?.counts;
  check(declared&&roadCounts&&storyCounts&&counts.bases===declared.basePlacements&&counts.materials===declared.surfaceMaterialPlacements&&
    counts.layer3Definitions===declared.layer3Definitions&&counts.forestDefinitions===declared.forestDefinitions&&
    counts.roads===roadCounts.roads&&counts.stages===roadCounts.junctionStages&&counts.locations===storyCounts.locations&&counts.routes===storyCounts.routes,
    "source manifest count mismatch");
  const sourceHeightfield={width:grid.width,depth:grid.height,heights:grid.heightsM.flat(),cellSizeMeters:size,originX,originZ};
  const coast=bases.continentBaseShape;
  const fine=subdivide(coastElevations(grid.heightsM,coast,w.runtimeCoast),w.runtimeSubdivisionsPerSector);
  const heightfield={...fine,cellSizeMeters:size/w.runtimeSubdivisionsPerSector,originX,originZ};
  const seaLevelMeters=coast.seaLevelM,oceanFloorMeters=coast.oceanFloorHeightM;
  const spawn=selectSpawn({heightfield,seaLevelMeters,stages:stageById,settings:manifest.testSpawn});
  return {sourceHeightfield,heightfield,seaLevelMeters,oceanFloorMeters,counts,spawn,
    provenance:{repository:manifest.source.repository,commitSha:manifest.source.commitSha,qualityStatus:manifest.qualityStatus},
    unresolvedAssetIds:[...new Set([...materials,...objects].map(p=>p.assetId).concat([...roadById.values()].map(r=>r.guardrailAssetId)))],
    // Identity mapping for source entities; the new base/master asset ID mapping remains explicit and separate.
    idMap:{sectors:[...sectorById.keys()],basePlacements:bases.basePlacements.map(p=>p.basePlacementId),
      materials:materials.map(p=>p.materialPlacementId),layer3:objects.map(p=>p.placementId),roads:[...roadById.keys()]}};
}
