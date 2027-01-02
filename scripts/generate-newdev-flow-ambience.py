"""Original non-musical seamless water ambience, test-only."""
import hashlib,json,math,random,struct,subprocess,tempfile,wave
from pathlib import Path
root=Path('assets/migration/dev2-erindor/adopted-nature')
root.mkdir(parents=True,exist_ok=True)
out=root/'NEWDEV-SFX-FLOW-LOOP.ogg'
sr=24000;seconds=6; n=sr*seconds; rng=random.Random(713)
white=[rng.uniform(-1,1) for _ in range(n)]
# Circular FIR: every sample uses the same cyclic neighborhood, including the loop join.
samples=[]
for i in range(n):
    low=sum(white[(i-j)%n] for j in range(24))/24
    middle=sum(white[(i-j)%n] for j in range(5))/5
    value=(low*.65+middle*.26+white[i]*.025)*.82
    samples.append(round(value*32767))
with tempfile.TemporaryDirectory() as tmp:
    wav=Path(tmp)/'water.wav'
    with wave.open(str(wav),'wb') as f:
        f.setnchannels(1);f.setsampwidth(2);f.setframerate(sr);f.writeframes(struct.pack('<'+'h'*n,*samples))
    subprocess.run(['ffmpeg','-v','error','-y','-fflags','+bitexact','-i',str(wav),'-map_metadata','-1','-c:a','libvorbis','-flags:a','+bitexact','-q:a','3',str(out)],check=True)
subprocess.run(['ffmpeg','-v','error','-i',str(out),'-f','null','-'],check=True)
data=out.read_bytes()
print(json.dumps({'assetId':'ASSET-NEWDEV-FLOW-AMBIENCE','path':str(out),'sha256':hashlib.sha256(data).hexdigest(),'gitBlobSha':hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest(),'bytes':len(data),'durationSeconds':seconds,'license':'original-project-asset','generator':'scripts/generate-newdev-flow-ambience.py','loop':True,'formalPlacementAllowed':False}))
