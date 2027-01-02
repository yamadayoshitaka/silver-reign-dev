// Registered, depth-aware water surface. The caller supplies saved-2D-derived
// bathymetry and a verified water material master; no unregistered fallback.
const finite=(n,min,max,name)=>{if(!Number.isFinite(n)||n<min||n>max)throw Error('Invalid water '+name);return n};
export function createRegisteredWaterMaterial(THREE,master){
 if(!master?.id||master.approval!=='approved'||master.sourceRevision<1)throw Error('Approved saved-revision water master required');
 const p=master.optics;
 if(!p)throw Error('Water optics missing');
 const shallow=finite(p.shallowOpacity,0,1,'shallowOpacity'),deep=finite(p.deepOpacity,0,1,'deepOpacity');
 if(deep<shallow)throw Error('Deep water must not be clearer than shallow water');
 const depth=finite(p.depthMeters,0.01,10000,'depthMeters');
 const fresnel=finite(p.fresnelStrength,0,1,'fresnelStrength');
 const color=new THREE.Color(p.color);
 const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
  uniforms:{uColor:{value:color},uShallow:{value:shallow},uDeep:{value:deep},uDepthMeters:{value:depth},uFresnel:{value:fresnel},uSunDirection:{value:new THREE.Vector3(0,1,0)}},
  vertexShader:`attribute float registeredWaterDepth; varying float vDepth; varying vec3 vNormal; varying vec3 vView; void main(){vec4 world=modelMatrix*vec4(position,1.0);vDepth=max(0.0,registeredWaterDepth);vNormal=normalize(mat3(modelMatrix)*normal);vView=cameraPosition-world.xyz;gl_Position=projectionMatrix*viewMatrix*world;}`,
  fragmentShader:`uniform vec3 uColor;uniform float uShallow,uDeep,uDepthMeters,uFresnel;varying float vDepth;varying vec3 vNormal,vView;void main(){float t=clamp(vDepth/uDepthMeters,0.0,1.0);float facing=clamp(dot(normalize(vNormal),normalize(vView)),0.0,1.0);float reflection=pow(1.0-facing,5.0)*uFresnel;float alpha=clamp(mix(uShallow,uDeep,t)+reflection*(1.0-mix(uShallow,uDeep,t)),0.0,1.0);gl_FragColor=vec4(uColor,alpha);}`});
 material.userData.masterId=master.id;material.userData.sourceRevision=master.sourceRevision;
 return material;
}
export function attachRegisteredWaterDepth(THREE,geometry,depths){
 const count=geometry.getAttribute('position')?.count;
 if(!count||!depths||depths.length!==count||Array.from(depths).some(d=>!Number.isFinite(d)||d<0))throw Error('Water depth must match saved water vertices');
 geometry.setAttribute('registeredWaterDepth',new THREE.Float32BufferAttribute(Array.from(depths),1));
 return geometry;
}
