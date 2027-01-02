// Export the exact previously mounted Three.js registered rock, not an alternate DEV2 candidate.
// Invoke with path to the pinned Three 0.170.0 CJS build.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const THREE=createRequire(import.meta.url)(resolve(process.argv[2]));
if(THREE.REVISION!=='170')throw Error('Expected pinned Three r170');
const registry=JSON.parse(readFileSync('data/migration/dev2-erindor/source/object-registry.json','utf8'));
function find(o){if(!o||typeof o!=='object')return null;if(o.id==='ERD_FIELD_ROCK_INSTANCED_V1')return o;for(const v of Object.values(o)){const r=find(v);if(r)return r}return null}
const r=find(registry);if(!r||r.renderProfile!=='lowpoly_rock_instanced_v1')throw Error('Registered rock missing');
const h=r.dimensions.height_m;
const g=new THREE.IcosahedronGeometry(h*.65,0);g.scale(1,.58,.85);g.translate(0,h*.31,0);g.computeBoundingBox();
const min=g.boundingBox.min.toArray(),max=g.boundingBox.max.toArray();
const pos=g.getAttribute('position').array,norm=g.getAttribute('normal').array;
const bytes=Buffer.concat([Buffer.from(pos.buffer,pos.byteOffset,pos.byteLength),Buffer.from(norm.buffer,norm.byteOffset,norm.byteLength)]);
let volume=0;for(let i=0;i<pos.length;i+=9){const [ax,ay,az,bx,by,bz,cx,cy,cz]=pos.slice(i,i+9);volume+=(ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx))/6}
const color=new THREE.Color(0x8b8e7c);
const doc={asset:{version:'2.0',generator:'NEWDEV registered procedural rock export, Three r170'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name:r.id}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1},material:0}]}],materials:[{name:'MAT-DEV2-STONE_GREY_DRAFT',pbrMetallicRoughness:{baseColorFactor:[color.r,color.g,color.b,1],metallicFactor:0,roughnessFactor:.96}}],buffers:[{byteLength:bytes.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:pos.byteLength,target:34962},{buffer:0,byteOffset:pos.byteLength,byteLength:norm.byteLength,target:34962}],accessors:[{bufferView:0,componentType:5126,count:pos.length/3,type:'VEC3',min,max},{bufferView:1,componentType:5126,count:norm.length/3,type:'VEC3'}]};
let json=Buffer.from(JSON.stringify(doc));json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(20+json.length+8+bytes.length,8);header.writeUInt32LE(json.length,12);header.writeUInt32LE(0x4e4f534a,16);
const bh=Buffer.alloc(8);bh.writeUInt32LE(bytes.length,0);bh.writeUInt32LE(0x004e4942,4);
const glb=Buffer.concat([header,json,bh,bytes]),path='assets/migration/dev2-erindor/derived/ERD_FIELD_ROCK_INSTANCED_V1.glb';
writeFileSync(path,glb);
const profilePath='design/dev2-world-runtime-profile.json',p=JSON.parse(readFileSync(profilePath,'utf8'));
p.registeredGeometryAssets={[r.id]:{assetId:'ASSET-ERD-FIELD-ROCK-EXACT-GLB-DEV',path,sourceMasterId:r.id,sourceRenderProfile:r.renderProfile,sourceHeightM:h,provenance:'exact existing registered procedural geometry; not alternate candidate',qualityStatus:'test-only',formalPlacementAllowed:false,sha256:createHash('sha256').update(glb).digest('hex'),bytes:glb.length,triangles:pos.length/9,bounds:{min,max},meshVolumeM3:Math.abs(volume),obbVolumeM3:max.reduce((v,n,i)=>v*(n-min[i]),1)}};
writeFileSync(profilePath,JSON.stringify(p,null,2)+'\n');
console.log(JSON.stringify(p.registeredGeometryAssets));
