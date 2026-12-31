import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.1/build/three.module.js';
import {OrbitControls} from 'https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/controls/OrbitControls.js';
const status=document.querySelector('#status'),canvas=document.querySelector('#scene');
try{
const response=await fetch('./data/stage-3d.json');if(!response.ok)throw Error('テストJSONの取得に失敗');
const data=await response.json();
const scene=new THREE.Scene();scene.background=new THREE.Color('#a5c8e4');scene.fog=new THREE.Fog('#a5c8e4',85,185);
const camera=new THREE.PerspectiveCamera(55,1,.1,400);const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'default'});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;
scene.add(new THREE.HemisphereLight(0xdff1ff,0x50634b,2));
const sun=new THREE.DirectionalLight(0xfff1d4,2.5);sun.position.set(-25,55,30);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.camera.left=-65;sun.shadow.camera.right=65;sun.shadow.camera.top=65;sun.shadow.camera.bottom=-65;scene.add(sun);
const mat=(c)=>new THREE.MeshStandardMaterial({color:c,roughness:0.9});
const grass=mat('#547c3e'),road=mat('#ae9b75'),wood=mat('#765038'),leaf=mat('#2f6835'),rock=mat('#7d8587'),wall=mat('#c4b89c'),roof=mat('#754c3f');
function height(x,z){return (Math.sin(x*.12)*Math.cos(z*.09)+Math.sin((x+z)*.055))*.95}
const n=data.terrain.segments,s=data.terrain.size;
const geo=new THREE.PlaneGeometry(s,s,n,n);geo.rotateX(-Math.PI/2);
const pos=geo.attributes.position;for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i);pos.setY(i,height(x,z))}geo.computeVertexNormals();
const ground=new THREE.Mesh(geo,grass);ground.receiveShadow=true;scene.add(ground);
function mesh(g,m,x,y,z){const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;scene.add(o);return o}
for(let z=-48;z<=48;z+=2){const x=Math.sin(z*.06)*4;const tile=mesh(new THREE.BoxGeometry(9,.12,2.1),road,x,height(x,z)+.08,z);tile.rotation.y=Math.atan(Math.cos(z*.06)*.24)}
for(const o of data.objects){const y=height(o.x,o.z);if(o.type==='tree'){mesh(new THREE.CylinderGeometry(.35,.55,5,7),wood,o.x,y+2.5,o.z);mesh(new THREE.ConeGeometry(2.8,7,8),leaf,o.x,y+7,o.z);mesh(new THREE.ConeGeometry(2.2,5,8),leaf,o.x,y+9,o.z)}
if(o.type==='rock'){const m=mesh(new THREE.DodecahedronGeometry(2.4,0),rock,o.x,y+1.1,o.z);m.scale.set(1.3,.7,1)}
if(o.type==='house'){mesh(new THREE.BoxGeometry(7,5,6),wall,o.x,y+2.5,o.z);const g=mesh(new THREE.ConeGeometry(5.7,3,4),roof,o.x,y+6.3,o.z);g.rotation.y=Math.PI/4}
if(o.type==='tower'){mesh(new THREE.CylinderGeometry(3,3.6,12,10),wall,o.x,y+6,o.z);mesh(new THREE.ConeGeometry(4.2,4,10),roof,o.x,y+14,o.z)}}
const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.target.set(0,1,0);controls.maxPolarAngle=Math.PI*.48;controls.minDistance=12;controls.maxDistance=130;
function reset(){camera.position.set(48,43,65);controls.target.set(0,1,0);controls.update()}reset();document.querySelector('#reset').onclick=reset;
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}new ResizeObserver(resize).observe(canvas);resize();
renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera)});
status.textContent=data.name+' / '+data.objects.length+'個の仮オブジェクト / 実ゲーム非接続 / 保存なし';
}catch(e){status.textContent='3D表示失敗: '+e.message+'（ネットワーク接続とWebGL対応を確認してください）';console.error(e)}
