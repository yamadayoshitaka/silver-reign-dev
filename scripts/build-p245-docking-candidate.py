#!/usr/bin/env python3
"""Build an isolated GLB docking candidate from the exact checked-in sources.

No source files are changed. The old face is removed from the active scene, a neck-only
triangle subset is retained with original skin weights, and P245 is attached to the
body's head joint. This is an inspection candidate, not a mobile/visual acceptance.
"""
import argparse, copy, hashlib, json, math, struct
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
def parse(path,expected):
    b=path.read_bytes()
    assert hashlib.sha1(f'blob {len(b)}\0'.encode()+b).hexdigest()==expected, path
    magic,version,length=struct.unpack_from('<4sII',b)
    assert magic==b'glTF' and version==2 and length==len(b)
    size,typ=struct.unpack_from('<I4s',b,12);assert typ==b'JSON'
    g=json.loads(b[20:20+size]);pos=20+size
    n,typ=struct.unpack_from('<I4s',b,pos);assert typ==b'BIN\0'
    binary=bytearray(b[pos+8:pos+8+n]);assert len(g['buffers'])==1
    assert not any('uri' in x for x in g.get('buffers',[])+g.get('images',[]))
    return g,binary
def mul(a,b):
    return [[sum(a[i][k]*b[k][j] for k in range(4)) for j in range(4)] for i in range(4)]
def eye():
    return [[float(i==j) for j in range(4)] for i in range(4)]
def inverse(a):
    a=[r[:] + eye()[i] for i,r in enumerate(a)]
    for i in range(4):
        k=max(range(i,4),key=lambda k:abs(a[k][i]));assert abs(a[k][i])>1e-10
        a[i],a[k]=a[k],a[i];v=a[i][i];a[i]=[x/v for x in a[i]]
        for j in range(4):
            if j!=i:
                v=a[j][i];a[j]=[x-v*y for x,y in zip(a[j],a[i])]
    return [r[4:] for r in a]
def local(n):
    if 'matrix' in n:return [[n['matrix'][j*4+i] for j in range(4)] for i in range(4)]
    x,y,z,w=n.get('rotation',[0,0,0,1]);s=n.get('scale',[1,1,1]);t=n.get('translation',[0,0,0])
    a=[[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),0],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),0],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y),0],[0,0,0,1]]
    for i in range(3):
        for j in range(3):a[i][j]*=s[j]
        a[i][3]=t[i]
    return a
def point(m,p):return [sum(m[i][j]*p[j] for j in range(3))+m[i][3] for i in range(3)]
def graph(g):
    parents={}
    for i,n in enumerate(g['nodes']):
        for child in n.get('children',[]):
            assert child not in parents,'multiple parent nodes'
            parents[child]=i
    def world(i):
        m=local(g['nodes'][i])
        return mul(world(parents[i]),m) if i in parents else m
    return parents,world
def one(g,name):
    rows=[i for i,n in enumerate(g['nodes']) if n.get('name')==name];assert len(rows)==1,(name,rows)
    return rows[0]
def bounds(g,node,world):
    mesh=g['meshes'][g['nodes'][node]['mesh']]
    pts=[]
    for p in mesh['primitives']:
        a=g['accessors'][p['attributes']['POSITION']]
        for x in (a['min'][0],a['max'][0]):
            for y in (a['min'][1],a['max'][1]):
                for z in (a['min'][2],a['max'][2]):pts.append(point(world(node),[x,y,z]))
    return [[min(p[k] for p in pts) for k in range(3)],[max(p[k] for p in pts) for k in range(3)]]
def center(b):return [(x+y)*.5 for x,y in zip(*b)]
def align4(b):
    while len(b)%4:b.append(0)
def accessor(g,bin,i):
    a=g['accessors'][i];assert 'sparse' not in a
    v=g['bufferViews'][a['bufferView']]
    formats={5121:'B',5123:'H',5125:'I',5126:'f'};f=formats[a['componentType']]
    count={'SCALAR':1,'VEC3':3}[a['type']];size=struct.calcsize('<'+f*count)
    start=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',size)
    return [struct.unpack_from('<'+f*count,bin,start+j*stride) for j in range(a['count'])]
def trim_neck(g,bin,idx,world,cutoff):
    mesh=g['meshes'][g['nodes'][idx]['mesh']]
    for p in mesh['primitives']:
        assert p.get('mode',4)==4 and 'indices' in p
        vertices=accessor(g,bin,p['attributes']['POSITION'])
        indices=[x[0] for x in accessor(g,bin,p['indices'])]
        ys=[point(world(idx),v)[1] for v in vertices];out=[]
        for i in range(0,len(indices),3):
            tri=indices[i:i+3]
            if max(ys[j] for j in tri)<=cutoff:out.extend(tri)
        assert out and len(out)<len(indices),'neck trim must retain a nonempty strict subset'
        align4(bin);off=len(bin);bin.extend(struct.pack('<'+'I'*len(out),*out))
        vi=len(g['bufferViews']);g['bufferViews'].append({'buffer':0,'byteOffset':off,'byteLength':len(out)*4,'target':34963})
        ai=len(g['accessors']);g['accessors'].append({'bufferView':vi,'componentType':5125,'count':len(out),'type':'SCALAR','min':[min(out)],'max':[max(out)]})
        p['indices']=ai
    return len(out)//3
