# Blender-only low-poly candidate exporter. No formal placement or deployment.
import bpy, math, json, os
from pathlib import Path
out=Path("assets/generated/layer3-candidates");out.mkdir(parents=True,exist_ok=True)
def mat(name,rgb):
 m=bpy.data.materials.new(name);m.use_nodes=True
 p=m.node_tree.nodes.get("Principled BSDF");p.inputs["Base Color"].default_value=(*rgb,1);p.inputs["Roughness"].default_value=.88
 noise=m.node_tree.nodes.new("ShaderNodeTexNoise");noise.inputs["Scale"].default_value=14
 bump=m.node_tree.nodes.new("ShaderNodeBump");bump.inputs["Strength"].default_value=.12;bump.inputs["Distance"].default_value=.025
 m.node_tree.links.new(noise.outputs["Fac"],bump.inputs["Height"]);m.node_tree.links.new(bump.outputs["Normal"],p.inputs["Normal"])
 return m
def cone(name,r1,r2,h,xyz,segments,m):
 bpy.ops.mesh.primitive_cone_add(vertices=segments,radius1=r1,radius2=r2,depth=h,location=xyz)
 o=bpy.context.object;o.name=name;o.data.materials.append(m)
def blade(name,xyz,scale,angle,m):
 bpy.ops.mesh.primitive_plane_add(size=1,location=xyz)
 o=bpy.context.object;o.name=name;o.scale=scale;o.rotation_euler=(.7,0,angle);o.data.materials.append(m)
def build(kind,lod):
 bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
 bark=mat("bark",(.27,.16,.09));leaf=mat("foliage",(.15,.34,.12));rock=mat("rock",(.36,.35,.32))
 n=8 if lod==0 else 5
 if kind in ("BROADLEAF","CONIFER","PALM"):
  cone("trunk",.22,.1,3,(0,0,1.5),n,bark)
  if kind=="CONIFER":
   for i in range(3 if lod==0 else 2):cone("conifer crown",1.3-i*.3,0,2.2,(0,0,2.6+i*.85),n,leaf)
  elif kind=="BROADLEAF":
   for i in range(5 if lod==0 else 2):
    a=i*math.tau/(5 if lod==0 else 2);cone("broadleaf crown",.8,.1,1.7,(math.cos(a)*.55,math.sin(a)*.55,3.5),n,leaf)
  else:
   for i in range(8 if lod==0 else 4):
    a=i*math.tau/(8 if lod==0 else 4);blade("palm frond",(math.cos(a)*.6,math.sin(a)*.6,3.1),(2.2,.5,1),a,leaf)
 elif kind=="CACTUS":
  cactus=mat("cactus",(.18,.35,.15));cone("stem",.34,.24,2.7,(0,0,1.35),n,cactus)
  for i in range(2 if lod==0 else 1):cone("arm",.16,.12,1,(.5 if i==0 else -.5,0,1.3+i*.4),n,cactus)
 elif kind=="ROCK":
  bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=1,location=(0,0,.7))
  o=bpy.context.object;o.scale=(1.2,.85,.7);o.data.materials.append(rock)
 elif kind=="SHRUB":
  for i in range(5 if lod==0 else 2):
   a=i*math.tau/(5 if lod==0 else 2);cone("shrub",.42,.05,.7,(math.cos(a)*.3,math.sin(a)*.3,.4),n,leaf)
 elif kind=="GRASS":
  for i in range(6 if lod==0 else 3):
   a=i*math.tau/(6 if lod==0 else 3);blade("grass",(math.cos(a)*.12,math.sin(a)*.12,.3),(.12,.65,1),a,leaf)
 elif kind=="FLOWER":
  cone("stem",.035,.025,.7,(0,0,.35),5,leaf)
  petal=mat("petal",(.78,.48,.2))
  for i in range(5 if lod==0 else 3):
   a=i*math.tau/(5 if lod==0 else 3);blade("petal",(math.cos(a)*.15,math.sin(a)*.15,.72),(.3,.2,1),a,petal)
 path=out/("ERD_"+kind+"_LOD"+str(lod)+"_CANDIDATE.glb")
 bpy.ops.export_scene.gltf(filepath=str(path),export_format="GLB",export_apply=True)
 return dict(masterId=path.stem,path=str(path),bytes=path.stat().st_size,formalPlacementAllowed=False,qualityStatus="test-only")
assets=[build(k,l) for k in ("BROADLEAF","CONIFER","PALM","CACTUS","ROCK","SHRUB","GRASS","FLOWER") for l in (0,1)]
(out/"candidate-manifest.json").write_text(json.dumps(dict(assets=assets,textureStatus="procedural Blender material; baked PBR maps pending",formalPlacementAllowed=False),indent=2))
print("GLB candidates generated:",len(assets))
