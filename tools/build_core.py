# Builds site/places/informatikom/data.json and far.webp from the open sources:
#   work/lod_near.json (Stadt Karlsruhe LoD2, CC BY 4.0), osm.json (ODbL), aerial.jpg (LGL-BW, dl-de/by-2-0)
# Local metres: x east, z south, y up. Run from the project folder:  python3 tools/build_data.py
import json,math,base64,sys
import numpy as np, mapbox_earcut as ec
from shapely.geometry import Polygon,Point,LineString,box,MultiPolygon
from shapely.ops import unary_union
from shapely.affinity import rotate,translate
from PIL import Image,ImageEnhance
OUT='site/places/informatikom/'
G0=114.66
b64=lambda a:base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
dr=lambda z:138.5-0.0763*(z-45)           # slot drain / west edge of the slab forecourt
KOM=[(142.53,45.3),(139.22,89.52),(153.6,90.64),(161.75,105.2),(205.06,80.85),(207.39,50.28)]

# ------------------------------------------------------------------ buildings (LoD2)
L=[o for o in json.load(open('wide/lod_all.json')) if (lambda A:(-80<sum(p[0] for p in A)/len(A)<300 and -80<sum(p[1] for p in A)/len(A)<300))([p for f in o['faces'] for p in f['r'][0]])]
WEST=json.load(open('route/west.json'))
OVR=json.load(open('data/building_styles.json'))['styles']
STYLE={'40001o2Q':1,'40001oBN':2,'40001pEf':3,'40001U9C':3,'40001ear':3,'40001p2E':4,'40001p2p':5,'40001q8A':6,'2P80002p':7,'40001o7r':8,'40001enQ':11,'40001ecV':11,'40001eiT':14,'40001oJg':13}
pos=[];nor=[];uvw=[];sty=[];idx=[];foot=[]
for o in L:
    k=o['id'].split('_')[-1]
    if k.endswith('2P80002j'):continue      # InformatiKOM 1 is built by hand
    s=STYLE.get(k[-8:],0)
    F=o['faces'];A=[p for f in F for p in f['r'][0]];z0=min(p[2] for p in A);hh=max(p[2] for p in A)-z0
    if hh<2.2:continue
    cx=sum(p[0] for p in A)/len(A);cz=sum(p[1] for p in A)/len(A)
    if math.hypot(cx-135,cz-85)>300:continue
    for f in F:
        if f['t']=='GroundSurface':
            try:foot.append(Polygon([p[:2] for p in f['r'][0]]).buffer(0))
            except Exception:pass
            continue
        R=[np.array(q[:-1] if q[0]==q[-1] else q,float) for q in f['r']];R=[q for q in R if len(q)>2]
        if not R:continue
        a=R[0];n=np.zeros(3)
        for i in range(len(a)):n+=np.cross(a[i]-a[0],a[(i+1)%len(a)]-a[0])
        ln=np.linalg.norm(n)
        if ln<.02:continue
        n/=ln;wall=abs(n[2])<.5 and f['t']=='WallSurface'   # n is the arithmetic cross in (east,south,up) = inward
        U=np.array([-n[1],n[0],0.]);U=U/np.linalg.norm(U) if wall else np.array([1.,0,0]);W=np.cross(n,U)
        al=np.vstack(R);pl=np.c_[al@U,al@W];ends=np.cumsum([len(q) for q in R]).astype(np.uint32)
        tr=ec.triangulate_float64(pl,ends).reshape(-1,3)
        if not len(tr):continue
        q=al[tr[0]]
        if np.dot(np.cross(q[1]-q[0],q[2]-q[0]),n)<0:tr=tr[:,::-1]
        b=len(pos);u0=pl[:,0].min();wd=pl[:,0].max()-u0
        s=OVR.get(k[-8:],STYLE.get(k[-8:],0))
        if k.endswith('40001ecV') and al[:,0].mean()<16.5:s=10
        for p,t in zip(al,pl):
            pos.append((p[0],p[2]-z0,p[1]));nor.append((-n[0],-n[2],-n[1]));uvw.append((t[0]-u0,wd));sty.append((s if wall else s+32,min(255,int(hh*4))))
        idx+=(tr+b).ravel().tolist()               # counter-clockwise seen from outside in (x,y,z)
