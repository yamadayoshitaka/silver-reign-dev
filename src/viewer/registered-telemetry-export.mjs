// Development-only local report. The browser's device hint is evidence, not a
// declaration that a physical Pixel 8a or final quality gate has passed.
import {getRegisteredStreamTelemetry} from './registered-dev2-three.mjs';
import {createEventDispatcher} from '../core/event-dispatcher.mjs';
export function createRegisteredTelemetryExport({policy,container,download}){
 const d=policy?.export;
 if(policy.status!=='test-only'||!d?.uiId||!d.eventId||!d.programId||d.handlerKey!=='diagnostics.export'||typeof download!=='function')throw Error('Registered diagnostics export not configured');
 return createEventDispatcher({events:[{id:d.eventId,programId:d.programId}],programs:[{id:d.programId,handlerKey:d.handlerKey}],handlers:{'diagnostics.export':async()=>{
  const viewport=container();if(viewport?.dataset.gameplayReady!=='true')throw Error('実3Dの読み込み完了後に保存してください');
  const samples=getRegisteredStreamTelemetry(viewport);if(!samples.length)throw Error('実測値の収集を待ってください');
  let packageCommit=null,deviceHints=null;
  try{const res=await fetch(new URL('../../DEV-COMMIT.txt',import.meta.url),{cache:'no-store'});if(res.ok){const sha=(await res.text()).trim();if(/^[a-f0-9]{40}$/.test(sha))packageCommit=sha}}catch{}
  try{deviceHints=await navigator.userAgentData?.getHighEntropyValues?.(['model','platformVersion','fullVersionList'])||null}catch{}
  const durations=samples.flatMap(s=>s.frameTimesMs??[]).filter(n=>Number.isFinite(n)&&n>0).sort((a,b)=>a-b),pct=p=>durations.length?durations[Math.max(0,Math.ceil(p*durations.length)-1)]:null;
  const report={schemaVersion:1,policyId:policy.id,status:'test-only-unreviewed',packageCommit,recordedAt:new Date().toISOString(),device:{modelHint:deviceHints?.model||null,platformVersion:deviceHints?.platformVersion||null,browserVersions:deviceHints?.fullVersionList??[],agent:navigator.userAgent,screen:[screen.width,screen.height],viewport:[viewport.clientWidth,viewport.clientHeight],devicePixelRatio},metrics:{sampleDurationSeconds:(samples.at(-1).wallTimeMs-samples[0].wallTimeMs)/1000,frameSamples:durations.length,fpsP50:pct(.5)?1000/pct(.5):null,fpsP95FrameTimeMs:pct(.95),peakEstimatedMountedBytes:Math.max(...samples.map(s=>s.resources.estimatedTotalBytes))},revisionId:viewport.dataset.revisionId,rendering:samples,latest:{actorX:Number(viewport.dataset.actorX),actorZ:Number(viewport.dataset.actorZ),physicsElapsedSeconds:Number(viewport.dataset.physicsElapsedSeconds),regionAudit:JSON.parse(viewport.dataset.detailResourceAudit||'null'),colliderDerivation:JSON.parse(viewport.dataset.colliderDerivation||'null')},limitations:'Browser frame times and mounted resource estimates only; no exact GPU memory or physical-device approval.'};
  download('silver-reign-dev-performance.json',report);return report;
 }}});
}
