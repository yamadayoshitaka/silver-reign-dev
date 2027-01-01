#!/usr/bin/env python3
"""Fit a Blender neck bridge to the exact source glTF geometry and existing skeleton.

The new Blender mesh and a P245 bottom-cap index subset are appended to the validated candidate GLB. This avoids
round-tripping the source facial morph and 51 body clips through Blender's action
exporter, which may rename/drop tracks. Original animations, joints, materials, morph accessors and BIN bytes remain unchanged. No unverified substitute body or head.
"""
import bpy, json, math, struct, sys, hashlib
from pathlib import Path
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from importlib import util
spec = util.spec_from_file_location("docking", Path(__file__).with_name("build-p245-docking-candidate.py"))
docking = util.module_from_spec(spec)
spec.loader.exec_module(docking)

source, destination, report_path = map(Path, sys.argv[sys.argv.index("--") + 1:])
raw = source.read_bytes()
magic, version, length = struct.unpack_from("<4sII", raw)
assert magic == b"glTF" and version == 2 and length == len(raw)
g, binary = docking.parse(source, hashlib.sha1(f"blob {len(raw)}\0".encode() + raw).hexdigest())
parents, world = docking.graph(g)
head = docking.one(g, "P245_Head_skin")
attach = docking.one(g, "P245_DockingCandidate_HeadAttachment")
head_joint = parents[attach]
assert g["nodes"][head_joint]["name"] == "head"
assert parents[head] == attach
body = [i for i, n in enumerate(g["nodes"]) if n.get("name") == "gorget" and "mesh" in n]
assert len(body) == 1
collar = body[0]
lower_joint = parents[parents[collar]]
assert g["nodes"][lower_joint]["name"] == "neck01", "Unexpected collar attachment"
assert all("mesh" not in n for n in g["nodes"] if n.get("name", "").startswith("R53_Master")), "Old head mesh is still active"
def read_rows(i):
    a = g["accessors"][i]
    assert "sparse" not in a
    v = g["bufferViews"][a["bufferView"]]
    size = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    fmt = "<" + {5121: "B", 5123: "H", 5125: "I", 5126: "f"}[a["componentType"]] * size
    stride = v.get("byteStride", struct.calcsize(fmt))
    start = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    return [struct.unpack_from(fmt, binary, start + j * stride) for j in range(a["count"])]

# glTF is Y-up; Blender models in Z-up. Work in actual source world coordinates.
to_blender = lambda p: Vector((p[0], -p[2], p[1]))
to_gltf = lambda p: (p.x, p.z, -p.y)
p = g["meshes"][g["nodes"][head]["mesh"]]["primitives"]
assert len(p) == 1 and "COLOR_0" in p[0]["attributes"]
primitive = p[0]
head_world = world(head)
pos = [to_blender(docking.point(head_world, r)) for r in read_rows(primitive["attributes"]["POSITION"])]
colors = read_rows(primitive["attributes"]["COLOR_0"])
assert len(pos) == len(colors) and len(colors[0]) == 4
min_z, max_z = min(v.z for v in pos), max(v.z for v in pos)
assert .10 < max_z - min_z < .3
# The P245 head has a reviewed flat neck cap (192 radial triangles).
# Remove that cap only, keeping every vertex/morph target and every side triangle.
# Use the exact cap boundary vertices as the neck bridge's top ring.
head_indices = [r[0] for r in read_rows(primitive["indices"])]
cap_faces = []
kept = []
for k in range(0,len(head_indices),3):
    tri = head_indices[k:k+3]
    if all(abs(pos[i].z-min_z)<.00001 for i in tri):
        cap_faces.append(tri)
    else:
        kept.extend(tri)
