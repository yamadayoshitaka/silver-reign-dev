# Blender-only low-poly candidate exporter. No formal placement or deployment.
import bpy, math, json, os, struct, hashlib
from pathlib import Path
out=Path("assets/generated/layer3-candidates");out.mkdir(parents=True,exist_ok=True)
def mat(name,rgb):
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get("Principled BSDF");p.inputs["Roughness"].default_value=.88
 # Exportable image texture rather than Blender-only procedural nodes.
 image=bpy.data.images.new(name+"_albedo",width=64,height=64,alpha=True)
 pixels=[]
 for y in range(64):
  for x in range(64):
   grain=.82+.18*(math.sin(x*.53+y*.27)*math.cos(y*.47-x*.13)+1)/2
   pixels.extend((min(1,rgb[0]*grain),min(1,rgb[1]*grain),min(1,rgb[2]*grain),1))
 image.pixels[:]=pixels;image.pack()
 tex=m.node_tree.nodes.new("ShaderNodeTexImage");tex.image=image
 m.node_tree.links.new(tex.outputs["Color"],p.inputs["Base Color"])
 rough=bpy.data.images.new(name+'_roughness',width=64,height=64,alpha=True)
 rough.pixels[:]=[v for y in range(64) for x in range(64) for v in ((.72+.2*abs(math.sin(x*.19+y*.31))),)*3+(1,)]
 rough.pack()
 rough.colorspace_settings.name='Non-Color'
 rough_tex=m.node_tree.nodes.new('ShaderNodeTexImage');rough_tex.image=rough
 m.node_tree.links.new(rough_tex.outputs['Color'],p.inputs['Roughness'])
 return m
def cone(name,r1,r2,h,xyz,segments,m):
 bpy.ops.mesh.primitive_cone_add(vertices=segments,radius1=r1,radius2=r2,depth=h,location=xyz)
 o=bpy.context.object;o.name=name;o.data.materials.append(m)
def blade(name,xyz,scale,angle,m):
 bpy.ops.mesh.primitive_plane_add(size=1,location=xyz)
 o=bpy.context.object;o.name=name;o.scale=scale;o.rotation_euler=(.7,0,angle);o.data.materials.append(m)
