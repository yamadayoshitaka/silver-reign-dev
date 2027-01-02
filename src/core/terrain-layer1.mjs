// Generic L1 terrain mesh and collider from registered saved 2D heightfields.
// The exact Eryndor source heightfield must be imported separately; no fabricated geography.
export function buildTerrainLayer1({baseMaster, heightfield, revision, policy = {}}) {
  if (!baseMaster?.id || !Number.isInteger(revision) || revision < 0) throw new Error("Invalid base master or saved revision");
  const {width, depth, heights, cellSizeMeters = 5, originX = 0, originZ = 0} = heightfield ?? {};
  if (!Number.isInteger(width) || !Number.isInteger(depth) || width < 2 || depth < 2 || width * depth > 4_000_000) throw new Error("Invalid heightfield dimensions");
  if (!Array.isArray(heights) || heights.length !== width * depth || !heights.every(Number.isFinite)) throw new Error("Invalid heightfield elevations");
  if (!(cellSizeMeters > 0) || !Number.isFinite(cellSizeMeters) || !Number.isFinite(originX) || !Number.isFinite(originZ)) throw new Error("Invalid terrain scale");
  // Optional visual-quality replacement: refine the saved surface without moving its source vertices.
  // The collider uses the identical refined heightfield, so physics and mesh cannot diverge.
  const refinement = policy.terrainRefinement ?? {};
  const subdivisions = policy.refineTerrain === true ? (refinement.subdivisions ?? 2) : 1;
  const amplitudeLimit = refinement.amplitudeMeters ?? 0.18;
  const amplitudeRatio = refinement.amplitudeCellRatio ?? 0.025;
  const frequencies = refinement.noiseFrequencies ?? [0.37,0.19,0.29,0.13];
  if (!Number.isSafeInteger(subdivisions) || subdivisions < 1 || subdivisions > 4 || !Number.isFinite(amplitudeLimit) || amplitudeLimit < 0 || amplitudeLimit > 1 || !Number.isFinite(amplitudeRatio) || amplitudeRatio < 0 || amplitudeRatio > 0.1 || !Array.isArray(frequencies) || frequencies.length !== 4 || !frequencies.every(v => Number.isFinite(v) && v >= 0 && v <= 2)) throw new Error('Invalid registered terrain refinement policy');
  if (subdivisions > 1) {
    const newWidth = (width - 1) * subdivisions + 1;
    const newDepth = (depth - 1) * subdivisions + 1;
    if (newWidth * newDepth > 4_000_000) throw new Error("Refined heightfield too large");
    const refined = [];
    const at = (ix, iz) => heights[iz * width + ix];
    for (let z = 0; z < newDepth; z++) for (let x = 0; x < newWidth; x++) {
      const fx = x / subdivisions, fz = z / subdivisions;
      const ix = Math.min(Math.floor(fx), width - 2), iz = Math.min(Math.floor(fz), depth - 2);
      const tx = fx - ix, tz = fz - iz;
      const a = at(ix,iz), b = at(ix+1,iz), cc = at(ix,iz+1), d = at(ix+1,iz+1);
      const base = tx+tz<=1 ? a+(b-a)*tx+(cc-a)*tz : d+(cc-d)*(1-tx)+(b-d)*(1-tz);
      // Zero displacement on original samples and along outer edges: preserved boundaries.
      const interior = Math.sin(Math.PI*tx)*Math.sin(Math.PI*tz);
      const edge = x===0||z===0||x===newWidth-1||z===newDepth-1 ? 0 : 1;
      const noise = Math.sin((originX + fx*cellSizeMeters)*frequencies[0] + (originZ+fz*cellSizeMeters)*frequencies[1])
        * Math.cos((originZ+fz*cellSizeMeters)*frequencies[2] - (originX+fx*cellSizeMeters)*frequencies[3]);
      const amplitude = Math.min(amplitudeLimit, cellSizeMeters*amplitudeRatio);
      refined.push(base + edge*interior*noise*amplitude);
    }
    return buildTerrainLayer1({baseMaster,revision,
      heightfield:{width:newWidth,depth:newDepth,heights:refined,cellSizeMeters:cellSizeMeters/subdivisions,originX,originZ},
      policy:{...policy,refineTerrain:false}});
  }
  const vertices = [], triangles = [];
  for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) vertices.push([originX + x * cellSizeMeters, heights[z * width + x], originZ + z * cellSizeMeters]);
  for (let z = 0; z < depth - 1; z++) for (let x = 0; x < width - 1; x++) {
    const a = z * width + x, b = a + 1, c = a + width, d = c + 1;
    triangles.push([a,c,b],[b,c,d]);
  }
  return {baseMasterId:baseMaster.id, revision, vertices, triangles,
    collider:{type:"heightfield", width, depth, heights:[...heights], cellSizeMeters, originX, originZ},
    physicsPolicyId:policy.physicsPolicyId ?? "PHYS-BASE-CHARACTER-CONTROLLER-V1"};
}
export function sampleTerrainHeight(collider,x,z) {
  if (collider?.type !== "heightfield") throw new Error("Missing heightfield collider");
  const {width,depth,heights,cellSizeMeters,originX,originZ} = collider;
  const fx=(x-originX)/cellSizeMeters, fz=(z-originZ)/cellSizeMeters;
  if (!Number.isFinite(fx)||!Number.isFinite(fz)||fx<0||fz<0||fx>width-1||fz>depth-1) return null;
  const ix=Math.min(Math.floor(fx),width-2), iz=Math.min(Math.floor(fz),depth-2);
  const tx=fx-ix,tz=fz-iz;
  const a=heights[iz*width+ix],b=heights[iz*width+ix+1],c=heights[(iz+1)*width+ix],d=heights[(iz+1)*width+ix+1];
  // Match the same diagonal as the rendered mesh, avoiding ground penetration from mismatched interpolation.
  return tx+tz<=1 ? a+(b-a)*tx+(c-a)*tz : d+(c-d)*(1-tx)+(b-d)*(1-tz);
}
export function resolveGroundContact({collider,x,z,footY,skinWidth=0.02,maxSnapDown=0.2}) {
  if (![x,z,footY,skinWidth,maxSnapDown].every(Number.isFinite)||skinWidth<0||maxSnapDown<0) throw new Error("Invalid contact parameters");
  const groundY=sampleTerrainHeight(collider,x,z);
  if(groundY===null) return {grounded:false,footY,reason:"outside-heightfield"};
  if(footY<groundY+skinWidth) return {grounded:true,footY:groundY+skinWidth,penetrationResolved:true};
  if(footY-groundY<=maxSnapDown+skinWidth) return {grounded:true,footY:groundY+skinWidth,penetrationResolved:false};
  return {grounded:false,footY,reason:"airborne"};
}
