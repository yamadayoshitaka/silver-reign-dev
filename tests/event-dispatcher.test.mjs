import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createEventDispatcher} from "../src/core/event-dispatcher.mjs";
const registry=JSON.parse(readFileSync(new URL("../design/event-program-bindings.json",import.meta.url),"utf8"));
test("attack and lever dispatch by event ID to program ID",async()=>{
 const seen=[];const handlers={"movement.analog":x=>{seen.push(x);return "move"},"combat.attack":x=>{seen.push(x);return "attack"}};
 const dispatch=createEventDispatcher({...registry,handlers});
 assert.equal(await dispatch("EVT-ATTACK-PRESS",{pressed:true}),"attack");
 assert.equal(await dispatch("EVT-LEVER-MOVE",{x:0.5}),"move");
 assert.equal(seen[0].programId,"PGM-COMBAT-ATTACK");
 assert.equal(seen[1].programId,"PGM-MOVEMENT-ANALOG");
});
test("invalid references and missing handlers fail closed",async()=>{
 assert.throws(()=>createEventDispatcher({programs:[],events:[{id:"bad",programId:"missing"}]}));
 const dispatch=createEventDispatcher({...registry,handlers:{}});
 await assert.rejects(dispatch("EVT-ATTACK-PRESS"),/Unregistered handler/);
});

test("prototype methods are never trusted program handlers",async()=>{
 const dispatch=createEventDispatcher({events:[{id:"E",programId:"P"}],programs:[{id:"P",handlerKey:"constructor"}],handlers:{}});
 await assert.rejects(()=>dispatch("E"),/Unregistered handler/);
});