def build(kind,lod,variant):
 v=variant/9
 phase=variant*2.3999632297
 shape=0.78+0.045*variant
 spread=0.65+0.07*(variant%5)
 height=0.83+0.06*(variant%6)
 bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
 bark=mat("bark",(.23+.045*v,.14+.03*v,.075+.025*v));leaf=mat("foliage",(.11+.065*v,.29+.055*v,.095+.035*v));rock=mat("rock",(.30+.095*v,.29+.08*v,.28+.07*v))
 n=8 if lod==0 else 5
 if kind in ("BROADLEAF","CONIFER","PALM"):
  cone("trunk",.17+.025*(variant%4),.075+.009*(variant%3),3*height,(0,0,1.5*height),n,bark)
  if kind=="CONIFER":
   for i in range(3 if lod==0 else 2):cone("conifer crown",(1.3-i*.3)*spread,0,2.2*height,(0,0,(2.6+i*.85)*height),n,leaf)
  elif kind=="BROADLEAF":
   for i in range(5 if lod==0 else 2):
    a=i*math.tau/(5 if lod==0 else 2)+phase;cone("broadleaf crown",.8*spread,.1,1.7*height,(math.cos(a)*spread,math.sin(a)*spread,3.5*height),n,leaf)
  else:
   for i in range(8 if lod==0 else 4):
    a=i*math.tau/(8 if lod==0 else 4)+phase;blade("palm frond",(math.cos(a)*.6,math.sin(a)*.6,3.1*height),(1.7+spread,.4+.1*v,1),a,leaf)
 elif kind=="CACTUS":
  cactus=mat("cactus",(.18,.35,.15));cone("stem",.25+.03*(variant%4),.18+.02*(variant%3),2.7*height,(0,0,1.35*height),n,cactus)
  for i in range((variant%3+1) if lod==0 else 1):cone("arm",.12+.02*v,.1,(.7+.1*(variant%4)),((.45 if i%2==0 else -.45),.13*(variant%3),1.0+i*.37),n,cactus)
 elif kind=="ROCK":
  bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(0,0,.7))
  o=bpy.context.object;o.scale=(.8+.13*(variant%5),.65+.09*(variant%4),.5+.07*(variant%6));o.data.materials.append(rock)
  for vertex in o.data.vertices:
   x,y,z=vertex.co
   wobble=1+.14*math.sin(x*7+y*4+z*3+phase)+.08*math.cos(y*9-z*2+phase)
   vertex.co=(x*wobble,y*wobble,z*wobble)
  o.data.update()
 elif kind=="SHRUB":
  for i in range(5 if lod==0 else 2):
   a=i*math.tau/(5 if lod==0 else 2)+phase;cone("shrub",.3+.09*v,.05,.55+.06*(variant%4),(math.cos(a)*spread*.4,math.sin(a)*spread*.4,.4),n,leaf)
 elif kind=="GRASS":
  for i in range(6 if lod==0 else 3):
   a=i*math.tau/(6 if lod==0 else 3)+phase;blade("grass",(math.cos(a)*.12,math.sin(a)*.12,.3),(.09+.01*(variant%4),.4+.06*(variant%6),1),a,leaf)
 elif kind=="FLOWER":
  cone("stem",.035,.025,.7,(0,0,.35),5,leaf)
  petal=mat("petal",(.78,.48,.2))
  for i in range(5 if lod==0 else 3):
   a=i*math.tau/(5 if lod==0 else 3)+phase;blade("petal",(math.cos(a)*.15,math.sin(a)*.15,.72),(.2+.025*(variant%5),.15+.01*(variant%4),1),a,petal)
 path=out/("ERD_"+kind+"_V"+str(variant+1).zfill(2)+"_LOD"+str(lod)+"_CANDIDATE.glb")
 bpy.ops.export_scene.gltf(filepath=str(path),export_format="GLB",export_apply=True)
 data=path.read_bytes()
 assert data[:4]==b'glTF' and len(data)>100
 json_length=struct.unpack_from('<I',data,12)[0]
 doc=json.loads(data[20:20+json_length].decode('utf-8'))
 triangles=0
 for mesh in doc.get('meshes',[]):
  for primitive in mesh['primitives']:
   accessor=doc['accessors'][primitive.get('indices',primitive['attributes']['POSITION'])]
   triangles+=accessor['count']//3
 assert triangles <= (400 if lod==0 else 200), (kind,lod,triangles)
 assert len(data)<=262144, (kind,lod,len(data))
 assert doc.get('images'), (kind,lod,'missing packed image')
 assert all('uri' not in image for image in doc['images']), (kind,lod,'external image reference')
 assert all('bufferView' in image for image in doc['images']), (kind,lod,'unpacked image')
 assert all(mat.get('pbrMetallicRoughness',{}).get('baseColorTexture') is not None for mat in doc.get('materials',[])), (kind,lod,'untextured material')
 assert all(mat.get('pbrMetallicRoughness',{}).get('metallicRoughnessTexture') is not None for mat in doc.get('materials',[])), (kind,lod,'missing embedded roughness texture')
 return dict(masterId=path.stem,kind=kind,variant=variant+1,lod=lod,path=str(path),bytes=len(data),triangleCount=triangles,imageCount=len(doc['images']),sha256=hashlib.sha256(data).hexdigest(),gitBlobSha=hashlib.sha1(b'blob '+str(len(data)).encode()+bytes([0])+data).hexdigest(),formalPlacementAllowed=False,qualityStatus='test-only',texturePolicy='embedded-albedo-and-roughness',roughnessSourceStatus='GLB metallicRoughnessTexture required and verified')
assets=[build(k,l,v) for k in ("BROADLEAF","CONIFER","PALM","CACTUS","ROCK","SHRUB","GRASS","FLOWER") for v in range(10) for l in (0,1)]
(out/"candidate-manifest.json").write_text(json.dumps(dict(assets=assets,textureStatus="packed 64x64 albedo and metallicRoughness texture; normal and AO pending",formalPlacementAllowed=False),indent=2))
# The generated registry is test-only and can be imported only after its GLBs are installed.
masters=[]
for row in assets:
 masters.append(dict(id=row['masterId'],variantOf='ERD_'+row['kind']+'_CANDIDATE_BASE',variant=row['variant'],lod=row['lod'],path=row['path'],gitBlobSha=row['gitBlobSha'],bytes=row['bytes'],triangleCount=row['triangleCount'],qualityStatus='test-only',formalPlacementAllowed=False,materialStrategy='embedded albedo and metallicRoughness textures',pbrPreview=dict(roughness=.88,metalness=0)))
(out/'registered-model-candidates.json').write_text(json.dumps(dict(status='test-only',formalPlacementAllowed=False,sourceOfTruth='persisted-2d-stage-map',modelAssets=masters),indent=2))
print("GLB candidates generated:",len(assets))
