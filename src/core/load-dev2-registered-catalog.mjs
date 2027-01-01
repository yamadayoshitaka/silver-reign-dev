import {buildRegisteredDev2Catalog} from './dev2-registered-catalog.mjs';
export async function loadRegisteredDev2Catalog(json){
 const profile=await json('design/dev2-registered-test-profile.json');
 if(profile.status!=='test-only'||profile.formalPlacementAllowed!==false)throw Error('DEV2 test profile missing');
 const root='data/migration/dev2-erindor/';
 const paths={bases:root+'erindor-natural-base-placements.json',sectors:root+'erindor-800-sectors.json',
 roads:root+'erindor-stage-road-network.json',locations:root+'erindor-location-route-coordinate-registry.json',
 manifest:root+'source-manifest.json',registry:root+'source/object-registry.json',
 audioManifest:'data/migration/dev2-character-audio/source-manifest.json',runtime:'design/walk3d-runtime-masters.json',...profile.sourcePaths};
 const input=Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([k,p])=>[k,await json(p)])));
 const catalog=buildRegisteredDev2Catalog({...input,...profile});
 catalog.renderPolicy=profile.renderPolicy;
 return catalog;
}
