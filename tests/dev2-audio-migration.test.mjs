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

test("P245 face archive matches both saved source copies and must never be admitted as a playable character",()=>{
 const character=manifest.characters[0], f=character.faceSource;
 const bin=read(f.localPath);assert.equal(bin.length,f.bytes);assert.equal(sha(bin),f.gitBlobSha);
 assert.equal(createHash("sha256").update(bin).digest("hex"),f.sha256);
 assert.equal(bin.toString("ascii",0,4),"glTF");assert.equal(bin.readUInt32LE(4),2);assert.equal(bin.readUInt32LE(8),bin.length);
 const gltf=JSON.parse(bin.toString("utf8",20,20+bin.readUInt32LE(12)));
 assert.equal(gltf.meshes.length,26);assert.equal(gltf.skins?.length??0,0);
 assert.equal(gltf.animations.length,20);
 assert.ok(gltf.animations.every(a=>a.channels.every(c=>c.target.path==="weights")));
 assert.equal(character.localPath,null);assert.equal(character.formalPlacementAllowed,false);
 assert.equal(f.formalPlacementAllowed,false);
});

test("independent R53 inspection body has real skin and clips, not a P245 substitute",()=>{
 const f=manifest.characters[0].registeredFallback,bin=read(f.localPath);
 assert.equal(sha(bin),f.sourceBlobSha);assert.equal(createHash("sha256").update(bin).digest("hex"),f.sourceSHA256Claim);
 const gltf=JSON.parse(bin.toString("utf8",20,20+bin.readUInt32LE(12)));
 assert.equal(gltf.skins.length,17);assert.equal(gltf.animations.length,51);
 for(const name of ["idle","walk","slash_down"]){
  const clip=gltf.animations.find(a=>a.name===name);assert.ok(clip);
  assert.ok(clip.channels.some(c=>c.target.path==="rotation"));
 }
 const profile=JSON.parse(read("design/walk3d-inspection-character.json"));
 assert.notEqual(profile.characterMaster.id,manifest.characters[0].proposedNewId);
 assert.equal(profile.modelAsset.isP245,false);assert.equal(profile.modelAsset.formalPlacementAllowed,false);
 assert.equal(manifest.characters[0].localPath,null);
});
