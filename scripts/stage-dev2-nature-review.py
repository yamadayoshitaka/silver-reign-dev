"""Stage exact DEV2 CC0-declared assets for isolated review; never register or deploy them."""
import argparse, concurrent.futures, hashlib, json, os, ssl, struct, urllib.request
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
AUDIT = ROOT / 'design/internal/dev2-runtime-source-candidate-audit.json'

def digest(data):
    return hashlib.sha256(data).hexdigest()

def blob(data):
    return hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()

def inspect_glb(data):
    magic, version, size = struct.unpack_from('<4sII', data)
    if (magic,version,size) != (b'glTF',2,len(data)):
        raise ValueError('invalid GLB header')
    amount, kind = struct.unpack_from('<II',data,12)
    if kind != 0x4e4f534a or amount+20 > len(data):
        raise ValueError('invalid GLB JSON')
    obj=json.loads(data[20:20+amount])
    if any('uri' in item for k in ('buffers','images') for item in obj.get(k,[])):
        raise ValueError('external resource prohibited')
    triangles=0
    for mesh in obj.get('meshes',[]):
        for primitive in mesh['primitives']:
            if primitive.get('mode',4)!=4:
                raise ValueError('unexpected non-triangle primitive')
            count=obj['accessors'][primitive.get('indices',primitive['attributes']['POSITION'])]['count']
            if count%3: raise ValueError('nonintegral triangles')
            triangles+=count//3
    if not triangles: raise ValueError('no mesh')
    return {'triangles':triangles,'meshes':len(obj['meshes']),'animations':[x.get('name','') for x in obj.get('animations',[])],
            'materials':len(obj.get('materials',[])),'images':len(obj.get('images',[]))}

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--output',required=True,type=Path)
    args=ap.parse_args()
    out=args.output.resolve()
    # Never stage these assets into the normal viewer's roots.
    if out.is_relative_to(ROOT):
        raise ValueError('candidate evidence must be outside the repository and deployable roots')
    out.mkdir(parents=True,exist_ok=True)
    audit=json.loads(AUDIT.read_text())
    source=audit['source']
    base=f"https://raw.githubusercontent.com/{source['repo']}/{source['commit']}/"
    ctx=ssl.create_default_context(cafile=os.environ.get('CODEX_PROXY_CERT') or None)
    def exact(path,expected):
        with urllib.request.urlopen(base+path,context=ctx,timeout=60) as response:
            data=response.read(16_000_001)
        if len(data)>16_000_000 or blob(data)!=expected:
            raise ValueError('source Git blob mismatch: '+path)
        return data
    def stage(c):
        manifest=exact(c['manifest']['path'],c['manifest']['blobSha'])
        m=json.loads(manifest)
        if m.get('approved') is not False or m.get('visualApproved') is not False or m.get('registryMutation') is not False or m['source']['license']!='CC0-1.0':
            raise ValueError('candidate source approval/license drift')
        target=out/c['id'];target.mkdir(exist_ok=True)
        (target/'candidate.json').write_bytes(manifest)
        models={x['file']:x for x in m['models']}
        rows=[]
        for r in c['glbCandidates']:
            name=Path(r['path']).name
            model=models[name]
            data=exact(r['path'],r['blobSha'])
            if len(data)!=r['bytes'] or len(data)!=model['bytes'] or digest(data)!=model['sha256']:
                raise ValueError('candidate length/SHA mismatch: '+name)
            info=inspect_glb(data)
            if info['triangles']!=model['triangles']:
                raise ValueError('triangle count mismatch: '+name)
            (target/name).write_bytes(data)
            rows.append({'level':model['level'],'sourcePath':r['path'],'gitBlobSha':r['blobSha'],'sha256':digest(data),'bytes':len(data),**info})
        return {'id':c['id'],'sourceManifestBlob':c['manifest']['blobSha'],'declaredLicense':m['source']['license'],'licenseUrl':m['source']['licenseUrl'],'visualApproved':False,'registered':False,'formalPlacementAllowed':False,'models':rows}
    targets=[c for c in audit['candidates'] if c['license']=='CC0-1.0' and c['id'].startswith('NATURE_REBUILD_')]
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:
        rows=list(executor.map(stage,targets))
    report={'source':source,'status':'review-only-exact-source-bytes','placementAllowed':False,'deploymentAllowed':False,'candidates':rows}
    (out/'review-report.json').write_text(json.dumps(report,indent=2)+'\n')
    print('DEV2_NATURE_REVIEW_STAGED',json.dumps(report,separators=(',',':')))

if __name__=='__main__': main()
