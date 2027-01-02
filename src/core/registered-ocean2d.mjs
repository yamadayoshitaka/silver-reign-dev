// 2D saved-stage water visualization. No direct writes to 3D or stage state.
export function deriveRegisteredOcean2D(savedMap, oceanMaster) {
 if(!savedMap||!Number.isSafeInteger(savedMap.revision)||savedMap.revision<1)throw Error('Saved 2D map revision required');
 if(oceanMaster?.id!=='SURFACE-OCEAN-2D-V1'||oceanMaster.savedMapRequired!==true||oceanMaster.layer!=='L2')throw Error('Registered ocean surface master required');
 const cells=savedMap.cells;
 if(!Array.isArray(cells))throw Error('Saved 2D cells required');
 const result=[];
 for(const cell of cells){
  if(cell?.surfaceMasterId!==oceanMaster.id)continue;
  if(!Number.isSafeInteger(cell.x)||!Number.isSafeInteger(cell.z))throw Error('Invalid saved ocean cell coordinates');
  const depth=cell.waterDepthMeters??0;
  if(!Number.isFinite(depth)||depth<0)throw Error('Invalid saved ocean depth');
  const palette=oceanMaster.render2D;
  if(!palette||!['fill','shallowFill','deepFill'].every(k=>/^#[0-9a-fA-F]{6}$/.test(palette[k])))throw Error('Invalid registered ocean palette');
  result.push({x:cell.x,z:cell.z,depthMeters:depth,color:depth<2?palette.shallowFill:depth>12?palette.deepFill:palette.fill,masterId:oceanMaster.id,revision:savedMap.revision});
 }
 return result;
}
export function paintRegisteredOcean2D(ctx,tiles,{tilePixels,offsetX=0,offsetY=0}){
 if(!Number.isFinite(tilePixels)||tilePixels<=0)throw Error('Invalid 2D tile scale');
 for(const tile of tiles){ctx.fillStyle=tile.color;ctx.fillRect(offsetX+tile.x*tilePixels,offsetY+tile.z*tilePixels,tilePixels,tilePixels)}
}