print('buildings verts',len(pos),'tris',len(idx)//3)
q16=lambda a,s:np.clip(np.round(np.array(a)*s),-32767,32767).astype('<i2')
city=dict(p=b64(q16(pos,50)),n=b64(np.round(np.array(nor)*127).astype('i1')),u=b64(q16(uvw,50)),s=b64(np.array(sty,'u1')),i=b64(np.array(idx,'<u4' if len(pos)>65535 else '<u2')),wide=len(pos)>65535)

# ------------------------------------------------------------------ ground: prioritised polygons -> one non-overlapping mesh
M=dict(far=0,slab=1,asphalt=2,paver=3,cobble=4,grass=5,mark=6,drain=7,tactile=8,manhole=9,kerb=10,path=11,guide=12,gravel=13,rib=14,pav2=15,beige=16,scrub=17)
layers=[]   # (material, polygon) later entries win
def add(m,poly):
    p=poly if not isinstance(poly,list) else Polygon(poly)
    layers.append((M[m],p.buffer(0).simplify(0.08)))
def strip(m,fx0,fx1,z0,z1,step=None):
    add(m,[(fx0(z0),z0),(fx1(z0),z0),(fx1(z1),z1),(fx0(z1),z1)])
def line(m,a,b,w):
    add(m,LineString([a,b]).buffer(w/2,cap_style=2))
DOM=box(-135,-155,250,215)
for mname,polys in WEST['layers']:
    for pl in polys:
        try:add(mname,Polygon(pl[0],pl[1:]))
        except Exception as ex:print('skip',mname,ex)
rs=-0.062                                   # road edges lean west going south
kE=lambda z:127.3+0.0*(z-90)                # east kerb (face towards road)
kW=lambda z:109.4-0.02*(z-90)
bay=lambda z:(130.0 if 44<=z<=76 else 127.3+2.7*max(0,min(1,(z-38)/6)) if z<44 else 127.3+2.7*max(0,min(1,(82-z)/6)))
zs=list(range(-156,216,2))
roadE=[(max(kE(z),bay(z)) if 36<z<84 else kE(z),z) for z in zs]
roadW=[(kW(z),z) for z in zs]
road=Polygon(roadW+roadE[::-1])
add('asphalt',road)
# west pavement (library side) and east pavement
add('paver',Polygon([(kW(z)-4.2,z) for z in zs]+[(kW(z),z) for z in zs[::-1]]))
east=Polygon(roadE+[(dr(z)-.16,z) for z in zs[::-1] if 30<=z<=128]+[(roadE[0][0]+0,30)])
eastpave=Polygon([(max(kE(z),bay(z)) if 36<z<84 else kE(z),z) for z in range(30,202,2)]+[(137.4,200),(133.9,166),(133.3,129.3)]+[(dr(z)-.16,z) for z in range(128,28,-2)])
add('paver',eastpave)
# kerb + cobble strip along the east road edge
add('cobble',Polygon([(p[0]+.16,p[1]) for p in roadE if 76<=p[1]<=200]+[(p[0]+1.0,p[1]) for p in roadE[::-1] if 76<=p[1]<=200]))
add('kerb',Polygon([(p[0],p[1]) for p in roadE if 20<=p[1]<=160]+[(p[0]+.16,p[1]) for p in roadE[::-1] if 20<=p[1]<=160]))
add('kerb',Polygon([(kW(z)-.16,z) for z in zs]+[(kW(z),z) for z in zs[::-1]]))
# asphalt cycle path south of the entrance axis
add('path',Polygon([(128.35,84.3),(dr(84.3)-.16,84.3),(dr(106.5)-.16,106.5),(129.85,106.5),(129.9,104.6),(130.75,88.0),(128.35,88.0)]))
add('mark',[(131.5,92.5),(131.62,92.5),(131.25,104.0),(131.13,104.0)])
# grass verges
add('grass',[(130.6,87.9),(129.9,104.5),(128.3,104.5),(128.3,88.0)])
add('grass',[(131.8,69.5),(131.4,73.2),(129.8,73.1),(130.1,69.3)])
med1=Polygon([(112.6,62.8),(114.7,48.4),(117.4,36.6),(118.7,16.1),(121.4,-18.5),(123.0,-40),(120.9,-40),(118.0,-10.4),(114.4,37.3),(112.4,53.8),(111.3,62.7)])
add('kerb',med1.buffer(.16,join_style=1));add('grass',med1)
island=Polygon([(119.0,103.8),(121.2,103.9),(121.1,95.8),(121.0,91.3),(120.6,90.5),(119.9,90.9),(119.6,93.6)])
add('kerb',island.buffer(.16,join_style=1));add('grass',island)
# slab forecourt (large pale slabs) incl. the passage to the south-east
add('slab',[(dr(30),30),(214,30),(214,88),(203.5,92.5),(165.0,114.4),(161.4,121.0),(152.5,129.6),(145.2,131.6),(133.9,128.9),(dr(128.6),128.6)])
bed=Point(148.9,124.6).buffer(3.9,24);add('kerb',bed.buffer(.14));add('grass',bed)
add('grass',[(145.5,131.2),(157,131.0),(160.5,126.5),(165.5,135),(150,143),(146,136)])
add('gravel',[(138.6,30),(214,30),(214,44.6),(138.8,44.6)])
# slot drain along the forecourt edge, the diagonal one, and the guide strip to the entrance
add('drain',Polygon([(dr(z)-.16,z) for z in (30,128.8)]+[(dr(z)+.16,z) for z in (128.8,30)]))
J=(dr(84.0),84.0);dd=(0.4865,0.8737)
line('rib',(J[0]+dd[0]*2.4,J[1]+dd[1]*2.4),(J[0]+dd[0]*46,J[1]+dd[1]*46),.62)
line('drain',(J[0]+.1,J[1]),(J[0]+dd[0]*2.6,J[1]+dd[1]*2.6),.42)
add('tactile',[(J[0]+.2,82.2),(J[0]+2.2,82.2),(J[0]+3.2,84.0),(J[0]+1.2,84.0)])
G1=(144.5,79.85);line('guide',(J[0]+.2,J[1]-.3),G1,.55);gv=np.array([G1[0]-J[0],G1[1]-J[1]]);gv/=np.linalg.norm(gv)
add('guide',Polygon([(G1[0]+gv[1]*1.0,G1[1]-gv[0]*1.0),(G1[0]-gv[1]*1.0,G1[1]+gv[0]*1.0),(G1[0]-gv[1]*1.0+gv[0]*.9,G1[1]+gv[0]*1.0+gv[1]*.9),(G1[0]+gv[1]*1.0+gv[0]*.9,G1[1]-gv[0]*1.0+gv[1]*.9)]))
for c in [(136.55,78.6),(136.4,95.9),(146.35,112.15),(155.9,114.0),(162.0,107.0),(138.2,60.5)]:add('manhole',Point(c).buffer(.42,20))
for c in [(135.35,98.4),(136.0,105.6)]:add('guide',Point(c).buffer(.2,12))
# lane markings
def dashes(xf,z0,z1,dash=3.0,per=6.0,w=.13,ph=0):
    z=z0+ph
    while z<z1:
        a,b=z,min(z+dash,z1);add('mark',[(xf(a)-w/2,a),(xf(a)+w/2,a),(xf(b)+w/2,b),(xf(b)-w/2,b)]);z+=per
dashes(lambda z:123.95+0.0*z,-40,104)
dashes(lambda z:123.95,112,215)
dashes(lambda z:113.6,-40,84,ph=1.5);dashes(lambda z:116.9,84,104);dashes(lambda z:113.6,84,104);dashes(lambda z:113.3,112,215)
cl=lambda z:123.6-(z-30)*0.062 if z<76 else 120.75
add('mark',Polygon([(cl(z)-.07,z) for z in range(-40,77,4)]+[(cl(z)+.07,z) for z in range(76,-41,-4)]))
dashes(lambda z:130.0-2.7*0+(-.2),44,76,dash=1.0,per=2.0,w=.2)          # bus bay edge
for i in range(9):                                                      # hatched wedge north of the island
    z=84.6+i*.7;add('mark',[(119.3,z),(120.7,z-.9),(120.7,z-.62),(119.3,z+.28)])
add('mark',[(119.2,84),(119.32,84),(119.32,90.6),(119.2,90.6)]);add('mark',[(120.68,83.2),(120.8,83.2),(120.8,90.6),(120.68,90.6)])
add('mark',[(121.3,104.4),(127.2,104.4),(127.2,104.85),(121.3,104.85)]);add('mark',[(109.6,109.6),(118.9,109.6),(118.9,110.05),(109.6,110.05)])
for zc in (105.6,108.4):
    x=109.8
    while x<127:add('mark',[(x,zc),(x+.5,zc),(x+.5,zc+.12),(x,zc+.12)]);x+=1.0
# asphalt repair patches (worn road)
add('path',[(125.2,82.5),(127.25,82.5),(127.25,86.6),(125.9,86.6)])

# resolve priorities
res=[]
cover=Polygon()
for m,p in layers[::-1]:
    q=p.difference(cover).intersection(DOM)
    if not q.is_empty:res.append((m,q))
    cover=unary_union([cover,p])
res.append((0,DOM.difference(cover)))
gp=[];gm=[];gi=[]
def tri(poly,m):
    if poly.is_empty:return
    if poly.geom_type!='Polygon':
        for g in getattr(poly,'geoms',[]):tri(g,m)
        return
    if poly.area<1e-4:return
    rings=[np.array(poly.exterior.coords)[:-1]]+[np.array(h.coords)[:-1] for h in poly.interiors]
    al=np.vstack(rings);ends=np.cumsum([len(r) for r in rings]).astype(np.uint32);t=ec.triangulate_float64(al,ends)
    b=len(gp)
    for p in al:gp.append((p[0],p[1]));gm.append(m)
    gi.extend((t.reshape(-1,3)[:,::-1]+b).ravel().tolist())
for m,q in res:tri(q,m)
print('ground verts',len(gp),'tris',len(gi)//3)
ground=dict(p=b64(np.round(np.array(gp)*100).astype('<i2')) if False else b64(np.round(np.array(gp)*50).astype('<i2')),ps=50,m=b64(np.array(gm,'u1')),i=b64(np.array(gi,'<u2' if len(gp)<65536 else '<u4')),wide=len(gp)>=65536,mats=M)

# ------------------------------------------------------------------ trees
base=json.load(open('base/campus.json'));FU=unary_union(foot+[Polygon(KOM)])
trees=[]
def T(x,z,h,r,k,seed=None):trees.append([round(x,1),round(z,1),round(h,1),round(r,1),k])
street=[(105.3,61.5),(106.3,47.6),(104.5,76.5),(103.6,89.6),(102.3,103.8),(107.4,33.8),(108.5,27.3),(109.8,9.5)]
SZ=[(12.0,5.0),(12.0,5.0),(12.0,5.2),(10.8,3.8),(11.5,4.6),(12.5,5.2),(12,5),(12.5,5.2)]
for i,(x,z) in enumerate(street):T(x,z,SZ[i][0],SZ[i][1],0)
grid=[(75.3,77.8),(74.8,83.2),(74.3,88.7),(80.6,78.3),(80.1,83.7),(79.6,89.2),(85.0,89.6),(85.5,84.2),(86.0,78.7),(75.8,72.3),(81.1,72.8),(91.8,73.8),(91.3,79.2),(90.8,84.7),(90.3,90.1),(86.5,73.3)]
for i,(x,z) in enumerate(grid):T(x,z,5.6+(i*29%5)*.4,2.5+(i*17%4)*.2,3)
T(140.0,105.2,7.2,2.3,2);T(148.9,124.6,6.6,2.2,2)
T(135.6,134.6,19.0,11.5,4)
for i,(x,z) in enumerate([(113.9,46.3),(115.5,31.6),(116.4,24.5),(117.0,17.3),(117.4,7.5),(119.0,-6),(120.2,-20)]):T(x,z,15.5+(i*37%5)*.7,6.0+(i*53%4)*.4,1)
for i,(x,z) in enumerate([(101,30),(99,12),(92,5),(104,-6),(106,-22),(126.5,22),(129,8),(131.5,-8),(140,-2),(147,10),(133,34)]):T(x,z,14+(i*29%6)*.8,5.6+(i*17%5)*.45,1)                      # the big plane tree at the stone wall
used=street+grid+[(140,105.2),(148.9,124.6),(135.6,134.6)]+[(113.9,46.3),(115.5,31.6),(116.4,24.5),(117.0,17.3),(117.4,7.5),(119.0,-6),(120.2,-20)]+[(101,30),(99,12),(92,5),(104,-6),(106,-22),(126.5,22),(129,8),(131.5,-8),(140,-2),(147,10),(133,34)]
rng=np.random.default_rng(7)
for x,z,r,R,G,B in base['trees']:
    if not(-60<x<300 and -90<z<290):continue
    if any(math.hypot(x-a,z-b)<4.5 for a,b in used):continue
    if Polygon(KOM).buffer(3).contains(Point(x,z)) or road.buffer(-1.5).contains(Point(x,z)):continue
    if 95<x<112 and 20<z<112:continue      # street side opposite: placed by hand
    if eastpave.contains(Point(x,z)) or (dr(z)-1<x<162 and 30<z<128):continue
    s=rng.random();lum=(R+G+B)/3
    if x<95:continue                       # west of the street the crowns are read from the aerial photo instead
    k=1 if (z<40 or lum<100) else 0
    h=6.5+r*1.35+s*3.0;T(x,z,h,max(2.6,r*1.05+s*1.2),k)
rng2=np.random.default_rng(11)
for x,z,r,R,G,B in WEST['trees']:
    if x>=95 or any(math.hypot(x-a,z-b)<4.5 for a,b in used):continue
    s=rng2.random();lum=(R+G+B)/3
    k=3 if r<2.5 else (0 if lum>=104 else 1)
    T(x,z,(5.0+r*0.9+s*1.5) if k==3 else 6.5+min(r,5.6)*1.35+s*3.0,min(5.6,max(2.3,r*1.08+s*0.6)),k)
print('trees',len(trees))

# ------------------------------------------------------------------ labels (numbers verified in osm.json refs only)
labels=[dict(n='InformatiKOM 1',r='Adenauerring 12',x=150,z=78,h=27,w=30),dict(n='KIT-Bibliothek',r='Building 30.50 / 30.51',x=30,z=92,h=30,w=45),
        dict(n='Studentenhaus',r='Building 01.12',x=80,z=38,h=17,w=22),dict(n='Ehemalige Kinderklinik',r='Building 50.20',x=160,z=165,h=22,w=26),
        dict(n='Building 50.21',r='',x=187,z=110,h=12,w=22),dict(n='InformatiKOM 2',r='Building 50.28',x=200,z=147,h=13,w=18)]
json.dump(dict(city=city,ground=ground,trees=trees,labels=labels,domain=[-135,-155,250,215]),open(OUT+'data.json','w'),separators=(',',':'))
im=Image.open('aerial.jpg').convert('RGB')
ImageEnhance.Brightness(im).enhance(1.06).resize((2048,2048),Image.LANCZOS).save(OUT+'far.webp',quality=52,method=6)
import os
for f in os.listdir(OUT):print(f,os.path.getsize(OUT+f))
