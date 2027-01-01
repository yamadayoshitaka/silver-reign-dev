import {createEventDispatcher} from '../core/event-dispatcher.mjs';
const finite=Number.isFinite;
export function resolveViewControls(master,environment='test'){
 const profile=master?.profiles?.[environment];
 if(master?.schemaVersion!==1||!profile||master.profiles.test.storageKey===master.profiles.production.storageKey||!profile.storageKey.includes(':'+environment+':'))throw Error('Invalid view control profile');
 const controls=new Map(),events=new Map(master.events.map(e=>[e.id,e]));
 for(const c of master.controls){
  if(!c.id||controls.has(c.id)||!['select','hold-button','right-swipe'].includes(c.type)||events.get(c.eventId)?.sourceUiMasterId!==c.id)throw Error('Invalid view control binding');
  if(c.type!=='right-swipe'){
   if(!['top-right','bottom-right'].includes(c.anchor)||![c.rightPercent,c.widthPx,c.heightPx,c.anchor==='top-right'?c.topPercent:c.bottomPercent].every(n=>finite(n)&&n>=0)||c.widthPx<=0||c.heightPx<=0)throw Error('Invalid view control geometry');
  }
  if(c.type==='select'&&(!Array.isArray(c.options)||new Set(c.options.map(o=>o.value)).size!==c.options.length||!c.options.some(o=>o.value===profile.defaultSpeed)))throw Error('Invalid speed options');
  controls.set(c.id,c);
 }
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
 const dispatch=createEventDispatcher({events:master.events,programs:master.programs,handlers});
 const document=container.ownerDocument,cleanup=[],layer=document.createElement('div');
 const send=(c,payload)=>void dispatch(c.eventId,payload).catch(onError);
 const listen=(el,type,fn)=>{el.addEventListener(type,fn);cleanup.push(()=>el.removeEventListener(type,fn))};
 Object.assign(layer.style,{position:'absolute',inset:'0',pointerEvents:'none',zIndex:2});
 layer.className='registered-gameplay-controls';
 const reset=[];
 for(const c of controls){
  if(c.type==='right-swipe'){
   let pointer=null,last=0;
   canvas.style.touchAction='none';
   const release=e=>{if(pointer===null||(e?.pointerId!==undefined&&pointer!==e.pointerId))return;const released=pointer;pointer=null;try{if(canvas.hasPointerCapture?.(released))canvas.releasePointerCapture(released)}catch{}};
   listen(canvas,'pointerdown',e=>{const b=canvas.getBoundingClientRect();if(pointer!==null||e.clientX<b.left+b.width*camera.rightHalfStart||(e.pointerType==='mouse'&&e.button!==0))return;pointer=e.pointerId;last=e.clientX;try{canvas.setPointerCapture(pointer)}catch{}});
   listen(canvas,'pointermove',e=>{if(pointer!==e.pointerId)return;const delta=e.clientX-last;last=e.clientX;send(c,{deltaPixels:delta})});
   for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(canvas,type,release);
   if(document.defaultView)listen(document.defaultView,'blur',()=>release());
   reset.push(()=>release());
   continue;
  }
  const el=document.createElement(c.type==='select'?'select':'button');el.dataset.uiMasterId=c.id;el.setAttribute('aria-label',c.label);
  Object.assign(el.style,{position:'absolute',right:`clamp(env(safe-area-inset-right, 0px), ${c.rightPercent}%, calc(100% - min(${c.widthPx}px, 45%) - env(safe-area-inset-left, 0px)))`,[c.anchor==='top-right'?'top':'bottom']:`clamp(env(safe-area-inset-${c.anchor==='top-right'?'top':'bottom'}, 0px), ${c.topPercent??c.bottomPercent}%, calc(100% - ${c.heightPx}px - env(safe-area-inset-${c.anchor==='top-right'?'bottom':'top'}, 0px)))`,width:`min(${c.widthPx}px,45%)`,height:c.heightPx+'px',pointerEvents:'auto',touchAction:'none',color:'white',background:'#172533cc',border:'1px solid #c7cfdd',borderRadius:'8px'});
  if(c.type==='select'){
   for(const option of c.options){const o=document.createElement('option');o.value=option.value;o.textContent=option.label;el.append(o)}
   let value=profile.defaultSpeed;try{const saved=storage?.getItem(profile.storageKey);if(c.options.some(o=>o.value===saved))value=saved}catch{}
   el.value=value;send(c,{mode:value});listen(el,'change',()=>{send(c,{mode:el.value});try{storage?.setItem(profile.storageKey,el.value)}catch{}});
  }else{
   el.type='button';el.textContent=c.label;let held=false;
   const release=()=>{if(held){held=false;send(c,{held:false})}};
   listen(el,'pointerdown',e=>{if(held)return;held=true;try{el.setPointerCapture(e.pointerId)}catch{}send(c,{held:true})});
   for(const t of ['pointerup','pointercancel','lostpointercapture'])listen(el,t,release);
   if(document.defaultView)listen(document.defaultView,'blur',release);reset.push(release);
  }
  layer.append(el);
 }
 container.append(layer);return {dispose(){reset.forEach(f=>f());cleanup.forEach(f=>f());layer.remove()}};
}