assert len(cap_faces)==192 and kept and len(kept)<len(head_indices), "Unexpected P245 cap topology"
from collections import Counter
edges = Counter(tuple(sorted((tri[i],tri[(i+1)%3]))) for tri in cap_faces for i in range(3))
rim_indices = sorted({i for e, count in edges.items() if count==1 for i in e})
assert len(rim_indices)==192
center = sum((pos[i] for i in rim_indices),Vector((0,0,0)))/len(rim_indices)
rim_indices.sort(key=lambda i: math.atan2(pos[i].y-center.y,pos[i].x-center.x))
rim = [pos[i] for i in rim_indices]
rgba = [colors[i] for i in rim_indices]
N = len(rim)
rad = [(v-center).xy.length for v in rim]
assert .015 < min(rad) <= max(rad) < .08
body_points = []
collar_world = world(collar)
for p in g["meshes"][g["nodes"][collar]["mesh"]]["primitives"]:
    body_points.extend(to_blender(docking.point(collar_world, r)) for r in read_rows(p["attributes"]["POSITION"]))
collar_z = max(v.z for v in body_points)
gap = min_z - collar_z
assert .02 < gap < .12, f"Head/collar gap outside reviewed range: {gap}"
# Exact contact at head rim; intermediate rings taper softly into the lower collar
# and use existing skeleton weights. No guessed head geometry.
z_levels = [min_z, min_z - gap*.15, min_z - gap*.42,
            min_z - gap*.72, collar_z - .015]
scale = [1.,1.035,1.055,1.13,1.23]
weights_head = [1., .93, .62, .25, 0.]
vertices = []
for z,s in zip(z_levels,scale):
    for v in rim:
        vertices.append((center.x+(v.x-center.x)*s, center.y+(v.y-center.y)*s, z))
# Winding: Blender Z increases upward, source rows run top-to-bottom.
faces = [(j*N+i, (j+1)*N+i, (j+1)*N+(i+1)%N, j*N+(i+1)%N)
         for j in range(len(z_levels)-1) for i in range(N)]
mesh = bpy.data.meshes.new("P245_NeckTransitionMesh")
mesh.from_pydata(vertices, [], faces)
mesh.validate(verbose=True)
for polygon in mesh.polygons:
    polygon.use_smooth = True
mesh.update()
mesh.calc_loop_triangles()
assert len(mesh.loop_triangles) == 2*N*(len(z_levels)-1)
assert all(v.normal.length > .9 for v in mesh.vertices)
# Export the mesh from Blender's validated geometry, not synthetic GLTF normals.
positions = [to_gltf(v.co) for v in mesh.vertices]
normals = [to_gltf(v.normal.normalized()) for v in mesh.vertices]
# Sample real adjacent side normals, never downward cap normals. This makes the
# matching ring's shading continuous instead of showing a hard cap edge.
head_normals=read_rows(primitive["attributes"]["NORMAL"])
original_normals=list(head_normals)
normal_matrix = [[head_world[r][c] for c in range(3)] for r in range(3)]
side = [i for i,v in enumerate(pos) if min_z+.0003 < v.z < min_z+.004]
assert side
for i in range(N):
    nearest=min(side,key=lambda j:(pos[j]-rim[i]).length_squared)
    n=head_normals[nearest]
    side_normal=Vector(tuple(sum(normal_matrix[r][c]*n[c] for c in range(3)) for r in range(3))).normalized()
    # The original cap rim vertex normals point down. Correct just those normals
    # and give both surfaces the same averaged world normal to hide the join.
    transformed=(side_normal+Vector(normals[i])).normalized()
    normals[i]=tuple(transformed)
    inverse_normal = docking.inverse(head_world)
    local=Vector(tuple(sum(inverse_normal[r][c]*transformed[c] for c in range(3)) for r in range(3))).normalized()
    head_normals[rim_indices[i]]=tuple(local)


indices = [i for t in mesh.loop_triangles for i in t.vertices]
joints = [(0, 1, 0, 0)] * len(positions)
weights = [(w, 1-w, 0., 0.) for w in weights_head for _ in range(N)]
assert len(positions) == len(weights)
assert all(abs(sum(w)-1)<1e-6 for w in weights)
color_rows = [rgba[i % N] for i in range(len(positions))]
def add_accessor(rows, component, typ, fmt, target=None, normalized=False, bounds=False):
    docking.align4(binary)
    off = len(binary)
    binary.extend(b"".join(struct.pack("<" + fmt, *x) for x in rows))
    view = {"buffer": 0, "byteOffset": off, "byteLength": len(binary)-off}
    if target: view["target"] = target
    vi = len(g["bufferViews"])
    g["bufferViews"].append(view)
    a = {"bufferView": vi, "componentType": component, "type": typ, "count": len(rows)}
    if normalized: a["normalized"] = True
    if bounds:
        a["min"] = [min(x[i] for x in rows) for i in range(len(rows[0]))]
        a["max"] = [max(x[i] for x in rows) for i in range(len(rows[0]))]
    ai = len(g["accessors"]); g["accessors"].append(a)
    return ai
