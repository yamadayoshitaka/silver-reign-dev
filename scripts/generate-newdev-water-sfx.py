"""Original non-musical water effects, deterministic DSP; never claim DEV2 source."""
import hashlib, json, math, random, struct, subprocess, wave, tempfile
from pathlib import Path
root=Path('assets/migration/dev2-character-audio/effects')
master=Path('design/registered-actor-audio.json');m=json.loads(master.read_text())
specs=[('NEWDEV-SFX-WATER-SPLASH',.67,710,0.12,4.5),('NEWDEV-SFX-WATER-STROKE',.43,711,.18,6),('NEWDEV-SFX-WATER-DIVE',.53,712,.035,5)]
for id,duration,seed,cut,decay in specs:
 rng=random.Random(seed);last=0;low=0; samples=[];sr=24000
 for i in range(round(sr*duration)):
  t=i/sr;white=rng.uniform(-1,1);low+=cut*(white-low);high=white-last;last=white
  # Aperiodic filtered noise and irregular splash envelope, not a melody or recording.
  envelope=min(1,t/.018)*math.exp(-t*decay)*min(1,(duration-t)/.07)
  v=(low*.72+high*.07*(cut/.18))*envelope
  samples.append(max(-32767,min(32767,round(v*26000))))
 out=root/(id+'.ogg')
 with tempfile.TemporaryDirectory() as tmp:
  wav=Path(tmp)/'src.wav'
  with wave.open(str(wav),'wb') as f:f.setnchannels(1);f.setsampwidth(2);f.setframerate(sr);f.writeframes(struct.pack('<'+'h'*len(samples),*samples))
  subprocess.run(['ffmpeg','-v','error','-y','-fflags','+bitexact','-i',str(wav),'-map_metadata','-1','-c:a','libvorbis','-flags:a','+bitexact','-q:a','3',str(out)],check=True)
 subprocess.run(['ffmpeg','-v','error','-i',str(out),'-f','null','-'],check=True)
 data=out.read_bytes()
 row={'id':id,'path':out.as_posix(),'bytes':len(data),'generatedSha256':hashlib.sha256(data).hexdigest(),'generatedGitBlobSha':hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest(),'origin':'new-dev-original-procedural-sfx','generator':'scripts/generate-newdev-water-sfx.py','seed':seed,'status':'test-only-byte-and-decode-verified-new-dev-original','formalPlacementAllowed':False,'sourceRegistry':{'category':'effect','license':'original-project-asset','licenseVerified':True,'commercialUse':True,'redistributionAllowed':True,'loop':False,'duration':duration}}
 m['effects']=[x for x in m['effects'] if x['id']!=id]+[row]
b=[('ACT-NEWDEV-ENTERWATER','start',specs[0][0]),('ACT-NEWDEV-SURFACE','start',specs[0][0]),('ACT-NEWDEV-EXITWATER','start',specs[0][0]),('ACT-DEV2-swim','start',specs[1][0]),('ACT-DEV2-swim','stroke',specs[1][0]),('ACT-DEV2-swim_tread','start',specs[1][0]),('ACT-DEV2-dive','start',specs[2][0])]
keys={(a,e) for a,e,_ in b};m['bindings']=[x for x in m['bindings'] if (x['actionId'],x['event']) not in keys]+[{'actionId':a,'event':e,'audioId':s,'status':'test-only-new-dev-original; audition pending'} for a,e,s in b]
m['unbound']=[]
m['waterSourceAudit']={'pinnedDEV2WaterAudioFound':False,'replacementOrigin':'New DEV original non-musical procedural SFX; not a DEV2 migration','formalPlacementAllowed':False,'requires':['audition','actual browser event playback']}
master.write_text(json.dumps(m,ensure_ascii=False,indent=2)+'\n')
