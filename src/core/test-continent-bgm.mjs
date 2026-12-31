// Source-preserving TEST ONLY audio admission. Production cannot consume this manifest.
export function resolveTestContinentBgm(manifest,continentId){
 const binding=manifest?.continentBgm;
 if(manifest?.formalPlacementAllowed!==false||binding?.proposedNewContinentId!==continentId)throw Error("Missing test continent BGM assignment");
 const tracks=manifest.tracks.filter(x=>x.proposedNewId===binding.proposedNewBgmId);
 if(tracks.length!==1)throw Error("Missing or duplicate continent BGM master");
 const t=tracks[0];
 if(t.formalPlacementAllowed!==false||!t.licenseVerifiedInSourceRegistry||!t.redistributionAllowedInSourceRegistry||
    !/^[a-f0-9]{40}$/.test(t.sourceBlobSha)||!/^assets\/migration\/dev2-character-audio\/[a-zA-Z0-9_-]+\.(ogg|mp3)$/.test(t.localPath))throw Error("Unverified test BGM candidate");
 return {id:t.proposedNewId,assetPath:t.localPath,sourceBlobSha:t.sourceBlobSha,qualityStatus:"test-only"};
}
export function createTestBgmPlayer({track,rootUrl,audioFactory=()=>new Audio(),volume}){
 if(track?.qualityStatus!=="test-only"||!Number.isFinite(volume)||volume<0||volume>1)throw Error("Invalid test-only BGM configuration");
 const audio=audioFactory();audio.src=new URL(track.assetPath,rootUrl).href;audio.loop=true;audio.volume=volume;audio.preload="none";
 let started=false,disposed=false;
 return {start(){
   if(disposed||started)return Promise.resolve(false);
   started=true;
   // Call play synchronously on the original UI interaction, satisfying the browser gesture requirement.
   try{return Promise.resolve(audio.play()).then(()=>true,e=>{started=false;throw e})}catch(e){started=false;return Promise.reject(e)}
 },dispose(){if(disposed)return;disposed=true;audio.pause();audio.removeAttribute?.("src");audio.load?.()}};
}
