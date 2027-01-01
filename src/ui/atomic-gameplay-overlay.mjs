// Runtime UI is resolved from atomic masters, not duplicated screen layout defaults.
import {leverVector} from "./gameplay-controls.mjs";
import {createEventDispatcher} from "../core/event-dispatcher.mjs";

const ENVIRONMENTS = ["test", "production"];
const TYPE_FIELDS = {
  "analog-stick": ["leftPercent", "bottomPercent", "diameterPx", "deadZone"],
  "action-button": ["rightPercent", "bottomPercent", "diameterPx"]
};
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
function indexRecords(records, label) {
  if (!Array.isArray(records)) throw Error("Missing " + label);
  const result = new Map();
  for (const record of records) {
    if (!isRecord(record) || typeof record.id !== "string" || !record.id || result.has(record.id)) {
      throw Error("Invalid or duplicate " + label + " ID");
    }
    result.set(record.id, record);
  }
  return result;
}
function validateGeometry(type, geometry) {
  const fields = Object.hasOwn(TYPE_FIELDS,type) ? TYPE_FIELDS[type] : null;
  if (!fields || !isRecord(geometry) || Object.keys(geometry).some(k => k !== "anchor" && !fields.includes(k))) {
    throw Error("Invalid control geometry");
  }
  const expectedAnchor = type === "analog-stick" ? "bottom-left" : "bottom-right";
  if (geometry.anchor !== expectedAnchor) throw Error("Invalid control anchor");
  for (const key of fields) {
    const value = geometry[key];
    if (!Number.isFinite(value) || value < 0 ||
      (key.endsWith("Percent") && value > 100) ||
      (key === "diameterPx" && value <= 0) ||
      (key === "deadZone" && value >= 1)) throw Error("Invalid control geometry: " + key);
  }
}
function validateOverrides(overrides, masters) {
  if (!isRecord(overrides)) throw Error("Invalid placement overrides");
  for (const [id, value] of Object.entries(overrides)) {
    const master = masters.get(id);
    if (!master || !isRecord(value) || Object.keys(value).some(k => !TYPE_FIELDS[master.type]?.includes(k))) {
      throw Error("Invalid control override: " + id);
    }
    validateGeometry(master.type, {...master.defaults, ...value});
  }
}
function resolvePlacement(masterConfig, environment) {
  if (masterConfig?.schemaVersion !== 1 || !ENVIRONMENTS.includes(environment)) throw Error("Invalid UI master or environment");
  const masters = indexRecords(masterConfig.atomicMasters, "atomic master");
  const compositions = indexRecords(masterConfig.compositions, "composition");
  const placements = masterConfig.placements;
  for (const name of ENVIRONMENTS) {
    const record = placements?.[name];
    if (!record?.id || typeof record.storageKey !== "string" || !record.storageKey.includes(":" + name + ":")) {
      throw Error("Invalid UI placement: " + name);
    }
  }
  if (placements.test.storageKey === placements.production.storageKey || placements.test.id === placements.production.id) {
    throw Error("UI environments must be independent");
  }
  const placement = placements[environment];
  const componentIds = compositions.get(placement.compositionId)?.componentIds;
  if (!Array.isArray(componentIds) || componentIds.length !== 2 || new Set(componentIds).size !== 2) {
    throw Error("Gameplay requires exactly two distinct controls");
  }
  const active = new Map();
  const types = new Set();
  for (const id of componentIds) {
    const master = masters.get(id);
    if (!master || !Object.hasOwn(TYPE_FIELDS, master.type) || types.has(master.type) || typeof master.label !== "string" || !master.label.trim()) {
      throw Error("Missing or invalid gameplay master: " + id);
    }
    validateGeometry(master.type, master.defaults);
    active.set(id, master);
    types.add(master.type);
  }
  validateOverrides(placement.overrides, active);
  return {placement, active};
}
function mergeOverrides(base, override) {
  const merged = Object.create(null);
  for (const id of new Set([...Object.keys(base), ...Object.keys(override)])) {
    merged[id] = {...base[id], ...override[id]};
  }
  return merged;
}
// Resolve the placement only. The separately supplied overrides can change geometry, not events or IDs.
export function resolveGameplayOverlay(masterConfig, eventBindings, environment, overrides = {}) {
  const {placement, active} = resolvePlacement(masterConfig, environment);
  validateOverrides(overrides, active);
  const resolvedOverrides = mergeOverrides(placement.overrides, overrides);
  const eventIndex = indexRecords(eventBindings?.events, "event");
  const programs = indexRecords(eventBindings?.programs, "program");
  const bindingsByMaster = new Map();
  for (const event of eventIndex.values()) {
    if (!programs.has(event.programId)) throw Error("Unknown event program: " + event.programId);
    if (!active.has(event.sourceUiMasterId)) continue;
    if (bindingsByMaster.has(event.sourceUiMasterId)) throw Error("Ambiguous gameplay event binding: " + event.sourceUiMasterId);
    bindingsByMaster.set(event.sourceUiMasterId, event.id);
  }
  const controls = Array.from(active.values(), master => {
    const eventId = bindingsByMaster.get(master.id);
    if (!eventId) throw Error("Missing gameplay event binding: " + master.id);
    return {id: master.id, type: master.type, label: master.label, eventId,
      geometry: {...master.defaults, ...resolvedOverrides[master.id]}};
  });
  return {placementId: placement.id, environment, storageKey: placement.storageKey, controls};
}
export function loadGameplayOverlay(masterConfig, eventBindings, environment, storage) {
  const resolved = resolveGameplayOverlay(masterConfig, eventBindings, environment);
  if (!storage?.getItem) return resolved;
  try {
    const raw = storage.getItem(resolved.storageKey);
    if (raw === null) return resolved;
    const saved = JSON.parse(raw);
    if (!isRecord(saved) || saved.schemaVersion !== 1 || saved.placementId !== resolved.placementId) return resolved;
    return resolveGameplayOverlay(masterConfig, eventBindings, environment, saved.overrides);
  } catch {
    return resolved;
  }
}
export function saveGameplayOverlayOverrides(masterConfig, eventBindings, environment, overrides, storage) {
  if (!storage?.setItem) throw Error("UI storage unavailable");
  const resolved = resolveGameplayOverlay(masterConfig, eventBindings, environment, overrides);
  storage.setItem(resolved.storageKey, JSON.stringify({schemaVersion: 1, placementId: resolved.placementId, overrides}));
  return resolved;
}

