#!/usr/bin/env python3
"""Blender headless P245/R53 seam fitting. Fails closed if a real seam cannot be established."""
import bpy, json, math, sys
from pathlib import Path
from mathutils import Vector

args=sys.argv[sys.argv.index("--")+1:]
source, destination, report_path=map(Path,args)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(source))
objects=list(bpy.data.objects)
head=[o for o in objects if o.type=="MESH" and o.name.startswith("P245_Head_skin")]
assert len(head)==1, f"Expected one P245 head skin, got {len(head)}"
head=head[0]
armatures=[o for o in objects if o.type=="ARMATURE" and "head" in o.data.bones]
assert len(armatures)==1, f"Expected unique body head rig, got {len(armatures)}"
rig=armatures[0]
bpy.context.view_layer.update()
# The imported P245 mesh is rigidly parented to the head bone by the original
# candidate. Build an actual transition surface, rather than only moving the head.
world=[head.matrix_world @ v.co for v in head.data.vertices]
assert len(world)>100, "Head mesh is unexpectedly empty"
min_y=min(p.y for p in world)
max_y=max(p.y for p in world)
height=max_y-min_y
assert 0.1<height<1.0, f"Unexpected P245 head dimensions: {height}"
# Ring samples around the bottom of the imported head; keep the ring just above
# the cut boundary, so it follows the real head outline rather than a guessed radius.
band=[p for p in world if min_y+height*0.045<=p.y<=min_y+height*0.13]
assert len(band)>=12, "Insufficient geometry to fit the P245 neck rim"
cx=sum(p.x for p in band)/len(band)
cz=sum(p.z for p in band)/len(band)
top_y=sum(p.y for p in band)/len(band)
rad=[math.hypot(p.x-cx,p.z-cz) for p in band]
radius=sorted(rad)[len(rad)//2]
assert 0.015<radius<0.13, f"Invalid neck radius: {radius}"
# The collar is the lower connection: it must be under the head and within a
# bounded distance; otherwise refuse to publish an apparently welded model.
collars=[o for o in objects if o.type=="MESH" and not o.name.startswith("P245_") and ("chest" in o.name.lower() or "torso" in o.name.lower() or "armor" in o.name.lower())]
assert collars, "No verified armor/torso mesh found; cannot place neck seam"
collar_vertices=[o.matrix_world@v.co for o in collars for v in o.data.vertices]
below=[p.y for p in collar_vertices if math.hypot(p.x-cx,p.z-cz)<radius*2.0 and p.y<top_y]
assert below, "No collar geometry under head"
bottom_y=max(below)
assert 0.015<top_y-bottom_y<0.22, f"Head/collar gap invalid: {top_y-bottom_y}"
N=24
verts=[]
for y,r in ((top_y,radius),(bottom_y-0.008,radius*1.13)):
    for i in range(N):
        a=2*math.pi*i/N
        verts.append((cx+r*math.cos(a),y,cz+r*math.sin(a)))
faces=[(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)]
mesh=bpy.data.meshes.new("P245_NeckTransitionMesh")
mesh.from_pydata(verts,[],faces);mesh.update()
obj=bpy.data.objects.new("P245_NeckTransition_Skinned",mesh)
bpy.context.collection.objects.link(obj)
# Neck transition is skinned to the existing body rig; the bottom is weighted
# to upper spine/chest, the top to head. No independent rig is created.
bone_names=set(rig.data.bones.keys())
head_bone="head"
chest_bone=next((x for x in ("neck","spine_03","spine_02","chest","spine") if x in bone_names),None)
assert chest_bone, "Missing neck/chest bone for seam skinning"
head_group=obj.vertex_groups.new(name=head_bone)
chest_group=obj.vertex_groups.new(name=chest_bone)
for i in range(N):
    head_group.add([i],1.0,"REPLACE")
    chest_group.add([i+N],1.0,"REPLACE")
mod=obj.modifiers.new("BodyRigSkin","ARMATURE")
mod.object=rig
obj.parent=rig
# Object is defined in world coordinates; preserve its position when parented.
obj.matrix_world.identity()
bpy.ops.object.select_all(action="DESELECT")
obj.select_set(True);bpy.context.view_layer.objects.active=obj
bpy.ops.export_scene.gltf(filepath=str(destination),export_format="GLB",export_animations=True,export_skins=True,export_morph=True)
report={"status":"blender-seam-candidate","formalPlacementAllowed":False,"seamWelded":False,"seamTransitionCreated":True,"headVertices":len(world),"seamVertices":len(verts),"seamFaces":len(faces),"neckGapMeters":top_y-bottom_y,"headBone":head_bone,"chestBone":chest_bone,"requires":["visual inspection of neck seam","animation deformation review","mobile performance validation"]}
report_path.write_text(json.dumps(report,indent=2)+"\n")
print(json.dumps(report))