def merge_head(body,bb,head,hb):
    # All extension-dependent index remapping must be explicitly implemented.
    allowed={'KHR_materials_unlit','KHR_materials_specular','KHR_materials_ior','KHR_materials_transmission','KHR_texture_transform','KHR_materials_clearcoat','KHR_materials_emissive_strength'}
    assert set(head.get('extensionsUsed',[]))<=allowed,head.get('extensionsUsed')
    assert not head.get('skins') and not head.get('cameras')
    keys=['bufferViews','accessors','images','samplers','textures','materials','meshes','nodes','animations']
    offsets={k:len(body.setdefault(k,[])) for k in keys}
    align4(bb);start=len(bb);bb.extend(hb)
    def shift(obj,k,category):
        if k in obj:obj[k]+=offsets[category]
    def texinfo(x):
        if isinstance(x,dict):
            for k,v in x.items():
                if k.endswith('Texture') and isinstance(v,dict):shift(v,'index','textures')
                else:texinfo(v)
    for v in head.get('bufferViews',[]):v['byteOffset']=v.get('byteOffset',0)+start
    for a in head.get('accessors',[]):
        shift(a,'bufferView','bufferViews')
        if 'sparse' in a:
            shift(a['sparse']['indices'],'bufferView','bufferViews');shift(a['sparse']['values'],'bufferView','bufferViews')
    for i in head.get('images',[]):shift(i,'bufferView','bufferViews')
    for t in head.get('textures',[]):shift(t,'source','images');shift(t,'sampler','samplers')
    for m in head.get('materials',[]):texinfo(m)
    for m in head.get('meshes',[]):
        for p in m['primitives']:
            shift(p,'indices','accessors');shift(p,'material','materials')
            for a in [p['attributes']]+p.get('targets',[]):
                for k in a:a[k]+=offsets['accessors']
    for n in head.get('nodes',[]):
        shift(n,'mesh','meshes')
        if 'children' in n:n['children']=[i+offsets['nodes'] for i in n['children']]
        n['name']='P245_'+n.get('name','Node')
    bodyNames={a.get('name') for a in body['animations']}
    for a in head.get('animations',[]):
        if a.get('name') in bodyNames:a['name']='P245_'+a['name']
        for s in a['samplers']:shift(s,'input','accessors');shift(s,'output','accessors')
        for c in a['channels']:shift(c['target'],'node','nodes')
    for k in keys:body[k].extend(head.get(k,[]))
    for k in ['extensionsUsed','extensionsRequired']:
        if head.get(k):body[k]=list(dict.fromkeys(body.get(k,[])+head[k]))
    return [i+offsets['nodes'] for i in head['scenes'][head.get('scene',0)]['nodes']]
def serialize(g,bin,path):
    align4(bin);g['buffers'][0]['byteLength']=len(bin)
    j=json.dumps(g,separators=(',',':'),ensure_ascii=False).encode();j+=b' '*((-len(j))%4)
    result=struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(bin))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(bin),b'BIN\0')+bin
    path.write_bytes(result);return hashlib.sha256(result).hexdigest(),len(result)