// Host supplies a positioned container; the overlay does not own or overwrite the scene canvas.
export function mountGameplayOverlay({container, masterConfig, eventBindings, handlers, environment = "test", storage, onError = console.error}) {
  const document = container?.ownerDocument;
  if (!document?.createElement || !container.appendChild) throw Error("Gameplay overlay needs a DOM container");
  const resolved = loadGameplayOverlay(masterConfig, eventBindings, environment, storage);
  const dispatch = createEventDispatcher({...eventBindings, handlers});
  const programById = new Map(eventBindings.programs.map(p => [p.id, p]));
  const eventById = new Map(eventBindings.events.map(e => [e.id, e]));
  for (const control of resolved.controls) {
    const handlerKey = programById.get(eventById.get(control.eventId).programId).handlerKey;
    if (!Object.hasOwn(handlers ?? {}, handlerKey) || typeof handlers[handlerKey] !== "function") {
      throw Error("Missing gameplay handler: " + handlerKey);
    }
  }

  const overlay = document.createElement("div");
  overlay.className = "gameplay-overlay";
  overlay.dataset.placementId = resolved.placementId;
  Object.assign(overlay.style, {position:"absolute", inset:"0", pointerEvents:"none", containerType:"size", overflow:"hidden"});
  const cleanup = [];
  let disposed = false;
  const emit = (control, payload) => {
    if (disposed) return;
    void dispatch(control.eventId, payload).catch(onError);
  };
  const listen = (node, type, fn) => {
    if (!node?.addEventListener) return;
    node.addEventListener(type, fn);
    cleanup.push(() => node.removeEventListener(type, fn));
  };
  const resetters = [];
  for (const control of resolved.controls) {
    const isLever = control.type === "analog-stick";
    const element = document.createElement(isLever ? "div" : "button");
    element.dataset.uiMasterId = control.id;
    element.setAttribute("aria-label", control.label);
    const geometry = control.geometry;
    // Container-relative safety clamp keeps both controls inside their independent half of the screen.
    const size = `min(${geometry.diameterPx}px, 45cqw, 45cqh)`;
    const side = geometry.anchor === "bottom-left" ? "left" : "right";
    Object.assign(element.style, {
      position:"absolute", width:size, height:size, minHeight:"0", minWidth:"0", boxSizing:"border-box",
      [side]:`clamp(env(safe-area-inset-${side}, 0px), ${geometry[side + "Percent"]}%, calc(50% - ${size}))`,
      bottom:`clamp(max(env(safe-area-inset-bottom, 0px), var(--gameplay-footer-clearance, 0px)), ${geometry.bottomPercent}%, calc(100% - ${size} - env(safe-area-inset-top, 0px)))`,
      pointerEvents:"auto", touchAction:"none", userSelect:"none", borderRadius:"50%",
      border:"1px solid rgba(255,255,255,.6)", background:"rgba(20,29,43,.58)", color:"#fff",
      padding:"0", display:"grid", placeItems:"center"
    });
    if (isLever) {
      const thumb = document.createElement("span");
      Object.assign(thumb.style, {width:"45%", height:"45%", borderRadius:"50%", background:"#b9c8dc", pointerEvents:"none"});
      element.appendChild(thumb);
      let pointerId = null;
      const move = event => {
        if (event.pointerId !== pointerId) return;
        event.preventDefault?.();
        const bounds = element.getBoundingClientRect();
        const radius = Math.min(bounds.width, bounds.height) / 2;
        if (!(radius > 0)) return;
        const vector = leverVector(event.clientX - bounds.left - bounds.width / 2, event.clientY - bounds.top - bounds.height / 2, radius, geometry.deadZone);
        thumb.style.transform = `translate(${vector.x * radius * 0.55}px, ${vector.y * radius * 0.55}px)`;
        emit(control, vector);
      };
      const release = () => {
        if (pointerId === null) return;
        const released = pointerId;
        pointerId = null;
        try { if (element.hasPointerCapture?.(released)) element.releasePointerCapture(released); } catch { /* cancellation race */ }
        thumb.style.transform = "";
        emit(control, {x:0, y:0, strength:0});
      };
      listen(element, "pointerdown", event => {
        if (pointerId !== null || (event.pointerType === "mouse" && event.button !== 0)) return;
        pointerId = event.pointerId;
        try { element.setPointerCapture?.(pointerId); } catch { /* the pointer may already be cancelled */ }
        move(event);
      });
      listen(element, "pointermove", move);
      for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
        listen(element, name, event => { if (event.pointerId === pointerId) release(); });
      }
      listen(element, "pointerleave", event => {
        if (event.pointerId === pointerId && !element.hasPointerCapture?.(pointerId)) release();
      });
      // Layout can move under an active touch on rotation. Reset rather than apply
      // a stale screen-space vector to the new geometry.
      for (const name of ["blur", "resize", "orientationchange", "pagehide"]) {
        listen(document.defaultView, name, release);
      }
      listen(document, "visibilitychange", () => { if (document.hidden) release(); });
      resetters.push(release);
    } else {
      element.type = "button";
      element.textContent = control.label;
      listen(element, "click", () => emit(control, {pressed:true}));
    }
    overlay.appendChild(element);
  }
  container.appendChild(overlay);
  return {
    controls: resolved.controls, placementId: resolved.placementId,
    dispose() {
      if (disposed) return;
      for (const reset of resetters) reset();
      disposed = true;
      for (const remove of cleanup) remove();
      overlay.remove();
    }
  };
}
