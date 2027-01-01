import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveGameplayOverlay, loadGameplayOverlay, saveGameplayOverlayOverrides, mountGameplayOverlay} from "../src/ui/atomic-gameplay-overlay.mjs";

const config = JSON.parse(readFileSync(new URL("../design/ui-atomic-masters.json", import.meta.url), "utf8"));
const bindings = JSON.parse(readFileSync(new URL("../design/event-program-bindings.json", import.meta.url), "utf8"));

test("composition resolves exactly two controls; defaults originate only in atomic master", () => {
  const copy = structuredClone(config);
  copy.atomicMasters[0].defaults.diameterPx = 150;
  copy.placements.test.overrides = {"UI-GAME-LEVER": {leftPercent: 25}};
  const t = resolveGameplayOverlay(copy, bindings, "test");
  const p = resolveGameplayOverlay(copy, bindings, "production");
  assert.equal(t.controls.length, 2);
  assert.equal(t.controls[0].geometry.diameterPx, 150);
  assert.equal(t.controls[0].geometry.leftPercent, 25);
  assert.equal(p.controls[0].geometry.leftPercent, 12);
  assert.equal(p.controls[0].geometry.diameterPx, 150);
  assert.equal(t.controls[0].eventId, bindings.events[0].id);
  assert.notEqual(t.placementId, p.placementId);
  assert.notEqual(t.storageKey, p.storageKey);
});

test("persist only test override values and reject corrupt or cross-environment storage", () => {
  const map = new Map();
  const storage = {getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value)};
  const saved = saveGameplayOverlayOverrides(config, bindings, "test", {"UI-GAME-LEVER": {diameterPx: 160}}, storage);
  assert.deepEqual(JSON.parse(map.get(saved.storageKey)).overrides, {"UI-GAME-LEVER": {diameterPx: 160}});
  assert.equal(loadGameplayOverlay(config, bindings, "test", storage).controls[0].geometry.diameterPx, 160);
  assert.equal(loadGameplayOverlay(config, bindings, "production", storage).controls[0].geometry.diameterPx, 112);
  const prod = resolveGameplayOverlay(config, bindings, "production");
  map.set(prod.storageKey, map.get(saved.storageKey));
  assert.equal(loadGameplayOverlay(config, bindings, "production", storage).controls[0].geometry.diameterPx, 112);
  map.set(saved.storageKey, "{broken");
  assert.equal(loadGameplayOverlay(config, bindings, "test", storage).controls[0].geometry.diameterPx, 112);
});

test("reject duplicate, missing, invalid geometry and arbitrary key overrides", () => {
  const duplicate = structuredClone(config);
  duplicate.compositions[0].componentIds[1] = duplicate.compositions[0].componentIds[0];
  assert.throws(() => resolveGameplayOverlay(duplicate, bindings, "test"), /distinct/);
  const missing = structuredClone(config);
  missing.compositions[0].componentIds[0] = "INVALID";
  assert.throws(() => resolveGameplayOverlay(missing, bindings, "test"), /master/);
  const ambiguous = structuredClone(bindings);
  ambiguous.events.push({...ambiguous.events[0], id:"another-event"});
  assert.throws(() => resolveGameplayOverlay(config, ambiguous, "test"), /Ambiguous/);
  assert.throws(() => resolveGameplayOverlay(config, {...bindings, events:[]}, "test"), /Missing gameplay event/);
  for (const override of [
    {"UI-GAME-LEVER": {eventId:"INVALID"}},
    {"UI-GAME-LEVER": {diameterPx:-2}},
    {"UI-GAME-LEVER": {deadZone:1}},
    {"UI-GAME-LEVER": {leftPercent:101}},
    {"INVALID": {diameterPx:2}}
  ]) assert.throws(() => resolveGameplayOverlay(config, bindings, "test", override), /Invalid/);
});