# Remove only old P245 underside cap triangles. Existing head vertices, skin
# colors, face region indices and every morph/animation accessor remain intact.
primitive["indices"]=add_accessor([(i,) for i in kept],5125,"SCALAR","I",34963,bounds=True)
primitive["attributes"]["NORMAL"]=add_accessor(head_normals,5126,"VEC3","fff",34962,bounds=True)
assert sum(a!=b for a,b in zip(head_normals,original_normals))==N
attrs = {
    "POSITION": add_accessor(positions, 5126, "VEC3", "fff",34962,bounds=True),
    "NORMAL": add_accessor(normals,5126,"VEC3","fff",34962),
    "COLOR_0": add_accessor(color_rows,5121,"VEC4","BBBB",34962,normalized=True),
    "JOINTS_0": add_accessor(joints,5123,"VEC4","HHHH",34962),
    "WEIGHTS_0": add_accessor(weights,5126,"VEC4","ffff",34962),
}
ix = add_accessor([(i,) for i in indices],5123,"SCALAR","H",34963,bounds=True)
# Mesh node lives at scene root in bind world coordinates; inverse bind matrices
# are derived from source joint world transforms, not borrowed from a different mesh.
matrices = []
for joint in (head_joint,lower_joint):
    inverse = docking.inverse(world(joint))
    matrices.append(tuple(inverse[r][c] for c in range(4) for r in range(4)))
ibm = add_accessor(matrices,5126,"MAT4","f"*16)
g["skins"].append({"name":"P245_NeckTransitionSkin","joints":[head_joint,lower_joint],"inverseBindMatrices":ibm})
g["meshes"].append({"name":"P245_NeckTransitionMesh","primitives":[{"attributes":attrs,"indices":ix,"material":primitive["material"]}]})
g["nodes"].append({"name":"P245_NeckTransition_Skinned","mesh":len(g["meshes"])-1,"skin":len(g["skins"])-1})
g["scenes"][g.get("scene",0)]["nodes"].append(len(g["nodes"])-1)
# Numerical fit checks: matching head ring, overlap distances, outward normals.
fit_error = max((Vector(vertices[i])-rim[i]).length for i in range(N))
assert fit_error < .00001, f"Head rim fit error too large: {fit_error}"
radial_dots = [Vector((v.co.x-center.x,v.co.y-center.y,0)).normalized().dot(v.normal) for v in mesh.vertices]
print("NECK NORMALS", min(radial_dots), sum(v < 0 for v in radial_dots), len(radial_dots)); assert min(radial_dots) > 0.0, "Neck bridge normals face inward"
destination.parent.mkdir(parents=True,exist_ok=True)
sha, size = docking.serialize(g,binary,destination)
report = {"status":"blender-skinned-transition-created","formalPlacementAllowed":False,
          "seamWelded":False,"seamTransitionCreated":True,"sourceSha256":hashlib.sha256(raw).hexdigest(),
          "sha256":sha,"bytes":size,"headVertices":len(pos),"seamVertices":len(positions),
          "seamFaces":len(mesh.polygons),"seamTriangles":len(indices)//3,
          "neckGapMeters":gap,"rimMaxFitErrorMeters":fit_error,
          "headExactRimContact":True,"removedFlatCapTriangles":len(cap_faces),"matchedRimNormals":N,"collarOverlapMeters":collar_z-z_levels[-1],
          "headBoneNode":head_joint,"neckBoneNode":lower_joint,"bodyClipsPreserved":len(g["animations"]),
          "requires":["visual neck seam approval","animation deformation visual review","Pixel 8a device validation"]}
report_path.write_text(json.dumps(report,indent=2)+"\n")
print("P245_BLENDER_NECK",json.dumps(report))
