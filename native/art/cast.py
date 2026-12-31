"""Build an articulated travelling Keeper and the fallen verger. Bake true views in rows."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from studio import *
role=sys.argv[sys.argv.index('--')+1]
dead=role=='enemy'
coat='teal' if role=='mantle' else 'cloth'
source='enemy' if dead else 'keeper'
cal=json.loads(Path('development/painted-chapel/assets/motion-'+source+'/manifest.json').read_text())
directory=root/role;directory.mkdir(exist_ok=True)
rigCollection=b.data.collections.new('Dressed master')
s.collection.children.link(rigCollection)
bones={}; verts=[];faces=[];uvs=[];colors=[];weights={};anchors={}
def bone(name,p,q):
 bones[name]=(V(p),V(q));weights[name]=[]
def surface(bone,mat,rings,n=20,folds=0,fray=0):
 # Rings run from hem to collar, measured in bone space.
 base=len(verts)
 for j,row in enumerate(rings):
  z,xr,yr,*d=row
  for i in range(n):
   u=tau*i/n
   r=1+folds*(sin(8*u+z*2)+.48*sin(13*u))
   weights[bone].append(len(verts))
   verts.append((xr*r*cos(u),yr*r*sin(u)+(d[0] if d else 0),z+(fray*(sin(5*u)+.46*sin(11*u)) if not j else 0)))
   if j:
    k=base+(j-1)*n; a=k+i;c=k+(i+1)%n
    faces.append((a,c,c+n,a+n));colors.append(mat)
    v=(j-1)/(len(rings)-1);t=j/(len(rings)-1)
    uvs.append([(i/n,v),((i+1)/n,v),((i+1)/n,t),(i/n,t)])
 for j in [0,len(rings)-1]:
  seq=list(range(base+j*n,base+(j+1)*n))
  faces.append(seq if j else seq[::-1]);colors.append(mat);uvs.append([(.5,.5)]*n)
def ball(bone,mat,center,r,n=16):
 start=len(verts)
 surface(bone,mat,[(r[2]*sin(t*pi/10),r[0]*cos(t*pi/10),r[1]*cos(t*pi/10)) for t in range(-5,6)],n)
 for i in range(start,len(verts)):verts[i]=V(verts[i])+V(center)
def rod(bone,mat,p,q,r,r2=None,n=10):
 start=len(verts);d=V(q)-V(p)
 surface(bone,mat,[(0,r,r),(d.length,r2 or r,r2 or r)],n)
 for i in range(start,len(verts)):verts[i]=V(p)+d.to_track_quat('Z','Y')@V(verts[i])
def trim(bone,mat,z,x,y,r=.013,dy=0):
 surface(bone,mat,[(z-r,x,y,dy),(z,x+r,y+r,dy),(z+r,x,y,dy)],32)
bone('spine',(0,0,.86),(0,0,1.52))
surface('spine','leather',[(0,.21,.14),(.21,.17,.12),(.46,.25,.16),(.56,.23,.14),(.63,.106,.09)])
surface('spine','iron' if dead else coat,[(-.42,.315,.268,.066),(-.26,.26,.207,.038),(.15,.18,.12)],40,.075,.113 if dead else .034)
trim('spine','leather',.113,.213,.159,.041)
ball('spine','brass',(0,-.179,.11),(.055,.026,.051))
ball('spine','leather',(.182,-.11,.047),(.084,.057,.09))
if dead:
 for j in range(5):
  for side in (-1,1):
   rod('spine','bone',(.01*side,-.164,.21+j*.053),((.16+.012*j)*side,-.09,.235+j*.053),.014,.024)
 rod('spine','bone',(0,-.167,.2),(0,-.177,.49),.023)
else:
 surface('spine',coat,[(.34,.35,.232),(.46,.34,.211),(.55,.28,.191),(.62,.13,.13)],48,.053,.029)
 trim('spine','brass',.385,.354,.234,.008)
 ball('spine','brass',(0,-.226,.45),(.05,.026,.05))
 rod('spine','leather',(-.19,-.164,.14),(.186,-.23,.51),.032)
bone('cape',(0,.14,1.435),(0,.2,1.03))
length=1.23 if role=='mantle' else .86
start=len(verts)
surface('cape','teal' if dead else coat,[(0,.22,.054),(.25,.30,.088,-.05),(length,.4,.094,-.19)],48,.1)
if dead:
 for j in range(48):
  x,y,z=verts[start+96+j]
  verts[start+96+j]=(x,y,z+.14*sin(j*1.7)+x*.64)
for i in ([] if dead else [-1,1]):
 rod('cape','brass',(.12*i,-.06,.13),(.29*i,-.26,length-.02),.008)
bone('head',(0,0,1.42),(0,0,1.83))
if dead:
 ball('head','bone',(0,0,.214),(.169,.18,.193))
 ball('head','bone',(0,-.084,.075),(.12,.117,.086))
 for side in [-1,1]:
  ball('head','void',(.072*side,-.152,.216),(.055,.042,.061))
  ball('head','coal',(.071*side,-.194,.208),(.015,.009,.012))
  rod('head','iron',(.13*side,0,.28),(.245*side,.028,.46 if side>0 else .365),.052,.008)
 for j in range(-3,4):rod('head','void',(.025*j,-.198,.06),(.025*j,-.20,.117),.006)
 ball('head','void',(0,-.182,.143),(.023,.025,.032))
else:
 surface('head','hood',[(0,.235,.21),(.08,.215,.213),(.236,.192,.191),(.35,.14,.152,.036),(.406,.06,.091,.068),(.419,.018,.04,.1)],40,.038,.021)
 ball('head','void',(0,-.141,.168),(.144,.109,.166))
 ball('head','leather',(0,-.209,.101),(.082,.035,.074))
 for side in [-1,1]:
  rod('head','brass',(.151*side,-.175,.078),(.106*side,-.18,.295),.012)
  ball('head','fire',(.045*side,-.252,.176),(.013,.009,.007))
 trim('head',coat,.012,.25,.236,.026)
for side in (-1,1):
 k=str(side); upper='arm'+k;fore='wrist'+k; thigh='hip'+k;shin='knee'+k;foot='boot'+k
 for name in [upper,fore,thigh,shin,foot]:bone(name,(0,0,0),(0,0,1))
 for name,L,r in [(upper,.32,.096),(fore,.285,.075),(thigh,.39,.118),(shin,.39,.084)]:
  mat='bone' if dead else ('leather' if name in (fore,shin) else coat)
  surface(name,mat,[(-.043,r*.6,r*.6),(.03,r,r),(L*.61,r*.84,r*.84),(L,r*.63,r*.63),(L+.024,r*.42,r*.42)],16,.053)
  if name in (fore,shin):
   for f in (.21,.32,.81):trim(name,'brass' if f==.81 else 'iron',L*f,r*.92,r*.92)
 ball(foot,'leather',(0,-.052,.001),(.086,.161,.082))
 ball(fore,'leather',(0,0,.297),(.071,.077,.083))
 if role=='mantle' or (dead and side==1):
  ball(upper,'iron',(0,0,.052),(.178,.171,.155))
  trim(upper,'brass',.115,.173,.166)
  if dead:
   for i in range(4):rod(upper,'bone',(.08,.04*i-.065,.05),(.28,.12*i-.18,-.24-i*.045),.043,.004)
 anchors['toe'+k]=(foot,(0,-.18,-.04))
bone('grip',(0,0,0),(0,0,1))
L=.94 if dead else .59
rod('grip','leather',(0,0,-.155),(0,0,.11),.029)
rod('grip','brass',(-.12,0,.09),(.12,0,.09),.026)
ball('grip','brass',(0,0,-.16),(.046,)*3)
surface('grip','silver',[(.11,.053,.014),(.2,.079,.024),(.84*L,.04,.018,-.02),(L,.002,.002,-.086)],4)
rod('grip','brass',(0,.021,.12),(0,.01,L*.64),.009)
anchors['bladeGrip']=('grip',(0,0,0));anchors['bladeTip']=('grip',(0,-.086,L))
bone('lamp',(0,0,0),(0,0,1))
if not dead:
 anchors['lantern']=('lamp',(0,0,-.26))
 for side in (-1,1):rod('lamp','brass',(0,0,0),(.077*side,0,-.137),.014)
 surface('lamp','brass',[(-.45,.013,.013),(-.39,.114,.114),(-.35,.106,.106),(-.17,.106,.106),(-.16,.139,.139),(-.094,.034,.034)],8)
 surface('lamp','fire',[(-.347,.112,.112),(-.18,.112,.112)],8)
 for i in range(8):
  x=.115*cos(i*pi/4);y=.115*sin(i*pi/4)
  rod('lamp','iron',(x,y,-.36),(x,y,-.163),.011)
 for z in [-.35,-.18]:trim('lamp','brass',z,.117,.117,.009)
mesh=b.data.meshes.new('Fitted equipment and body')
mesh.from_pydata(verts,[],faces);mesh.update()
body=obj('Vesture',mesh,rigCollection)
for mat in mats.values():mesh.materials.append(mat)
uv=mesh.uv_layers.new()
for poly,mat,coords in zip(mesh.polygons,colors,uvs):
 poly.material_index=list(mats).index(mat);poly.use_smooth=len(poly.vertices)==4 and mat!='silver'
 for j,co in zip(poly.loop_indices,coords):uv.data[j].uv=co
arm=obj('Processional rig',b.data.armatures.new('Keeper'),rigCollection)
b.context.view_layer.objects.active=arm
b.ops.object.mode_set(mode='EDIT')
for name in bones:
 boneData=arm.data.edit_bones.new(name)
 boneData.head=(0,0,0);boneData.tail=(0,.14,0)
b.ops.object.mode_set(mode='POSE')
b.ops.object.mode_set(mode='OBJECT')
for name,ids in weights.items():
 if ids:body.vertex_groups.new(name=name).add(ids,1,'REPLACE')
body.modifiers.new('Rig','ARMATURE').object=arm
def rz(a):return M.Rotation(a,4,'Z')
def rx(a):return M.Rotation(a,4,'X')
def tr(p):return M.Translation(V(p))
def between(p,q):
 v=q-p
 return tr(p)@V((0,0,1)).rotation_difference(v).to_matrix().to_4x4()
def pose(action,t):
 walk=action=='walk';fall=t if action=='fall' else 0
 hurt=sin(pi*t) if action=='hurt' else 0
 dodge=sin(pi*t) if action=='dodge' else 0
 strike=action=='strike'
 wind=min(1,t/.22)*max(0,min(1,(.31-t)/.09)) if strike else 0
 sweep=max(0,min(1,(t-.22)/.16))*max(0,min(1,(1-t)/.55)) if strike else 0
 step=cos(t*tau) if walk else 0
 bob=.032*abs(sin(t*tau)) if walk else .012*cos(t*tau)
 lean=.21*hurt+.12*wind-.31*sweep-.49*dodge-(.31 if dead else .066)
 turn=-.85*wind+.88*sweep+.12*step
 pelvis=V((.046*step,-.15*sweep,.85+bob-.24*dodge-.2*min(1,fall*3)))
 torso=tr(pelvis)@rz(turn)@rx(lean)
 transforms={'spine':torso,'head':torso@tr((0,0,.565))@rz(-.65*turn)@rx(-lean*.65),'cape':torso@tr((0,.117,.534))@rx(pi+.28+.13*step+.58*dodge)}
 for side in [-1,1]:
  k=str(side)
  # Right grip carries the knife, opposite hand suspends the lantern.
  attack=side<0
  shoulder=torso@V((.244*side,0,.475))
  hand=pelvis+V((side*(.425+.12*dodge),-.195+.18*step*side,.124+.05*side*step))
  if attack:
   hand+=V((-.19*wind+.42*sweep,.24*wind-.56*sweep,.68*wind+.23*sweep+.19*hurt))
   if strike and .25<=t<=.34:hand.x-=.09
  else:hand+=V((.075,.14*sweep,.15+.08*dodge))
  delta=hand-shoulder
  if delta.length>.602:hand=shoulder+delta.normalized()*.602
  def joint(a,c,u,L):
   v=c-a;n=v.normalized();aim=V(u)
   return (a+c)*.5+(aim-n*n.dot(aim)).normalized()*sqrt(max(.0001,L*L-v.length_squared*.25))
  elbow=joint(shoulder,hand,(.5*side,.65,-1),.31)
  transforms['arm'+k]=between(shoulder,elbow)@M.Diagonal((1,1,(elbow-shoulder).length/.32,1))
  transforms['wrist'+k]=between(elbow,hand)@M.Diagonal((1,1,(hand-elbow).length/.297,1))
  if attack:
   aim=V((-.31+.56*sweep,-.82+.94*wind,-.38+1.36*wind+.73*sweep))
   transforms['grip']=between(hand,hand+aim)
  else:transforms['lamp']=tr(hand)@rx(step*.17+.33*dodge)
  hip=pelvis+V((side*.108,0,0))
  u=(t+(.5 if side>0 else 0))%1
  travel=1.44*(u-.25) if u<=.5 else .36*cos(tau*(u-.5))
  lift=max(0,-sin(tau*u))*.155 if walk else 0
  foot=V((side*(.136+.14*dodge+.1*fall),travel if walk else side*(.127+.14*sweep+.17*dodge),.083+lift))
  knee=joint(hip,foot,(side*.17,-1,0),.411)
  transforms['hip'+k]=between(hip,knee)@M.Diagonal((1,1,(knee-hip).length/.39,1))
  transforms['knee'+k]=between(knee,foot)@M.Diagonal((1,1,(foot-knee).length/.39,1))
  transforms['boot'+k]=tr(foot)@rz(.125*side)@rx(lift*2)
 # The fall rotates about the hips; support the lowest point of the dressed silhouette.
 if fall:
  rot=rx(min(1,fall*1.19)**1.6*1.53)
  transforms={k:rot@v for k,v in transforms.items()}
  low=min((transforms[k]@V(verts[j])).z for k,ids in weights.items() for j in ids)
  transforms={k:tr((0,0,-low))@v for k,v in transforms.items()}
 return transforms
camera((0,0,.95),pi/4,512*8,512,96)
light((2,-3,6),(1,.72,.46),3,.45,'SUN')
light((-3,2,4),(.48,.72,1),4,.5,'SUN')
light((1,-1,1),(1,.91,.71),1.12,.75,'SUN')
s.collection.children.unlink(rigCollection)
instances=[]
for i,d in enumerate(cal['directions']):
 inst=obj('View '+str(i),None)
 inst.instance_type='COLLECTION';inst.instance_collection=rigCollection
 inst.matrix_world=tr(V(cal['camera']['right'])*((i-3.5)*512/96))@rz(d['sourceRotation'])
 instances.append(inst)
rows=[]
from bpy_extras.object_utils import world_to_camera_view
def pixel(point,i):
 p=world_to_camera_view(s,s.camera,point)
 return [round(p.x*4096-512*i,4),round((1-p.y)*512,4)]
b.context.view_layer.update()
for name,clip in cal['clips'].items():
 for phase in clip['phases']:
  idx=len(rows)+1; trans=pose(name,phase)
  for key,matrix in trans.items():
   p=arm.pose.bones[key];p.matrix_basis=matrix
   for attr in ['location','rotation_quaternion','scale']:p.keyframe_insert(attr,frame=idx)
  row=[]
  for i,inst in enumerate(instances):
   points={key:pixel(inst.matrix_world@trans[bone]@V(pos),i) for key,(bone,pos) in anchors.items()}
   points['pivot']=pixel(inst.matrix_world.translation,i)
   row.append(points)
  rows.append((name,phase,row))
s.frame_end=len(rows);s.frame_set(1)
(directory/'points.json').write_text(json.dumps(rows))
b.ops.file.pack_all();b.ops.wm.save_as_mainfile(filepath=str(directory/'master.blend'))
s.render.use_persistent_data=True
for i in range(len(rows)):
 s.frame_set(i+1)
 render(directory/f'{i:02}.png')
 if '--sample' in sys.argv:break
