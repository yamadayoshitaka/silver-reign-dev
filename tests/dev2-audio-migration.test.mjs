import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const root=new URL("../",import.meta.url);
const read=path=>readFileSync(new URL(path,root));
const manifest=JSON.parse(read("data/migration/dev2-character-audio/source-manifest.json"));
const sha=buffer=>createHash("sha1").update("blob "+buffer.length+"\0").update(buffer).digest("hex");
test("preserves exact source audio bytes and snapshots by Git blob SHA",()=>{
 for(const record of [...manifest.tracks,...manifest.sourceSnapshots])assert.equal(sha(read(record.localPath)),record.sourceBlobSha,record.localPath);
 assert.equal(manifest.tracks.length,3);
});
test("preserves source continent assignment without adopting unverified character or music",()=>{
 assert.equal(manifest.continentBgm.oldContinentId,"ERINDOR_CONTINENT");
 assert.equal(manifest.continentBgm.oldBgmId,"BGM_FIELD");
 assert.equal(manifest.continentBgm.proposedNewBgmId,"BGM_FIELD");
 assert.equal(manifest.formalPlacementAllowed,false);
 assert.ok(manifest.tracks.every(t=>t.formalPlacementAllowed===false));
 assert.ok(manifest.characters.every(c=>c.formalPlacementAllowed===false&&c.localPath===null));
});
