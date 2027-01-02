import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildRegisteredBaseColliders} from '../src/core/registered-base-colliders.mjs';
const profile=JSON.parse(readFileSync(new URL('../design/dev2-world-runtime-profile.json',import.meta.url)));
const policy=profile.collision, rock='ERD_FIELD_ROCK_INSTANCED_V1', actor={radius:.32,height:1.75};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`expected ${a} to equal ${b}`);
const row={baseId:'base',baseInstanceId:'base-instance',placementId:'placement',masterId:rock,childIndex:0,x:10,y:3,z:20,rotation:Math.PI/2,scale:1.23};
const plan={revisionId:'test-saved-revision',cells:[{baseId:row.baseId,instanceId:row.baseInstanceId}]};
function build(recipe,instance=row,materials=new Set(['MAT-DEV2-STONE_GREY_DRAFT','registered-wall'])){
 return buildRegisteredBaseColliders({plan,detail:{entries:new Map([[instance.masterId,{recipe,instances:[instance]}]])},rails:new Map(),policy,materialIds:materials,railBoundsByPath:new Map()});
}
test('registered procedural rock bound follows actual icosahedron vertex extremes, recipe height, variant scale and Y rotation',()=>{
 const phi=(1+Math.sqrt(5))/2,norm=Math.sqrt(1+phi*phi);
 const h=1.1,s=row.scale,r=.65*h*s;
 const vertices=[];
 for(const a of [-1,1])for(const b of [-1,1])vertices.push([0,a,b*phi],[a,b*phi,0],[b*phi,0,a]);
 const transformed=vertices.map(([a,b,c])=>[a*r/norm,b*r*.58/norm+.31*h*s,c*r*.85/norm]);
 const recipe={dimensions:{height_m:h},collisionComponents:[]};
 const index=build(recipe),hit=index.list()[0];assert.equal(hit.shape,'box');near(hit.yaw,row.rotation);
 near(hit.halfX,Math.max(...transformed.map(p=>Math.abs(p[0]))));
 near(hit.halfZ,Math.max(...transformed.map(p=>Math.abs(p[2]))));
 near(hit.minY,row.y+Math.max(0,Math.min(...transformed.map(p=>p[1]))));
 near(hit.maxY,row.y+Math.max(...transformed.map(p=>p[1])));
 const result=index.sweep({x:row.x-3,z:row.z,footY:row.y},{x:row.x+3,z:row.z},actor);
 assert.ok(result.blocked&&result.x<row.x-hit.halfZ);
 // Missing material and invalid recipe dimensions are rejected rather than silently defaulted.
 assert.throws(()=>build(recipe,row,new Set()),/unregistered material/);
 assert.throws(()=>build({...recipe,dimensions:{height_m:0}}),/invalid registered box/);
});
test('local component offsets and yaw preserve an entrance instead of creating a solid enclosing box',()=>{
 const instance={...row,masterId:'registered-components-test',x:0,y:0,z:0,scale:2};
 const part=(componentId,x)=>({componentId,materialId:'registered-wall',shape:'registered_box',halfExtentsM:[.65,1,.1],centerHeightM:1,centerOffsetXZ:[x,0],localYawRad:0});
 const i=build({collisionComponents:[part('left',-1.15),part('right',1.15)]},instance);
 const [left,right]=i.list();
 near(left.x,0);near(left.z,2.3);near(right.z,-2.3);near(left.yaw,Math.PI/2);
 assert.notEqual(left.id,right.id);
 const entrance=i.sweep({x:-3,z:0,footY:0},{x:3,z:0},actor);
 assert.equal(entrance.blocked,false);near(entrance.x,3);
 const wall=i.sweep({x:-3,z:2.3,footY:0},{x:3,z:2.3},actor);
 assert.equal(wall.blocked,true);assert.ok(wall.contacts.some(c=>c.componentId==='left'));
 assert.equal(i.removeComponent(left.id),true);assert.equal(i.list().length,1);
 // A malformed local transform cannot be registered.
 assert.throws(()=>build({collisionComponents:[{...part('invalid',1),centerOffsetXZ:[NaN,0]}]},instance),/invalid component offset/);
});

