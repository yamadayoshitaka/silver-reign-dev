import {createEventDispatcher} from '../core/event-dispatcher.mjs';
const finite=Number.isFinite;
export function resolveViewControls(master,environment='test'){
 const profile=master?.profiles?.[environment];
 if(master?.schemaVersion!==1||!['test','production'].includes(environment)||!profile)throw Error('Invalid view control profile');
 const profiles=master.profiles;
 for(const scope of ['test','production']){
  const entry=profiles[scope];
  if(typeof entry?.id!=='string'||!entry.id||typeof entry.storageKey!=='string'||!entry.storageKey.includes(':'+scope+':')||typeof entry.defaultSpeed!=='string')throw Error('Invalid view control profile');
 }
 if(profiles.test.id===profiles.production.id||profiles.test.storageKey===profiles.production.storageKey)throw Error('Invalid view control profile');
 if(!Array.isArray(master.controls)||!Array.isArray(master.events)||!Array.isArray(master.programs))throw Error('Invalid view control master');
 const controls=new Map(),events=new Map(),programs=new Set(),eventSources=new Set();
 for(const p of master.programs){if(typeof p?.id!=='string'||!p.id||programs.has(p.id)||typeof p.handlerKey!=='string'||!p.handlerKey)throw Error('Invalid view control program');programs.add(p.id)}
 for(const e of master.events){if(typeof e?.id!=='string'||!e.id||events.has(e.id)||!programs.has(e.programId)||typeof e.sourceUiMasterId!=='string'||!e.sourceUiMasterId||eventSources.has(e.sourceUiMasterId))throw Error('Invalid view control event');events.set(e.id,e);eventSources.add(e.sourceUiMasterId)}
 for(const c of master.controls){
  if(typeof c?.id!=='string'||!c.id||controls.has(c.id)||typeof c.label!=='string'||!c.label.trim()||!['select','hold-button','right-swipe'].includes(c.type)||events.get(c.eventId)?.sourceUiMasterId!==c.id)throw Error('Invalid view control binding');
  if(c.type!=='right-swipe'){
   if(!['top-right','bottom-right'].includes(c.anchor)||![c.rightPercent,c.widthPx,c.heightPx,c.anchor==='top-right'?c.topPercent:c.bottomPercent].every(n=>finite(n)&&n>=0)||c.widthPx<=0||c.heightPx<=0||c.rightPercent>100||(c.topPercent??c.bottomPercent)>100)throw Error('Invalid view control geometry');
  }
  if(c.avoidBelowUiMasterId!==undefined&&(c.anchor!=='bottom-right'||typeof c.avoidBelowUiMasterId!=='string'||!c.avoidBelowUiMasterId||!finite(c.minControlGapPx)||c.minControlGapPx<0))throw Error('Invalid control separation');
  if(c.type==='select'&&(!Array.isArray(c.options)||new Set(c.options.map(o=>o.value)).size!==c.options.length||c.options.some(o=>typeof o?.value!=='string'||!o.value||typeof o.label!=='string'||!o.label)||!['test','production'].every(scope=>c.options.some(o=>o.value===profiles[scope].defaultSpeed))))throw Error('Invalid speed options');
  controls.set(c.id,c);
 }
 if(events.size!==controls.size)throw Error('Orphan view control event');
 const camera=master.camera;
 if(!camera?.id||!['distanceMeters','heightMeters','targetHeightMeters','initialYawRadians','radiansPerPixel','rightHalfStart','smoothing'].every(k=>finite(camera[k]))||camera.distanceMeters<=0||camera.rightHalfStart<0||camera.rightHalfStart>=1)throw Error('Invalid camera policy');
 return {profile,controls:[...controls.values()],camera};
}
export function cameraRelativeInput(input,yaw){
 if(![input.x,input.y,yaw].every(finite))throw Error('Invalid camera input');
 const forward=-input.y,right=input.x;
 return {x:Math.sin(yaw)*forward-Math.cos(yaw)*right,z:Math.cos(yaw)*forward+Math.sin(yaw)*right};
}
export function mountRegisteredGameplayControls({container,canvas,master,handlers,environment='test',storage,onError=console.error}){
 const {profile,controls,camera}=resolveViewControls(master,environment);
 for(const c of controls)if(c.avoidBelowUiMasterId&&![...container.querySelectorAll('[data-ui-master-id]')].some(node=>node.dataset.uiMasterId===c.avoidBelowUiMasterId))throw Error('Missing registered control separation target: '+c.avoidBelowUiMasterId);
 const dispatch=createEventDispatcher({events:master.events,programs:master.programs,handlers});
 const document=container.ownerDocument,cleanup=[],layer=document.createElement('div');
 let disposed=false;
 const send=(c,payload)=>{if(!disposed)void dispatch(c.eventId,payload).catch(onError)};
 const listen=(el,type,fn)=>{if(!el?.addEventListener)return;el.addEventListener(type,fn);cleanup.push(()=>el.removeEventListener(type,fn))};
 Object.assign(layer.style,{position:'absolute',inset:'0',pointerEvents:'none',zIndex:2});
 layer.className='registered-gameplay-controls';
 const reset=[];
 const cancelOnLifecycle=release=>{
  if(document.defaultView)for(const type of ['blur','resize','orientationchange','pagehide'])listen(document.defaultView,type,()=>release());
  listen(document,'visibilitychange',()=>{if(document.hidden)release()});
  reset.push(()=>release());
 };
 for(const c of controls){
  if(c.type==='right-swipe'){
   let pointer=null,last=0;
   canvas.style.touchAction='none';
   const release=e=>{if(pointer===null||(e?.pointerId!==undefined&&pointer!==e.pointerId))return;const released=pointer;pointer=null;try{if(canvas.hasPointerCapture?.(released))canvas.releasePointerCapture(released)}catch{}};
   listen(canvas,'pointerdown',e=>{const b=canvas.getBoundingClientRect();if(pointer!==null||e.clientX<b.left+b.width*camera.rightHalfStart||(e.pointerType==='mouse'&&e.button!==0))return;pointer=e.pointerId;last=e.clientX;try{canvas.setPointerCapture(pointer)}catch{}});
   listen(canvas,'pointermove',e=>{if(pointer!==e.pointerId)return;const delta=e.clientX-last;last=e.clientX;send(c,{deltaPixels:delta})});
   for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,type,release);
   listen(canvas,'pointerleave',e=>{if(pointer===e.pointerId&&!canvas.hasPointerCapture?.(pointer))release(e)});
   cancelOnLifecycle(release);
   continue;
  }
  const el=document.createElement(c.type==='select'?'select':'button');el.dataset.uiMasterId=c.id;el.setAttribute('aria-label',c.label);
  Object.assign(el.style,{position:'absolute',right:`clamp(env(safe-area-inset-right, 0px), ${c.rightPercent}%, calc(100% - min(${c.widthPx}px, 45%) - env(safe-area-inset-left, 0px)))`,[c.anchor==='top-right'?'top':'bottom']:`clamp(env(safe-area-inset-${c.anchor==='top-right'?'top':'bottom'}, 0px), ${c.topPercent??c.bottomPercent}%, calc(100% - ${c.heightPx}px - env(safe-area-inset-${c.anchor==='top-right'?'bottom':'top'}, 0px)))`,width:`min(${c.widthPx}px,45%)`,height:c.heightPx+'px',pointerEvents:'auto',touchAction:'none',color:'white',background:'#172533cc',border:'1px solid #c7cfdd',borderRadius:'8px'});
  if(c.type==='select'){
   for(const option of c.options){const o=document.createElement('option');o.value=option.value;o.textContent=option.label;el.append(o)}
   let value=profile.defaultSpeed;try{const saved=storage?.getItem(profile.storageKey);if(c.options.some(o=>o.value===saved))value=saved}catch{}
   el.value=value;send(c,{mode:value});listen(el,'change',()=>{send(c,{mode:el.value});try{storage?.setItem(profile.storageKey,el.value)}catch{}});
  }else{
   el.type='button';el.textContent=c.label;let pointer=null;
   const release=e=>{if(pointer===null||(e?.pointerId!==undefined&&pointer!==e.pointerId))return;const released=pointer;pointer=null;try{if(el.hasPointerCapture?.(released))el.releasePointerCapture(released)}catch{}send(c,{held:false})};
   listen(el,'pointerdown',e=>{if(pointer!==null||(e.pointerType==='mouse'&&e.button!==0))return;pointer=e.pointerId;try{el.setPointerCapture(pointer)}catch{}send(c,{held:true})});
   for(const t of ['pointerup','pointercancel','lostpointercapture'])listen(el,t,release);
   listen(el,'pointerleave',e=>{if(pointer===e.pointerId&&!el.hasPointerCapture?.(pointer))release(e)});
   cancelOnLifecycle(release);
  }
  layer.append(el);
  if(c.avoidBelowUiMasterId){
   // Refer to the registered lower control, not a duplicate size/position.
   const target=[...container.querySelectorAll('[data-ui-master-id]')].find(node=>node.dataset.uiMasterId===c.avoidBelowUiMasterId);
   if(!target)throw Error('Missing registered control separation target: '+c.avoidBelowUiMasterId);
   const previousBottom=el.style.bottom;
   const place=()=>{
    const host=container.getBoundingClientRect(),below=target.getBoundingClientRect();
    const offset=Math.max(0,host.bottom-below.top+c.minControlGapPx);
    el.style.bottom=`max(${previousBottom}, ${offset}px)`;
   };
   const observer=typeof document.defaultView?.ResizeObserver==='function'?new document.defaultView.ResizeObserver(place):null;
   observer?.observe(container);observer?.observe(target);
   cleanup.push(()=>observer?.disconnect());
   listen(document.defaultView,'resize',place);
   place();
  }
 }
 container.append(layer);return {dispose(){if(disposed)return;reset.forEach(f=>f());disposed=true;cleanup.forEach(f=>f());layer.remove()}};
}
