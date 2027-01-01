import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('data/migration/dev2-character-audio/source-manifest.json',root))).characters[0];
const read=(file,sha)=>{
 const bytes=readFileSync(new URL(file,root));assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha);
 assert.equal(bytes.toString('ascii',0,4),'glTF');assert.equal(bytes.readUInt32LE(8),bytes.length);
 return JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
};
const nodeDetails=(g,i)=>{const n=g.nodes[i],mesh=g.meshes?.[n.mesh];return {i,name:n.name,mesh:mesh?.name,skin:n.skin,translation:n.translation,rotation:n.rotation,scale:n.scale,matrix:n.matrix,
 bounds:mesh?.primitives?.map(p=>{const a=g.accessors[p.attributes.POSITION];return {min:a.min,max:a.max,vertices:a.count,material:g.materials?.[p.material]?.name}})}};
test('inspect exact P245 head and R53 body docking inputs without altering either GLB',()=>{
 const h=read(manifest.faceSource.localPath,manifest.faceSource.gitBlobSha);
 const b=read(manifest.registeredFallback.localPath,manifest.registeredFallback.sourceBlobSha);
 assert.equal(h.skins?.length??0,0);assert.ok(b.skins.length>0);
 const jointIndices=[...new Set(b.skins.flatMap(s=>s.joints))];
 const pattern=/head|neck|face|hair|eye|mouth|teeth|tongue|lash|brow|ear|jaw|skull|nose|lip/i;
 const headNodes=h.nodes.map((n,i)=>nodeDetails(h,i));
 const bodyMatches=b.nodes.flatMap((n,i)=>pattern.test(n.name||'')||pattern.test(b.meshes?.[n.mesh]?.name||'')?[nodeDetails(b,i)]:[]);
 const joints=jointIndices.filter(i=>pattern.test(b.nodes[i].name||'')).map(i=>nodeDetails(b,i));
 console.log('P245_DOCKING_HEAD_NODES',JSON.stringify(headNodes));
 console.log('P245_DOCKING_BODY_MATCHES',JSON.stringify(bodyMatches));
 console.log('P245_DOCKING_BODY_JOINTS',JSON.stringify(joints));
 console.log('P245_DOCKING_BODY_MESH_NODE_NAMES',JSON.stringify(b.nodes.filter(n=>n.mesh!==undefined).map(n=>n.name)));
 console.log('P245_DOCKING_BODY_CLIPS',JSON.stringify(b.animations.map(x=>x.name)));
 assert.ok(h.animations.every(a=>a.channels.every(c=>c.target.path==='weights')));
 assert.ok(['idle','walk','slash_down'].every(n=>b.animations.some(a=>a.name===n)));
 // This is a diagnostic only. No arbitrary neck alignment, mesh removal or formal registration.
});
