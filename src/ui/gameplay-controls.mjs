// Data-driven gameplay controls; test and production settings never share storage.
export const CONTROL_IDS=Object.freeze(["movementLever","attackButton"]);
export function validateGameplayControls(config,environment) {
 const e=config?.environments?.[environment];
 if(!["test","production"].includes(environment)||!e?.persist||typeof e.storageKey!=="string"||!e.storageKey.includes(":"+environment+":"))throw Error("Invalid environment settings");
 if(Object.keys(e.controls??{}).sort().join(",")!==[...CONTROL_IDS].sort().join(","))throw Error("Only lever and attack controls are supported");
 const {movementLever:l,attackButton:a}=e.controls;
 if(!l.enabled||!a.enabled||l.anchor!=="bottom-left"||a.anchor!=="bottom-right")throw Error("Invalid control anchors");
 for(const n of [l.leftPercent,l.bottomPercent,l.diameterPx,l.deadZone,a.rightPercent,a.bottomPercent,a.diameterPx])if(!Number.isFinite(n)||n<0)throw Error("Invalid control geometry");
 if(l.deadZone>=1||a.actionId!=="ACT-ATTACK")throw Error("Invalid action settings");
 return structuredClone(e);
}
export function loadGameplayControls(config,environment,storage) {
 const defaults=validateGameplayControls(config,environment);
 if(!storage)return defaults;
 try {const saved=JSON.parse(storage.getItem(defaults.storageKey));if(!saved)return defaults;
  const merged=structuredClone(config);merged.environments[environment]={...defaults,controls:{movementLever:{...defaults.controls.movementLever,...saved.controls?.movementLever},attackButton:{...defaults.controls.attackButton,...saved.controls?.attackButton}}};
  return validateGameplayControls(merged,environment);
 }catch{return defaults;}
}
export function saveGameplayControls(config,environment,settings,storage){
 if(!storage?.setItem)throw Error("Storage unavailable");
 const merged=structuredClone(config);merged.environments[environment]=settings;
 const valid=validateGameplayControls(merged,environment);
 storage.setItem(valid.storageKey,JSON.stringify({controls:valid.controls}));
 return valid;
}
export function leverVector(dx,dy,radius,deadZone=0.15){
 if(![dx,dy,radius,deadZone].every(Number.isFinite)||radius<=0||deadZone<0||deadZone>=1)throw Error("Invalid lever input");
 const magnitude=Math.min(1,Math.hypot(dx,dy)/radius);
 if(magnitude<=deadZone)return {x:0,y:0,strength:0};
 const strength=(magnitude-deadZone)/(1-deadZone),angle=Math.atan2(dy,dx);
 return {x:Math.cos(angle)*strength,y:Math.sin(angle)*strength,strength};
}
