"""Check the real merged development GLB, before hair optimization.

Usage: python3 tests/p245-merged-structure.test.py source.glb merged.glb report.json
"""
import sys, json, hashlib, math, struct
from pathlib import Path

def parse(path):
    b=path.read_bytes()
    assert struct.unpack_from("<4sII",b)==(b"glTF",2,len(b))
    n,typ=struct.unpack_from("<I4s",b,12);assert typ==b"JSON"
    g=json.loads(b[20:20+n])
    size,typ=struct.unpack_from("<I4s",b,20+n);assert typ==b"BIN\0"
    data=b[28+n:28+n+size]
    assert len(data)==size
    assert not any("uri" in x for x in g.get("buffers",[])+g.get("images",[]))
    return b,g,data
def accessor(g,b,i):
    a=g["accessors"][i];v=g["bufferViews"][a["bufferView"]]
    n={"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4,"MAT4":16}[a["type"]]
    fmt="<"+{5121:"B",5123:"H",5125:"I",5126:"f"}[a["componentType"]]*n
    offset=v.get("byteOffset",0)+a.get("byteOffset",0);stride=v.get("byteStride",struct.calcsize(fmt))
    return [struct.unpack_from(fmt,b,offset+j*stride) for j in range(a["count"])]
def node_by_name(g,name):
    found=[i for i,n in enumerate(g["nodes"]) if n.get("name")==name]
    assert len(found)==1,(name,found)
    return found[0],g["nodes"][found[0]]
s, m, r = map(Path,sys.argv[1:])
src, sg, sb = parse(s)
merged, mg, mb = parse(m)
report=json.loads(r.read_text())
assert report["sourceSha256"]==hashlib.sha256(src).hexdigest()
assert report["sha256"]==hashlib.sha256(merged).hexdigest()
assert report["formalPlacementAllowed"] is False and report["headExactRimContact"]
assert mb[:len(sb)]==sb,"Original model BIN modified"
for field in ["animations","materials","images","textures"]:
    assert sg[field]==mg[field],f"Source {field} changed"
assert len(sg["animations"])==71
assert len(mg["skins"])==len(sg["skins"])+1
assert mg["skins"][:-1]==sg["skins"],"Existing body skins changed"
_,head0=node_by_name(sg,"P245_Head_skin")
_,head1=node_by_name(mg,"P245_Head_skin")
p0=sg["meshes"][head0["mesh"]]["primitives"][0];p1=mg["meshes"][head1["mesh"]]["primitives"][0]
assert {k:v for k,v in p0["attributes"].items() if k!="NORMAL"}=={k:v for k,v in p1["attributes"].items() if k!="NORMAL"}
assert p0.get("targets")==p1.get("targets")
before_norm=accessor(sg,sb,p0["attributes"]["NORMAL"]);after_norm=accessor(mg,mb,p1["attributes"]["NORMAL"])
assert sum(x!=y for x,y in zip(before_norm,after_norm))==192==report["matchedRimNormals"]
assert len(accessor(sg,sb,p0["indices"]))-len(accessor(mg,mb,p1["indices"]))==192*3
n,node=node_by_name(mg,"P245_NeckTransition_Skinned")
assert n in mg["scenes"][mg.get("scene",0)]["nodes"]
skin=mg["skins"][node["skin"]]
assert [mg["nodes"][i]["name"] for i in skin["joints"]]==["head","neck01"]
assert skin["joints"]==[report["headBoneNode"],report["neckBoneNode"]]
assert len(accessor(mg,mb,skin["inverseBindMatrices"]))==2
p=mg["meshes"][node["mesh"]]["primitives"][0]
a=p["attributes"]
assert p["material"]==p0["material"]
v=accessor(mg,mb,a["POSITION"]);w=accessor(mg,mb,a["WEIGHTS_0"]);j=accessor(mg,mb,a["JOINTS_0"]);norm=accessor(mg,mb,a["NORMAL"])
assert len(v)==len(w)==len(j)==len(norm)==960
assert len(accessor(mg,mb,p["indices"]))==1536*3
assert all(all(math.isfinite(k) for k in vrow+nrow) and
           abs(sum(k*k for k in nrow)-1)<.002 for vrow,nrow in zip(v,norm))
assert all(abs(sum(row)-1)<1e-5 and all(0<=x<=1 for x in row) for row in w)
assert all(row[0]==1 and row[1]==0 for row in w[:192])
assert all(row[0]==0 and row[1]==1 for row in w[-192:])
assert all(row[:2]==(0,1) for row in j)
assert report["rimMaxFitErrorMeters"]<1e-5 and report["collarOverlapMeters"]>=.01
print("P245_MERGED_STRUCTURE_PASS",json.dumps({"sourceClipCount":len(sg["animations"]),"seamVertices":len(v),"triangles":len(accessor(mg,mb,p["indices"]))//3,"sourceSha256":report["sourceSha256"],"mergedSha256":report["sha256"],"headExactRimContact":True}))
