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
 
 // Runtime masters are explicit and never copied into a component or a separate world map.
 const configs={testProps:'design/registered-test-props.json',natureMaster:'design/registered-nature-review.json',uiMaster:'design/ui-atomic-masters.json',eventBindings:'design/event-program-bindings.json',viewMaster:'design/registered-gameplay-view-masters.json',actorMaster:'design/registered-actor-runtime.json',worldProfile:'design/dev2-world-runtime-profile.json',audioMaster:'design/registered-actor-audio.json',sourceBindings:'data/migration/dev2-character-audio/source/instance-audio-bindings.json'};
 const config=Object.fromEntries(await Promise.all(Object.entries(configs).map(async ([key,path])=>[key,await json(path)])));
 const catalog=buildRegisteredDev2Catalog({...input,...profile,...config});
 catalog.renderPolicy=profile.renderPolicy;catalog.testProps=config.testProps;
 catalog.gameplay={characterProfile:input.characterProfile,characterRegistry:input.characterRegistry,physicsPolicy:input.runtime.physicsPolicy,environmentMaster:input.environmentMaster,audioManifest:input.audioManifest,...config};

 return catalog;
}
