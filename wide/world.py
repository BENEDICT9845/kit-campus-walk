# The rest of Campus Süd in plain quality: buildings (city model), trees (crowns read from the aerial photo),
# a ground-type mask and the wide aerial photo.  Output: site/places/campus/{campus.bin,wide.webp,mask.webp}
# Run from the project folder:  python3 wide/world.py
import json,math,struct,os,re,zlib
import numpy as np, mapbox_earcut as ec
from pyproj import Transformer
from shapely.geometry import Polygon,Point,LineString,box,MultiPoint
from shapely.ops import unary_union,linemerge,polygonize
from shapely.strtree import STRtree
from scipy import ndimage as ndi
from PIL import Image,ImageDraw,ImageEnhance
X0,X1,Z0,Z1=-810,690,-705,345
OUT='site/places/campus/'
nav=json.load(open('wide/nav_dbg.json'));nodes=nav['nodes'];edges=nav['edges']
paths=unary_union([LineString([nodes[a],nodes[b]]) for a,b,c in edges if c!=1])
NAVJ=json.load(open('site/places/campus/nav.json'))
KIT=unary_union([Polygon([(d['p'][i]/10,d['p'][i+1]/10) for i in range(0,len(d['p']),2)]).buffer(0) for d in NAVJ['dest'] if len(d['p'])>=6])
ZONE=KIT.buffer(42).union(paths.buffer(45)).simplify(2)
roads=unary_union([LineString([nodes[a],nodes[b]]) for a,b,c in edges if c==1]+[LineString([(0,0),(0.1,0)])])
print('zone area',round(ZONE.area/1e4,1),'ha')
# ------------------------------------------------------------------ buildings
L=json.load(open('wide/lod_all.json'))
pos=[];nor=[];uvw=[];sty=[];idx=[];foot=[];kept=0
GONE=json.load(open('data/removed_buildings.json'))['removed']
RING=paths.buffer(125).simplify(4);ring_objs=[]
def core(mx,mz):return -80<mx<300 and -80<mz<300 and math.hypot(mx-135,mz-85)<=300
STYLE={'40001U4q':12};STYLE.update(json.load(open('data/building_styles.json'))['styles'])
def emit(R,iswall,s0,hh,z0):
    # one flat face (outer ring first, then holes) in (x, z south, height); same conventions as the city model
    R=[q for q in R if len(q)>2]
    if not R:return
    a=R[0];n=np.zeros(3)
    for i in range(len(a)):n+=np.cross(a[i]-a[0],a[(i+1)%len(a)]-a[0])
    ln=np.linalg.norm(n)
    if ln<.02:return
    n/=ln;wall=abs(n[2])<.5 and iswall
    U=np.array([-n[1],n[0],0.]);U=U/np.linalg.norm(U) if wall else np.array([1.,0,0]);W=np.cross(n,U)
    al=np.vstack(R);pl=np.c_[al@U,al@W];ends=np.cumsum([len(q) for q in R]).astype(np.uint32)
    tr=ec.triangulate_float64(pl,ends).reshape(-1,3)
    if not len(tr):return
    q=al[tr[0]]
    if np.dot(np.cross(q[1]-q[0],q[2]-q[0]),n)<0:tr=tr[:,::-1]
    b=len(pos);u0=pl[:,0].min();wd=pl[:,0].max()-u0
    for p,t in zip(al,pl):
        pos.append((p[0],p[2]-z0,p[1]));nor.append((-n[0],-n[2],-n[1]));uvw.append((t[0]-u0,wd));sty.append((s0 if wall else s0+32,min(255,int(hh*4))))
    idx.extend((tr+b).ravel().tolist())

