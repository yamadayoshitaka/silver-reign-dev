import {buildRegisteredBaseColliders} from './registered-base-colliders.mjs';
export function createRegisteredBuildingReview({master,policy,placement=master.reviewPlacement}){
 if(master.status!=='test-only-isolated'||master.formalPlacementAllowed!==false||master.scope!=='isolated-building-review')throw Error('Building review scope required');
 const {baseId,baseInstanceId,placementId,position,yaw,scale}=placement;
 const recipe={collisionComponents:master.components.map(c=>({componentId:c.id,materialId:master.materialId,shape:'registered_box',halfExtentsM:c.halfExtents,centerHeightM:c.center[1],centerOffsetXZ:[c.center[0],c.center[2]],localYawRad:0}))};
 const row={baseId,baseInstanceId,placementId,masterId:master.objectId,childIndex:0,x:position[0],y:position[1],z:position[2],rotation:yaw,scale};
 return buildRegisteredBaseColliders({plan:{revisionId:'NEWDEV-BUILDING-REVIEW',cells:[{baseId,instanceId:baseInstanceId}]},detail:{entries:new Map([[master.objectId,{recipe,instances:[row]}]])},rails:new Map(),policy,materialIds:new Set([master.materialId]),railBoundsByPath:new Map()});
}
