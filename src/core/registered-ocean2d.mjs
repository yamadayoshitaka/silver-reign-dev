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
// Coastline feathering is derived from neighboring saved cells, never invented 3D water.
export function paintRegisteredOcean2D(ctx,tiles,{tilePixels,offsetX=0,offsetY=0,shoreBlendFraction=.18,shoreColor='#b6d9ca'}){
 if(!Number.isFinite(tilePixels)||tilePixels<=0||!Number.isFinite(shoreBlendFraction)||shoreBlendFraction<0||shoreBlendFraction>.45||!/^#[0-9a-fA-F]{6}$/.test(shoreColor))throw Error('Invalid 2D ocean paint settings');
 const occupied=new Set(tiles.map(t=>t.x+','+t.z));
 for(const tile of tiles){
  const x=offsetX+tile.x*tilePixels,y=offsetY+tile.z*tilePixels,edge=tilePixels*shoreBlendFraction;
  ctx.fillStyle=tile.color;ctx.fillRect(x,y,tilePixels,tilePixels);
  if(!edge||typeof ctx.createLinearGradient!=='function')continue;
  const neighbors=[[-1,0,x,x+edge,y,y],[1,0,x+tilePixels,x+tilePixels-edge,y,y],[0,-1,x,x,y,y+edge],[0,1,x,x,y+tilePixels,y+tilePixels-edge]];
  for(const [dx,dz,x0,x1,y0,y1] of neighbors){
   if(occupied.has((tile.x+dx)+','+(tile.z+dz)))continue;
   const gradient=ctx.createLinearGradient(x0,y0,x1,y1);
   const coastAtStart=dx<0||dz<0;gradient.addColorStop(0,coastAtStart?shoreColor:tile.color);gradient.addColorStop(1,coastAtStart?tile.color:shoreColor);
   ctx.fillStyle=gradient;
   if(dx<0)ctx.fillRect(x,y,edge,tilePixels);
   else if(dx>0)ctx.fillRect(x+tilePixels-edge,y,edge,tilePixels);
   else if(dz<0)ctx.fillRect(x,y,tilePixels,edge);
   else ctx.fillRect(x,y+tilePixels-edge,tilePixels,edge);
  }
 }
}