for o in L:
    k=o['id'].split('_')[-1];F=o['faces'];A=[p for f in F for p in f['r'][0]]
    z0=min(p[2] for p in A);hh=max(p[2] for p in A)-z0
    cx=sum(p[0] for p in A)/len(A);cz=sum(p[1] for p in A)/len(A)
    fp=[]
    for f in F:
        if f['t']=='GroundSurface' and hh>=2.2:
            try:fp.append(Polygon([p[:2] for p in f['r'][0]]).buffer(0))
            except Exception:pass
    foot+=fp
    if hh<2.2 or core(cx,cz) or k.endswith('2P80002j') or k[-8:] in GONE:continue
    if not ((fp and ZONE.intersects(unary_union(fp))) or ZONE.contains(Point(cx,cz))):
        if not(fp and RING.intersects(unary_union(fp))):continue
        if hh<45 and k[-8:] not in STYLE:
            ring_objs.append((k,unary_union(fp),hh));continue                                     # further out: a plain block is enough for the view
    kept+=1
    s0=STYLE.get(k[-8:],15+(zlib.crc32(k.encode())%5))
    for f in F:
        if f['t']=='GroundSurface':continue
        emit([np.array(q[:-1] if q[0]==q[-1] else q,float) for q in f['r']],f['t']=='WallSurface',s0,hh,z0)