class FakeNode {
  constructor(document, tagName) {
    this.ownerDocument = document;
    this.tagName = tagName;
    this.children = [];
    this.style = {};
    this.dataset = {};
    this.events = new Map();
    this.captured = new Set();
  }
  appendChild(node) {this.children.push(node); node.parent = this}
  remove() {this.parent.children = this.parent.children.filter(node => node !== this)}
  setAttribute(key,value) {this[key] = value}
  addEventListener(type, listener) {this.events.set(type, listener)}
  removeEventListener(type, listener) {if (this.events.get(type) === listener) this.events.delete(type)}
  fire(type, event={}) {this.events.get(type)?.(event)}
  getBoundingClientRect() {return {left:0, top:0, width:100, height:100}}
  setPointerCapture(id) {this.captured.add(id)}
  hasPointerCapture(id) {return this.captured.has(id)}
  releasePointerCapture(id) {this.captured.delete(id)}
}
const fakeHost = () => {
  const document = {createElement: name => new FakeNode(document, name)};
  document.defaultView = new FakeNode(document, "window");
  return new FakeNode(document, "host");
};

test("mount only the registered lever and attack; dispatch via remapped programs; release and dispose stop movement", async () => {
  const container = fakeHost();
  const changed = structuredClone(bindings);
  changed.programs[0].id = "CUSTOM-DRIVE";
  changed.programs[0].handlerKey = "custom.drive";
  changed.events[0].id = "CUSTOM-EVENT";
  changed.events[0].programId = "CUSTOM-DRIVE";
  const log = [];
  const runtime = mountGameplayOverlay({container, masterConfig:config, eventBindings:changed,
    handlers:{"custom.drive": event => log.push(event), "combat.attack":event => log.push(event)}});
  const [overlay] = container.children;
  const [lever, attack] = overlay.children;
  assert.equal(overlay.children.length, 2);
  assert.equal(lever.dataset.uiMasterId, "UI-GAME-LEVER");
  assert.equal(attack.textContent, "攻撃");
  assert.match(lever.style.width, /112px/);
  lever.fire("pointerdown", {pointerId:1,clientX:100,clientY:50});
  lever.fire("pointermove", {pointerId:2,clientX:0,clientY:50}); // different finger ignored
  attack.fire("click");
  lever.fire("pointercancel", {pointerId:1});
  await Promise.resolve();
  assert.equal(log.length, 3);
  assert.equal(log[0].programId, "CUSTOM-DRIVE");
  assert.equal(log[0].eventId, "CUSTOM-EVENT");
  assert.deepEqual(log[0].payload, {x:1, y:0, strength:1});
  assert.deepEqual(log[1].payload, {pressed:true});
  assert.deepEqual(log[2].payload, {x:0,y:0,strength:0});
  lever.fire("pointerdown", {pointerId:1,clientX:50,clientY:0});
  runtime.dispose();
  runtime.dispose();
  assert.deepEqual(log.at(-1).payload, {x:0,y:0,strength:0});
  assert.equal(container.children.length, 0);
  assert.equal(lever.events.size, 0);
});

test("mount fails before adding DOM when a registered program handler is missing", () => {
  const container = fakeHost();
  assert.throws(() => mountGameplayOverlay({container, masterConfig:config, eventBindings:bindings, handlers:{}}), /Missing gameplay handler/);
  assert.equal(container.children.length, 0);
});

test("HUD uses CSS safe-area clamps without changing atomic master geometry", () => {
  const container = fakeHost();
  const handlers = Object.fromEntries(bindings.programs.map(program => [program.handlerKey, () => {}]));
  const runtime = mountGameplayOverlay({container, masterConfig:config, eventBindings:bindings, handlers});
  const [lever, attack] = container.children[0].children;
  for (const control of [lever, attack]) {
    assert.match(control.style.bottom, /safe-area-inset-bottom/);
    assert.match(control.style.bottom, /safe-area-inset-top/);
  }
  assert.match(lever.style.left, /safe-area-inset-left/);
  assert.match(attack.style.right, /safe-area-inset-right/);
  assert.equal(lever.style.width, "min(112px, 45cqw, 45cqh)");
  assert.equal(attack.style.width, "min(76px, 45cqw, 45cqh)");
  assert.match(config.rules.at(-1), /Portrait and landscape/);
  runtime.dispose();
});

