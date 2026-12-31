import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveTestContinentBgm,createTestBgmPlayer} from "../src/core/test-continent-bgm.mjs";
const m=JSON.parse(readFileSync(new URL("../data/migration/dev2-character-audio/source-manifest.json",import.meta.url)));
test("test continent inherits exact assigned BGM; no fallback or production admission",()=>{
 const t=resolveTestContinentBgm(m,"ERINDOR_CONTINENT");
 assert.equal(t.id,"BGM_FIELD");assert.equal(t.sourceBlobSha,"c4b021c1d0d2a9ed2944284d872f2e4f467c92df");
 assert.throws(()=>resolveTestContinentBgm(m,"UNKNOWN"));
 assert.throws(()=>resolveTestContinentBgm({...m,formalPlacementAllowed:true},"ERINDOR_CONTINENT"));
});
test("test player starts once on user interaction and releases audio on dispose",async()=>{
 const track=resolveTestContinentBgm(m,"ERINDOR_CONTINENT");
 let played=0,paused=0;
 const audio={play(){played++;return Promise.resolve()},pause(){paused++},removeAttribute(){},load(){}};
 const player=createTestBgmPlayer({track,rootUrl:"https://test.invalid/",volume:.45,audioFactory:()=>audio});
 assert.equal(played,0);assert.equal(await player.start(),true);assert.equal(await player.start(),false);
 assert.equal(audio.src,"https://test.invalid/assets/migration/dev2-character-audio/forest.ogg");assert.equal(audio.loop,true);
 player.dispose();assert.equal(paused,1);assert.equal(await player.start(),false);
});