print('city model buildings',kept,'verts',len(pos),'tris',len(idx)//3)
TR=Transformer.from_crs(4326,25832,always_xy=True);C0=TR.transform(8.41638,49.01189)
def xy(p):
    q=TR.transform(p['lon'],p['lat']);return (q[0]-C0[0],-(q[1]-C0[1]))
el=json.load(open('wide/osm_wide.json'))['elements']
LOD=unary_union(foot);KOMP=Polygon([(142.53,45.3),(139.22,89.52),(153.6,90.64),(161.75,105.2),(205.06,80.85),(207.39,50.28)]).buffer(2)
def prism(g,hh,s0,y0=0.):
    g=g.simplify(0.25);ring=np.array(g.exterior.coords[:-1])
    if len(ring)<3:return
    if not g.exterior.is_ccw:ring=ring[::-1]
    n_=len(ring)
    for i in range(n_):
        a=ring[i];b=ring[(i+1)%n_];d_=b-a;wd=float(np.hypot(*d_))
        if wd<0.05:continue
        out=np.array([d_[1]/wd,-d_[0]/wd,0.])                       # outward for a counter-clockwise ring
        q=np.array([(a[0],a[1],y0),(b[0],b[1],y0),(b[0],b[1],hh),(a[0],a[1],hh)])
        if np.dot(np.cross(q[1]-q[0],q[2]-q[0]),out)>0:q=q[::-1]      # the city model's faces are wound the other way round in these axes
        emit([q],True,s0,hh,0.)
    q=np.array([(x_,z_,hh) for x_,z_ in ring]);nn=np.zeros(3)
    for i in range(n_):nn+=np.cross(q[i]-q[0],q[(i+1)%n_]-q[0])
    if nn[2]>0:q=q[::-1]
    emit([q],False,s0,hh,0.)
    if y0>0:emit([np.array([(x_,z_,y0) for x_,z_ in ring])[::-1] if nn[2]<=0 else np.array([(x_,z_,y0) for x_,z_ in ring])],False,s0,hh,0.)
blocks=0
def num(v):
    try:return float(str(v).replace(',','.').split()[0])
    except Exception:return None
for e in el:
    t=e.get('tags',{})
    if 'building' not in t or e['type']=='node' or t['building'] in('roof','stairs','carport') or t.get('location')=='underground' or str(t.get('layer','0')).startswith('-'):continue
    if e['type']=='way':
        r=[xy(p) for p in e['geometry']]
        if len(r)<4:continue
        p=Polygon(r).buffer(0)
    else:
        o=[[xy(q) for q in m_['geometry']] for m_ in e['members'] if m_.get('role')=='outer' and 'geometry' in m_];ps=list(polygonize(linemerge([LineString(r) for r in o if len(r)>1])))
        if not ps:continue
        p=unary_union(ps).buffer(0)
    if p.is_empty or p.area<14 or not ZONE.intersects(p) or KOMP.intersects(p):continue
    if p.intersection(LOD).area/p.area>=0.5:continue
    p=p.difference(LOD.buffer(0.3)).buffer(0)
    for g in (p.geoms if p.geom_type=='MultiPolygon' else [p]):
        if g.area<14:continue
        hh=num(t.get('height')) or ((num(t.get('building:levels')) or (1 if t['building'] in('garage','garages','shed','hut','kiosk','service','container') else 2))*3.3+0.8)
        hh=max(2.6,min(60,hh));blocks+=1;foot.append(g);prism(g,hh,15+(zlib.crc32(str(e['id']).encode())%5))
print('blocks from the map outline',blocks,'| total verts',len(pos),'tris',len(idx)//3)
rn=0
for k,g,hh in ring_objs:
    for q in (g.geoms if g.geom_type=='MultiPolygon' else [g]):
        if q.area>=60:prism(q.simplify(1.2),hh*0.9,15+(zlib.crc32(k.encode())%5));rn+=1
print('surrounding buildings as plain blocks',rn,'| total verts',len(pos),'tris',len(idx)//3)
# footbridges: deck, railings and piers (the walking routes stay on the ground)
nb=0
for e in el:
    t=e.get('tags',{})
    if e['type']=='way' and t.get('bridge') and t.get('bridge')!='no' and t.get('highway') in('footway','cycleway','path','pedestrian') and len(e['geometry'])>=2:
        g=[xy(p) for p in e['geometry']];ln=LineString(g)
        if ln.length<8 or not RING.intersects(ln):continue
        wd=num(t.get('width')) or 3.2;H0=5.2
        prism(ln.buffer(wd/2,cap_style=2),H0+0.45,22,H0)
        for sgn in(1,-1):
            try:prism(ln.parallel_offset(wd/2-0.06,'left' if sgn>0 else 'right').buffer(0.07,cap_style=2),H0+1.55,23,H0+0.45)
            except Exception:pass
        for p in(g[0],g[-1]):prism(Point(p).buffer(0.45,resolution=2),H0,22)
        nb+=1
print('footbridges',nb)
q16=lambda a,s:np.clip(np.round(np.array(a)*s),-32767,32767).astype('<i2')
# split into parts of at most 65k vertices so that 16-bit indices are enough
P=q16(pos,40);Nn=np.round(np.array(nor)*127).astype('i1');Uu=q16(uvw,50);Ss=np.array(sty,'u1');I=np.array(idx).reshape(-1,3)
arrays={};parts=0;start=0
while start<len(I):
    used={};tri=[];j=start
    while j<len(I) and len(used)<=65000:
        tri.append([used.setdefault(int(v),len(used)) for v in I[j]]);j+=1
    order=np.array(sorted(used,key=used.get))
    arrays[f'cp{parts}']=P[order];arrays[f'cn{parts}']=Nn[order];arrays[f'cu{parts}']=Uu[order];arrays[f'cs{parts}']=Ss[order];arrays[f'ci{parts}']=np.array(tri,'<u2')
    parts+=1;start=j
print('city parts',parts)
FOOT=unary_union(foot)
# ------------------------------------------------------------------ trees from the aerial photo
im=Image.open('wide/aerial_wide.jpg').convert('RGB');W,H=im.size;mpp=(X1-X0)/W
small=im.resize((W*3//4,H*3//4),Image.BILINEAR);A=np.asarray(small).astype(np.int16);sw,sh=small.size;m2=(X1-X0)/sw   # 0.5 m per pixel
R_,G_,B_=A[...,0],A[...,1],A[...,2];ExG=2*G_-R_-B_
green=(ExG>16)&(G_>=R_-2)&(G_<185)&(G_>30)
yy,xx=np.mgrid[0:sh,0:sw];wx=X0+(xx+0.5)*m2;wz=Z0+(yy+0.5)*m2
from shapely import contains_xy
if os.path.exists('wide/trees_cache.npy'):
    trees=[tuple(int(v) for v in r) for r in np.load('wide/trees_cache.npy')];print('trees from cache')
else:
    yy,xx=np.mgrid[0:sh,0:sw];wx=X0+(xx+0.5)*m2;wz=Z0+(yy+0.5)*m2
    from shapely import contains_xy
    blk=contains_xy(FOOT.buffer(1.0),wx,wz)
    inA=((wx>-60)&(wx<300)&(wz>-90)&(wz<290))|((wx>-138)&(wx<96)&(wz>-158)&(wz<125))
    zone=contains_xy(paths.buffer(150).simplify(4),wx,wz)
    m=green&~blk&~inA&zone
    m=ndi.binary_closing(m,iterations=2);m=ndi.binary_opening(m,iterations=2)
    dt=ndi.distance_transform_edt(m)*m2
    pk=(dt==ndi.maximum_filter(dt,size=7))&(dt>=1.7)
    ys,xs=np.nonzero(pk);r=dt[ys,xs];o=np.argsort(-r)
    from scipy.spatial import cKDTree
    pts=np.c_[wx[ys,xs],wz[ys,xs]][o];rr=np.minimum(r[o],7.0)
    tree=cKDTree(pts);keep=np.ones(len(pts),bool)
    for i in range(len(pts)):
        if not keep[i]:continue
        for j in tree.query_ball_point(pts[i],rr[i]*1.15):
            if j>i and np.hypot(*(pts[j]-pts[i]))<(rr[i]+rr[j])*0.62:keep[j]=False
    # large crowns of closed woodland: fill with more trees on a loose grid where the canopy is wide
    pts=pts[keep];rr=rr[keep];print('crowns',len(pts))
    near=contains_xy(paths.buffer(60),pts[:,0],pts[:,1])
    sel=near|(rr>=4.0)
    pts=pts[sel];rr=rr[sel];print('trees kept',len(pts))
    pd=np.array([paths.distance(Point(p)) for p in pts])
    trees=[];rng=np.random.default_rng(5)
    for (x,z),r,d in zip(pts,rr,pd):
        if d<2.0 or roads.distance(Point(x,z))<4.2:continue          # no trunks on paths or roads
        r=min(r,5.2)
        px=int((x-X0)/m2);pz=int((z-Z0)/m2);c=A[max(0,pz-2):pz+3,max(0,px-2):px+3].reshape(-1,3).mean(0);lum=c.mean();s=rng.random()
        k=3 if r<2.5 else (0 if lum>=104 else 1)
        h=(5.0+r*0.9+s*1.5) if k==3 else 6.5+r*1.35+s*3.0
        trees.append((round(x*10),round(z*10),round(h*10),round(max(2.3,r*1.08+s*0.6)*10),k))

    np.save('wide/trees_cache.npy',np.array(trees))
arrays['tr']=np.array(trees,'<i2');print('wide trees',len(trees))
# ------------------------------------------------------------------ ground-type mask (R paved, G green, B asphalt) and the wide photo
TR=Transformer.from_crs(4326,25832,always_xy=True);C0=TR.transform(8.41638,49.01189)
def xy(p):
    q=TR.transform(p['lon'],p['lat']);return (q[0]-C0[0],-(q[1]-C0[1]))
el=json.load(open('wide/osm_wide.json'))['elements']
outdoor=lambda t:not t.get('indoor') and t.get('level') in(None,'0') and t.get('layer') in(None,'0') and t.get('tunnel') is None and t.get('location')!='underground'
MW,MH=2048,1434;sx=MW/(X1-X0);sz=MH/(Z1-Z0)
mask=Image.new('RGB',(MW,MH),(0,0,0));d=ImageDraw.Draw(mask);T=lambda p:((p[0]-X0)*sx,(p[1]-Z0)*sz)
def rings(e):
    if e['type']=='way':
        r=[xy(p) for p in e['geometry']];return [r] if len(r)>3 and math.dist(r[0],r[-1])<0.5 else []
    o=[[xy(p) for p in mm['geometry']] for mm in e['members'] if mm.get('role')=='outer' and 'geometry' in mm]
    return [list(p.exterior.coords) for p in polygonize(linemerge([LineString(r) for r in o if len(r)>1]))]
PAV=(255,0,0);GRN=(0,255,0);ASP=(0,0,255)
SURF=dict(paving_stones=PAV,sett=PAV,concrete=PAV,paved=PAV,asphalt=ASP,gravel=PAV,fine_gravel=PAV,compacted=PAV,grass_paver=PAV)
lay={0:[],1:[],2:[],3:[]}
for e in el:
    t=e.get('tags',{})
    if e['type']=='node' or not outdoor(t) or 'building' in t:continue
    if t.get('landuse') in('grass','meadow','forest','village_green','recreation_ground') or t.get('leisure') in('garden','park','pitch') or t.get('natural') in('scrub','wood','grassland'):
        for r in rings(e):lay[0].append((GRN,r,None))
    elif 'highway' in t and t.get('area')!='yes' and e['type']=='way':
        h=t['highway']
        if h in('elevator','construction','proposed','corridor','platform'):continue
        road=h in('primary','secondary','tertiary','residential','unclassified','service','living_street','primary_link','secondary_link')
        w=float(t['width']) if t.get('width','').replace('.','',1).isdigit() else ((num(t.get('lanes')) or 2)*3.4+1.2 if h in('primary','secondary','tertiary') else 5.0 if road else 3.0)
        lay[1].append((SURF.get(t.get('surface'),ASP if road else PAV),[xy(p) for p in e['geometry']],w))
    elif t.get('area')=='yes' or 'area:highway' in t or t.get('place')=='square' or t.get('amenity') in('parking','bicycle_parking') or (e['type']=='relation' and 'surface' in t):
        for r in rings(e):lay[2].append((SURF.get(t.get('surface'),ASP if t.get('amenity')=='parking' else PAV),r,None))
for k in (0,1,2):
    for col,r,w in lay[k]:
        if w is None:d.polygon([T(p) for p in r],fill=col)
        else:d.line([T(p) for p in r],fill=col,width=max(2,round(w*sx)),joint='curve')
ma=np.array(mask);un=ma.max(axis=2)==0
gsm=np.asarray(Image.fromarray((ndi.binary_opening(green,iterations=1)*255).astype(np.uint8)).resize((MW,MH),Image.BILINEAR))>110
nearp=np.asarray(Image.fromarray(contains_xy(paths.buffer(30),wx,wz).astype(np.uint8)*255).resize((MW,MH),Image.NEAREST))>0
fill=un&gsm&nearp;ma[fill]=(0,255,0)
sm=np.asarray(small.resize((MW,MH),Image.BILINEAR)).astype(np.int16);grey=(np.abs(sm[...,0]-sm[...,1])<16)&(np.abs(sm[...,1]-sm[...,2])<20)&(sm.sum(axis=2)>150)&(sm.sum(axis=2)<600)
rd=Image.new('L',(MW,MH),0);dd=ImageDraw.Draw(rd)
for col,r,w_ in lay[1]:
    if col==ASP and w_>=5:dd.line([T(p) for p in r],fill=255,width=round(26*sx))
nearr=np.asarray(rd)>0;un=np.array(ma).max(axis=2)==0
ma[un&grey&nearr]=(0,0,255);un=ma.max(axis=2)==0;nearp2=np.asarray(Image.fromarray(contains_xy(paths.buffer(9),wx,wz).astype(np.uint8)*255).resize((MW,MH),Image.NEAREST))>0
ma[un&grey&nearp2]=(255,0,0);print('ground: asphalt and paving read from the photo, pixels',int((un&grey&nearr).sum()),int((un&grey&nearp2).sum()))
print('ground: green read from the photo, share of the area near paths',round(float(fill.sum()/max(1,nearp.sum())),3))
for a_,b_,c_ in edges:pass
mask=Image.fromarray(ma);d=ImageDraw.Draw(mask)
for a_,b_,c_ in edges:
    if c_!=1:d.line([T(nodes[a_]),T(nodes[b_])],fill=PAV,width=max(2,round(2.4*sx)))        # the path itself always stays visible
for k_ in (1,2):
    for col,r,w_ in lay[k_]:
        if w_ is None:d.polygon([T(p) for p in r],fill=col)
        else:d.line([T(p) for p in r],fill=col,width=max(2,round(w_*sx)),joint='curve')
mask.save(OUT+'mask.webp',lossless=True,method=6)
ImageEnhance.Brightness(im).enhance(1.06).resize((1792,1254),Image.LANCZOS).save(OUT+'wide.webp',quality=44,method=6)
# ------------------------------------------------------------------ one binary file
hdr=dict(box=[X0,Z0,X1,Z1],ps=0.025,parts=parts,arrays={});blob=b''
for k,a in arrays.items():
    b=np.ascontiguousarray(a).tobytes();pad=(-len(blob))%4;blob+=b'\0'*pad;hdr['arrays'][k]=[a.dtype.str,len(blob),a.size];blob+=b
hj=json.dumps(hdr,separators=(',',':')).encode();hj+=b' '*((-len(hj))%4)
open(OUT+'campus.bin','wb').write(struct.pack('<I',len(hj))+hj+blob)
for f in sorted(os.listdir(OUT)):print(f,os.path.getsize(OUT+f))
# small things from the map (lamps, benches, bike stands): added to the bundle by its own script
import subprocess,sys;subprocess.run([sys.executable,'wide/props.py'],check=True)