test('placement deletion removes all of its components without deleting neighboring placed objects',()=>{
 const instance={...row,masterId:'registered-components-test',x:0,y:0,z:0,rotation:0,scale:1};
 const component=(componentId)=>({componentId,materialId:'registered-wall',shape:'registered_box',halfExtentsM:[.5,1,.5],centerHeightM:1});
 const i=build({collisionComponents:[component('frame'),component('door')]},instance);
 const original=i.list();assert.equal(original.length,2);
 const other=i.register({...original[0],placementId:'neighbor',childIndex:1,componentId:'frame'});
 assert.equal(i.removePlacement(instance.baseInstanceId,instance.placementId),2);
 assert.equal(i.list().length,1);assert.equal(i.list()[0].id,other);
 assert.equal(i.removePlacement(instance.baseInstanceId,instance.placementId),0);
 assert.equal(i.removePlacement('unknown','neighbor'),0);
 assert.throws(()=>i.removePlacement('', 'neighbor'),/invalid placement removal/);
 assert.equal(i.removePlacement(instance.baseInstanceId,'neighbor'),1);
 assert.equal(i.list().length,0);
});

test('base deletion removes owned collision components without touching another base',()=>{
 const a={...row,masterId:'registered-components-test',x:0,z:0,rotation:0,scale:1};
 const component={componentId:'solid',materialId:'registered-wall',shape:'registered_box',halfExtentsM:[.5,1,.5],centerHeightM:1};
 const i=build({collisionComponents:[component]},a);
 i.register({...i.list()[0],baseId:'base',baseInstanceId:'base-instance',placementId:'second',childIndex:1});
 assert.equal(i.clearBase('base-instance'),2);
 assert.equal(i.list().length,0);
 assert.equal(i.clearBase('base-instance'),0);
 assert.throws(()=>i.clearBase(''),/invalid base removal/);
});

test('registered placement inspection is scoped to its own base and placement ID',()=>{
 const instance={...row,masterId:'registered-components-test',x:0,y:0,z:0,rotation:0,scale:1};
 const part=(componentId)=>({componentId,materialId:'registered-wall',shape:'registered_box',halfExtentsM:[.5,1,.5],centerHeightM:1});
 const i=build({collisionComponents:[part('wall'),part('door')]},instance);
 i.register({...i.list()[0],placementId:'neighbor',childIndex:2});
 assert.deepEqual(i.forPlacement('base-instance','placement').map(c=>c.componentId).sort(),['door','wall']);
 assert.equal(i.forPlacement('base-instance','neighbor').length,1);
 assert.equal(i.forPlacement('unknown','placement').length,0);
 i.removePlacement('base-instance','placement');
 assert.equal(i.forPlacement('base-instance','placement').length,0);
 assert.equal(i.forPlacement('base-instance','neighbor').length,1);
 assert.throws(()=>i.forPlacement('','neighbor'),/invalid placement query/);
});

test('registered placement replacement rolls back invalid component and commits valid collider update',()=>{
 const instance={...row,masterId:'registered-components-test',x:0,y:0,z:0,rotation:0,scale:1};
 const part={componentId:'wall',materialId:'registered-wall',shape:'registered_box',halfExtentsM:[.5,1,.5],centerHeightM:1};
 const i=build({collisionComponents:[part]},instance);
 const original=i.forPlacement('base-instance','placement')[0];
 const updated={...original,x:8,childIndex:1};
 assert.throws(()=>i.replacePlacement('base-instance','placement',[updated,{...updated,componentId:'bad',radius:-1,shape:'cylinder'}]),/invalid collider dimensions/);
 assert.equal(i.forPlacement('base-instance','placement').length,1);
 assert.equal(i.forPlacement('base-instance','placement')[0].id,original.id);
 const ids=i.replacePlacement('base-instance','placement',[updated]);
 assert.equal(ids.length,1);assert.equal(i.forPlacement('base-instance','placement')[0].x,8);
 assert.equal(i.removeComponent(original.id),false);
 assert.throws(()=>i.replacePlacement('base-instance','placement',[{...updated,baseInstanceId:'other'}]),/replacement owner mismatch/);
});