def build(out):
    manifest=json.loads((ROOT/'data/migration/dev2-character-audio/source-manifest.json').read_text())['characters'][0]
    f=manifest['faceSource'];r=manifest['registeredFallback']
    head,hb=parse(ROOT/f['localPath'],f['gitBlobSha']);body,bb=parse(ROOT/r['localPath'],r['sourceBlobSha'])
    # Profile anchors match measured source structures, not guessed file names.
    profile=json.loads((ROOT/'design/p245-docking-candidate.json').read_text());assert profile['formalPlacementAllowed'] is False
    bp,bw=graph(body);hp,hw=graph(head)
    oldhead=one(body,profile['bodyHeadNode']);skin=body['skins'][body['nodes'][oldhead]['skin']]
    joints=[i for i in skin['joints'] if body['nodes'][i].get('name')==profile['headBoneName']];assert len(joints)==1
    joint=joints[0]
    hcent=[center(bounds(head,one(head,n),hw)) for n in profile['headEyeNodes']]
    bcent=[center(bounds(body,one(body,n),bw)) for n in profile['bodyEyeNodes']]
    # both source assets are +Z forward; keep orientation, use measured eye separation.
    scale=abs(bcent[0][0]-bcent[1][0])/abs(hcent[0][0]-hcent[1][0]);assert .5<scale<1.5
    ha=[sum(v)/2 for v in zip(*hcent)];ba=[sum(v)/2 for v in zip(*bcent)]
    offset=[b-scale*a for a,b in zip(ha,ba)]
    # Test-only fit revision: preserve source eye spacing and orientation while
    # reducing the exposed neck using actual collar/skin vertices in bind world.
    fit=profile['candidateFit'];target=fit['targetNeckGapMeters'];limit=fit['maximumHeadLoweringMeters']
    assert .02 < target < .06 and 0 < limit <= .05
    collars=[i for i,n in enumerate(body['nodes']) if n.get('name')==profile['bodyCollarNode'] and 'mesh' in n]
    assert len(collars)==1,('registered collar mesh',collars)
    collar=collars[0];skin_node=one(head,profile['sourceSkinNode'])
    def measured_y(g,blob,node,world):
        return [point(world(node),v)[1] for p in g['meshes'][g['nodes'][node]['mesh']]['primitives']
                for v in accessor(g,blob,p['attributes']['POSITION'])]
    collar_y=max(measured_y(body,bb,collar,bw));skin_y=min(measured_y(head,hb,skin_node,hw))
    previous_gap=skin_y*scale+offset[1]-collar_y
    lowering=max(0,previous_gap-target)
    assert lowering<=limit,('reviewed head lowering limit',previous_gap,lowering)
    offset[1]-=lowering
    measured_gap=skin_y*scale+offset[1]-collar_y
    assert .02 < measured_gap <= target+.00001
    m=eye()
    for k in range(3):m[k][k]=scale;m[k][3]=offset[k]
    hbound=bounds(head,skin_node,hw)
    # The old implementation kept the R53 neck up to the P245 face's lower bound,
    # leaving two unrelated neck surfaces and a visibly floating P245 bust.
    # Remove the R53 head/neck mesh entirely. The armor collar is independent.
    # A genuinely continuous graft requires a separately validated seam mesh,
    # rather than pretending that rigid parenting welds the vertices.
    body['nodes'][oldhead].pop('mesh',None)
    body['nodes'][oldhead].pop('skin',None)
    body['nodes'][oldhead].pop('weights',None)
    cut=None
    triangles=0
    hidden=[];hidden_indices={oldhead}
    for i,n in enumerate(body['nodes']):
        if n.get('mesh') is not None and n.get('name','').startswith(profile['oldFacePrefix']) and i!=oldhead:
            hidden.append(n.get('name'));hidden_indices.add(i);n.pop('mesh');n.pop('skin',None);n.pop('weights',None)
    assert len(hidden)==15,hidden
    # Existing body animation channels targeting removed face mesh weights would be invalid.
    # Retain the nodes and skeletal tracks; remove only an obsolete face-weight track, if any.
    bodyClips=[a['name'] for a in body['animations']]
    removed_face_tracks=0
    for a in body['animations']:
        channels=a['channels']
        a['channels']=[c for c in channels if not (c['target'].get('path')=='weights' and c['target'].get('node') in hidden_indices)]
        removed_face_tracks+=len(channels)-len(a['channels'])
        assert a['channels'],('body clip would become empty',a.get('name'))
        assert all(c['target'].get('path')!='weights' or body['nodes'][c['target']['node']].get('mesh') is not None for c in a['channels']),'unreviewed non-mesh weight track'

    headClips=len(head.get('animations',[]));roots=merge_head(body,bb,head,hb)
    local_attach=mul(inverse(bw(joint)),m)
    root=len(body['nodes']);body['nodes'].append({'name':'P245_DockingCandidate_HeadAttachment','matrix':[local_attach[i][j] for j in range(4) for i in range(4)],'children':roots})
    body['nodes'][joint].setdefault('children',[]).append(root)
    assert [a['name'] for a in body['animations'][:len(bodyClips)]]==bodyClips
    assert len(body['animations'])==len(bodyClips)+headClips
    out.mkdir(parents=True,exist_ok=True);file=out/'P245_DOCKED_CANDIDATE.glb'
    sha,size=serialize(body,bb,file)
    report={'status':'unapproved-docking-candidate','formalPlacementAllowed':False,'file':file.name,'sha256':sha,'bytes':size,'bodyClips':bodyClips,'faceClips':headClips,'removedObsoleteR53FaceWeightChannels':removed_face_tracks,'retainedNeckTriangles':triangles,'oldBodyNeckRemoved':True,'seamWelded':False,'headJointIndex':joint,'headJointName':body['nodes'][joint]['name'],'scale':scale,'translation':offset,'fitReview':{'oldGapMeters':previous_gap,'newGapMeters':measured_gap,'headLoweringMeters':lowering,'collarWorldY':collar_y,'sourceEyeSeparationPreserved':True,'visualApproved':False},'neckCutoffWorldY':cut,'hiddenOldFaceMeshes':hidden,'headAttachmentMode':'rigid bone parent, original facial morph targets','limitations':['Body neck is removed, but head/body seam is NOT welded; visual inspection and a skinned transition mesh are required before registration as a finished character.','Pixel 8a performance, texture memory and locomotion visual acceptance not performed.','This artifact is not registered as a playable character and not for publication.']}
    (out/'candidate-report.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report))
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--output',type=Path,required=True);build(parser.parse_args().output)
