import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveViewControls,cameraRelativeInput,mountRegisteredGameplayControls} from '../src/ui/registered-gameplay-controls.mjs';
const master=JSON.parse(readFileSync(new URL('../design/registered-gameplay-view-masters.json',import.meta.url)));
test('additional view controls are master bound and scopes independent',()=>{
 const a=resolveViewControls(master,'test'),b=resolveViewControls(master,'production');
 assert.notEqual(a.profile.storageKey,b.profile.storageKey);assert.equal(a.controls.length,3);
 const corrupt=structuredClone(master);corrupt.events[0].sourceUiMasterId='UI-INVALID';assert.throws(()=>resolveViewControls(corrupt));
});
test('camera-relative input preserves strength and all axes',()=>{
 const forward=cameraRelativeInput({x:0,y:-.5},Math.PI);assert.ok(Math.abs(forward.x)<1e-8);assert.equal(forward.z,-.5);
 const right=cameraRelativeInput({x:1,y:0},Math.PI);assert.equal(right.x,1);
 const orbit=cameraRelativeInput({x:0,y:-1},Math.PI/2);assert.equal(orbit.x,1);
});

test('invalid scope, duplicate/orphan events, invalid program and percentage fail before mount',()=>{
 for(const edit of [
  m=>m.profiles.production.storageKey=m.profiles.test.storageKey,
  m=>m.profiles.production.id=m.profiles.test.id,
  m=>m.profiles.production.defaultSpeed='BAD',
  m=>m.events.push({...m.events[0],id:'OTHER'}),
  m=>m.events.push({...m.events[0],id:'ORPHAN',sourceUiMasterId:'ORPHAN'}),
  m=>m.events[0].programId='UNKNOWN',
  m=>m.controls[0].rightPercent=101,
  m=>m.controls[1].minControlGapPx=-1
 ]){const m=structuredClone(master);edit(m);assert.throws(()=>resolveViewControls(m))}
 assert.throws(()=>resolveViewControls(master,'invalid'));
});

class TestNode{
 constructor(document){this.ownerDocument=document;this.children=[];this.dataset={};this.style={};this.listeners=new Map();this.capture=new Set()}
 addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn)}
 removeEventListener(type,fn){this.listeners.get(type)?.delete(fn)}
 fire(type,event={}){for(const fn of this.listeners.get(type)??[])fn(event)}
 setAttribute(){}
 append(node){this.children.push(node);node.parent=this}
 remove(){this.parent.children=this.parent.children.filter(n=>n!==this)}
 querySelectorAll(){return this.children.flatMap(c=>c.dataset.uiMasterId?[c]:c.querySelectorAll())}
 getBoundingClientRect(){return this.rect??{left:0,top:0,right:320,bottom:568,width:320,height:568}}
 setPointerCapture(id){this.capture.add(id)}
 hasPointerCapture(id){return this.capture.has(id)}
 releasePointerCapture(id){this.capture.delete(id)}
}

test('view controls honor pointer ownership, resize reset, registered attack separation and test speed storage',()=>{
 const doc=new TestNode(null);doc.createElement=()=>new TestNode(doc);doc.defaultView=new TestNode(doc);
 const host=new TestNode(doc),canvas=new TestNode(doc);host.append(canvas);
 const attack=new TestNode(doc);attack.dataset.uiMasterId='UI-GAME-ATTACK';attack.rect={left:220,top:400,right:296,bottom:476,width:76,height:76};host.append(attack);
 const logs=[],values=new Map([[master.profiles.production.storageKey,'horse']]);
 const controller=mountRegisteredGameplayControls({container:host,canvas,master,storage:{getItem:key=>values.get(key),setItem:(key,val)=>values.set(key,val)},handlers:Object.fromEntries(master.programs.map(p=>[p.handlerKey,e=>logs.push(e)]))});
 const layer=host.children.at(-1),[speed,dive]=layer.children;
 assert.equal(speed.value,'human');
 assert.match(dive.style.bottom,/176px/);
 speed.value='horse';speed.fire('change');
 assert.equal(values.get(master.profiles.test.storageKey),'horse');
 assert.equal(values.get(master.profiles.production.storageKey),'horse');
 dive.fire('pointerdown',{pointerId:1,pointerType:'touch'});
 dive.fire('pointerup',{pointerId:2,pointerType:'touch'});
 assert.equal(logs.at(-1).payload.held,true);
 dive.fire('pointercancel',{pointerId:1});
 assert.equal(logs.at(-1).payload.held,false);
 dive.fire('pointerdown',{pointerId:3,pointerType:'touch'});
 doc.defaultView.fire('resize');
 assert.equal(logs.at(-1).payload.held,false);
 const count=logs.length;
 dive.fire('pointerup',{pointerId:3});
 assert.equal(logs.length,count);
 canvas.fire('pointerdown',{pointerId:5,clientX:250,pointerType:'touch'});
 canvas.fire('pointermove',{pointerId:5,clientX:260});
 assert.equal(logs.at(-1).payload.deltaPixels,10);
 doc.defaultView.fire('orientationchange');
 const cameraCount=logs.length;
 canvas.fire('pointermove',{pointerId:5,clientX:280});
 assert.equal(logs.length,cameraCount);
 controller.dispose();controller.dispose();
 assert.equal(host.children.length,2);
});