// Batch hardening: saved-base uniqueness, query bounds and placement rollback.
test('duplicate saved base identities cannot create ambiguous collider ownership',()=>{
 assert.throws(()=>buildRegisteredBaseColliders({plan:{...plan,cells:[...plan.cells,...plan.cells]},detail:{entries:new Map()},rails:new Map(),policy,materialIds:new Set(),railBoundsByPath:new Map()}),/duplicate or invalid base/);
});
test('nearby lookup rejects invalid radii and returns registered collision components',()=>{
 const i=build({collisionComponents:[{componentId:'wall',materialId:'registered-wall',shape:'registered_box',halfExtentsM:[.5,1,.5],centerHeightM:1}]},{...row,masterId:'registered-components-test'});
 assert.throws(()=>i.nearby(0,0,-1),/invalid nearby query/);
 assert.throws(()=>i.nearby(NaN,0,1),/invalid nearby query/);
 assert.ok(Array.isArray(i.nearby(row.x,row.z,1)));
});
test('placement update with invalid ownership leaves original collider untouched',()=>{
 const instance={...row,masterId:'registered-components-test',rotation:0,scale:1};
 const part={componentId:'wall',materialId:'registered-wall',shape:'registered_box',halfExtentsM:[.5,1,.5],centerHeightM:1};
 const i=build({collisionComponents:[part]},instance),original=i.list()[0];
 assert.throws(()=>i.replacePlacement(instance.baseInstanceId,instance.placementId,[{...original,placementId:'wrong'}]),/replacement owner mismatch/);
 assert.equal(i.list().length,1);assert.equal(i.list()[0].id,original.id);
});

test('repeated saved placement edits preserve canonical component identity and reject duplicate rows atomically',()=>{
 const instance={...row,masterId:'registered-components-test',rotation:0,scale:1};
 const part={componentId:'wall',materialId:'registered-wall',shape:'registered_box',halfExtentsM:[.5,1,.5],centerHeightM:1};
 const i=build({collisionComponents:[part]},instance),original=i.list()[0];
 const edit={...original,x:8};
 assert.deepEqual(i.replacePlacement(instance.baseInstanceId,instance.placementId,[edit]),[original.id]);
 assert.deepEqual(i.replacePlacement(instance.baseInstanceId,instance.placementId,[{...edit,x:12}]),[original.id]);
 assert.equal(i.list()[0].x,12);
 assert.throws(()=>i.replacePlacement(instance.baseInstanceId,instance.placementId,[edit,edit]),/duplicate collider/);
 assert.equal(i.list()[0].x,12);assert.equal(i.list()[0].childIndex,original.childIndex);
 assert.equal(i.removeComponent(original.id),true);
});

test('registered rock collider follows saved scale and rotation without rock-specific runtime code',()=>{
 const recipe={dimensions:{height_m:1.1},collisionComponents:[]};
 for(const scale of [.5,1,2.75])for(const rotation of [0,Math.PI/4,Math.PI/2,Math.PI]){
  const instance={...row,scale,rotation};
  const hit=build(recipe,instance).list()[0];
  const reference=build(recipe,{...instance,scale:1,rotation:0}).list()[0];
  near(hit.halfX,reference.halfX*scale);
  near(hit.halfZ,reference.halfZ*scale);
  near(hit.maxY-instance.y,(reference.maxY-instance.y)*scale);
  near(hit.minY-instance.y,(reference.minY-instance.y)*scale);
  near(hit.yaw,rotation);
  assert.equal(hit.baseInstanceId,instance.baseInstanceId);
 }
});