test("lostpointercapture and window blur both release movement without stale finger control", async () => {
  const container = fakeHost();
  const log = [];
  const handlers = Object.fromEntries(bindings.programs.map(program => [program.handlerKey, event => log.push(event)]));
  const runtime = mountGameplayOverlay({container, masterConfig:config, eventBindings:bindings, handlers});
  const lever = container.children[0].children[0];
  const pointer = (pointerId) => ({pointerId, clientX:100, clientY:50});
  lever.fire("pointerdown", pointer(7));
  lever.fire("lostpointercapture", pointer(7));
  lever.fire("pointermove", pointer(7));
  await Promise.resolve();
  assert.deepEqual(log.at(-1).payload, {x:0,y:0,strength:0});
  lever.fire("pointerdown", pointer(8));
  container.ownerDocument.defaultView.fire("blur");
  await Promise.resolve();
  assert.deepEqual(log.at(-1).payload, {x:0,y:0,strength:0});
  runtime.dispose();
});

test("multi-touch attack, pointerleave, cancellation and pointerup do not leave movement held", async () => {
  const container = fakeHost();
  const log = [];
  const handlers = Object.fromEntries(bindings.programs.map(program => [program.handlerKey, event => log.push(event)]));
  const runtime = mountGameplayOverlay({container, masterConfig:config, eventBindings:bindings, handlers});
  const [lever, attack] = container.children[0].children;
  const finger = (pointerId, clientX=100, clientY=50) => ({pointerId, clientX, clientY, preventDefault() {}});
  lever.fire("pointerdown", finger(1));
  lever.fire("pointerdown", finger(2));
  attack.fire("click");
  lever.fire("pointermove", finger(2, 0));
  lever.fire("pointerup", finger(2));
  await Promise.resolve();
  assert.equal(log.filter(e => e.payload?.pressed).length, 1);
  assert.equal(log.filter(e => e.payload?.strength === 1).length, 1);
  lever.fire("pointerup", finger(1));
  await Promise.resolve();
  assert.deepEqual(log.at(-1).payload, {x:0,y:0,strength:0});
  lever.fire("pointerdown", finger(3));
  lever.captured.delete(3); // simulate capture loss outside the viewport
  lever.fire("pointerleave", finger(3));
  await Promise.resolve();
  assert.deepEqual(log.at(-1).payload, {x:0,y:0,strength:0});
  lever.fire("pointerdown", finger(4));
  lever.fire("pointercancel", finger(4));
  await Promise.resolve();
  assert.deepEqual(log.at(-1).payload, {x:0,y:0,strength:0});
  runtime.dispose();
});

test("active analog input resets on resize, rotation, pagehide and ignores old pointer movement", async () => {
  const container = fakeHost(), log=[];
  const handlers=Object.fromEntries(bindings.programs.map(p=>[p.handlerKey,e=>log.push(e)]));
  const runtime=mountGameplayOverlay({container,masterConfig:config,eventBindings:bindings,handlers});
  const lever=container.children[0].children[0], window=container.ownerDocument.defaultView;
  for(const event of ["resize","orientationchange","pagehide"]){
    const pointer={pointerId:1,clientX:100,clientY:50};
    lever.fire("pointerdown",pointer);
    assert.equal(log.at(-1).payload.strength,1);
    window.fire(event);
    assert.deepEqual(log.at(-1).payload,{x:0,y:0,strength:0});
    const count=log.length;
    lever.fire("pointermove",pointer);
    assert.equal(log.length,count);
  }
  runtime.dispose();
});
