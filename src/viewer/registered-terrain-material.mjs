// Blend registered PBR textures in one opaque pass, sharing the existing texture
// objects. Standard lighting, fog, weather tint and normal-map tangent basis stay intact.
export function createRegisteredTerrainBlendMaterial(THREE,materials,definitions){
 if(materials.length<2||materials.length>4||definitions.length!==materials.length)throw Error('Invalid terrain blend material count');
 const material=materials[0].clone(),count=materials.length;
 const channels=[['Map','map','map_fragment','vMapUv'],['Normal','normalMap','normal_fragment_maps','vNormalMapUv'],['Rough','roughnessMap','roughnessmap_fragment','vRoughnessMapUv']];
 material.customProgramCacheKey=()=> 'registered-terrain-seam-v1-'+count;
 material.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec4 registeredSeamWeights; varying vec4 vRegisteredSeamWeights; varying vec2 vRegisteredSeamXZ;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRegisteredSeamWeights = registeredSeamWeights; vRegisteredSeamXZ = position.xz;');
  let prefix='varying vec4 vRegisteredSeamWeights; varying vec2 vRegisteredSeamXZ;\n';
  for(let i=0;i<count;i++){
   const repeat=definitions[i].profile?.repeatMeters??16;
   if(!Number.isFinite(repeat)||repeat<=0)throw Error('Invalid terrain blend repeat');
   shader.uniforms['registeredSeamRepeat'+i]={value:repeat};prefix+='uniform float registeredSeamRepeat'+i+';\n';
   for(const [label,key] of channels){
    const id='registeredSeam'+label+i;shader.uniforms[id]={value:materials[i][key]};
    prefix+='uniform sampler2D '+id+';\n';
   }
  }
  for(const [label,key,chunk,uv] of channels){
   const terms=Array.from({length:count},(_,i)=>'texture2D(registeredSeam'+label+i+',vRegisteredSeamXZ/registeredSeamRepeat'+i+') * vRegisteredSeamWeights.'+'xyzw'[i]);
   const fn='registeredSeamSample'+label;prefix+='vec4 '+fn+'(){return '+terms.join(' + ')+';}\n';
   const source=THREE.ShaderChunk[chunk],pattern=new RegExp('texture2D\\(\\s*'+key+'\\s*,\\s*'+uv+'\\s*\\)','g');
   if(!source||!pattern.test(source)||!shader.fragmentShader.includes('#include <'+chunk+'>'))throw Error('Unsupported Three PBR shader chunk '+chunk);
   pattern.lastIndex=0;
   shader.fragmentShader=shader.fragmentShader.replace('#include <'+chunk+'>',source.replace(pattern,fn+'()'));
  }
  shader.fragmentShader=prefix+shader.fragmentShader;
 };
 return material;
}
