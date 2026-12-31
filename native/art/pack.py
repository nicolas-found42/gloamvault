"""Pack lossless, registered crops. Reject clipping or movement of the root."""
from pathlib import Path
from PIL import Image
import json,hashlib,math,sys
root=Path('.scratch/bake')
out=Path('.scratch/package')
out.mkdir(exist_ok=True)
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def export(role):
 src=root/role
 ref=json.loads(Path('development/painted-chapel/assets/motion-'+('enemy' if role=='enemy' else 'keeper')+'/manifest.json').read_text())
 dest=out/role;dest.mkdir(exist_ok=True)
 data={k:ref[k] for k in ['format','bodyPixels','camera','directions','contactPhase','strideMetres']}
 data.update(role=role,sourceFrames=0,sourceScriptSha256=sha(Path(__file__).with_name('cast.py')),sourceProvenance={'meshAndAnimation':'Gloamvault original articulated master','calibration':'Gloamvault Vigil 5160c41'},sheets=[],clips={})
 for key,clip in ref['clips'].items():
  data['clips'][key]=dict(duration=clip['duration'],phases=clip['phases'],frames=[[] for _ in range(8)])
 pages=[];rows=[];frames=[]
 for row,(action,phase,points) in enumerate(json.loads((src/'points.json').read_text())):
  strip=Image.open(src/f'{row:02}.png').convert('RGBA')
  assert strip.size==(4096,512)
  for i,anchors in enumerate(points):
   assert math.dist(anchors['pivot'],ref['camera']['rootPivot'])<.01
   im=strip.crop((i*512,0,i*512+512,512))
   x,y,r,b=im.getbbox()
   assert min(x,y,512-r,512-b)>1,(role,row,i,x,y,r,b)
   image=im.crop((x-1,y-1,r+1,b+1))
   frame={k:[round(u-x+1,4),round(v-y+1,4)] for k,(u,v) in anchors.items()}
   frame['toeAnchors']={'L':frame.pop('toe1'),'R':frame.pop('toe-1')}
   data['clips'][action]['frames'][i].append(frame)
   frames.append((image,frame))
   data['sourceFrames']+=1
 for image,frame in sorted(frames,key=lambda p:-p[0].height):
  w,h=image.size
  fit=next((r for r in rows if r[2]+w+2<=1024 and h<=r[3]),None)
  if fit is None:
   if not pages or rows[-1][1]+rows[-1][3]+h+4>2048:
    pages.append(Image.new('RGBA',(1024,2048)));y=1
   else:y=rows[-1][1]+rows[-1][3]+2
   fit=[len(pages)-1,y,1,h];rows.append(fit)
  p,y,x,_=fit
  pages[p].paste(image,(x,y));frame.update(sheet=p,rect=[x,y,w,h]);fit[2]+=w+2
 assert len(frames)==328
 for i,page in enumerate(pages):
  name=f'{role}-{i:02}.png';file=dest/name
  page=page.crop((0,0,page.width,page.getbbox()[3]+1));page.save(file)
  data['sheets'].append(dict(file=name,width=page.width,height=page.height,decodedBytes=page.width*page.height*4,bytes=file.stat().st_size,sha256=sha(file)))
 data['decodedBytes']=sum(p['decodedBytes'] for p in data['sheets'])
 (dest/'manifest.json').write_text(json.dumps(data,separators=(',',':')))
 print(role,len(frames),data['decodedBytes']/2**20,'MiB')
for actor in sys.argv[1:]:export(actor)
