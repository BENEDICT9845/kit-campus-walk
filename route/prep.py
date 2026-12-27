# Prepares everything west of the Adenauerring for the InformatiKOM -> Audimax route from open data:
#   route/osm_all.json (OpenStreetMap, ODbL), aerial.jpg (LGL-BW, dl-de/by-2-0), work/lod_wide.json (Stadt Karlsruhe, CC BY 4.0)
# Output: route/west.json (ground layers, trees, props, walking graph, destinations, map outlines).
# Local metres: x east, z south. Run from the project folder:  python3 route/prep.py
import json,math,heapq
import numpy as np
from collections import defaultdict
from pyproj import Transformer
from shapely.geometry import Polygon,Point,LineString,box,MultiPolygon
from shapely.ops import unary_union
from shapely import prepared
from scipy import ndimage as ndi
from PIL import Image
TR=Transformer.from_crs(4326,25832,always_xy=True);C0=TR.transform(8.41638,49.01189)
def xy(p):
    q=TR.transform(p['lon'],p['lat']);return (q[0]-C0[0],-(q[1]-C0[1]))
el=json.load(open('route/osm_all.json'))['elements']
def rings(e):
    if e['type']=='way':return [[xy(p) for p in e['geometry']]],[]
    if e['type']=='relation':
        o=[[xy(p) for p in m['geometry']] for m in e['members'] if m.get('role')=='outer' and 'geometry' in m]
        i=[[xy(p) for p in m['geometry']] for m in e['members'] if m.get('role')=='inner' and 'geometry' in m]
        return o,i
    return [],[]
def poly(e):
    o,i=rings(e);ps=[]
    if e['type']=='relation' and o:                      # outer rings of a relation come in pieces
        from shapely.ops import linemerge,polygonize
        ps=[p.buffer(0) for p in polygonize(linemerge([LineString(r) for r in o if len(r)>1]))]
        o=[]
    for r in o:
        if len(r)>3 and math.dist(r[0],r[-1])<0.5:
            try:ps.append(Polygon(r).buffer(0))
            except Exception:pass
    if not ps:return None
    u=unary_union(ps)
    for r in i:
        if len(r)>3:
            try:u=u.difference(Polygon(r).buffer(0))
            except Exception:pass
    return u if not u.is_empty else None
outdoor=lambda t:not t.get('indoor') and t.get('level') in(None,'0') and t.get('layer') in(None,'0') and t.get('tunnel') is None and t.get('location')!='underground'
kW=lambda z:109.4-0.02*(z-90)
WEST=Polygon([(-135,-155),(kW(-155)-4.2,-155),(kW(215)-4.2,215),(-135,215)])

# ---------------------------------------------------------------- buildings (map outlines, blocking)
L=json.load(open('work/lod_wide.json'));foot=[]
for o in L:
    A=[p for f in o['faces'] for p in f['r'][0]]
    if max(p[2] for p in A)-min(p[2] for p in A)<2.2:continue
    for f in o['faces']:
        if f['t']=='GroundSurface':
            try:foot.append(Polygon([p[:2] for p in f['r'][0]]).buffer(0))
            except Exception:pass
FOOT=unary_union(foot)
obld=[]
for e in el:
    t=e.get('tags',{})
    if 'building' in t and e['type']!='node' and t['building'] not in('roof',) and outdoor(t):
        p=poly(e)
        if p is not None:obld.append((t,p))

# ---------------------------------------------------------------- walking graph and route
SURF=dict(paving_stones='pav2',sett='pav2',concrete='pav2',paved='pav2',metal='pav2',asphalt='path',gravel='gravel',fine_gravel='gravel',dirt='gravel',unpaved='gravel',compacted='gravel',grass_paver='pav2',wood='pav2')
ways=[]
for e in el:
    t=e.get('tags',{})
    if e['type']=='way' and 'highway' in t and outdoor(t) and t.get('area')!='yes':
        if t['highway'] in('elevator','construction','proposed','corridor','platform'):continue
        ways.append((t,[xy(p) for p in e['geometry']]))
N=defaultdict(list);kk=lambda p:(round(p[0],1),round(p[1],1))
for t,g in ways:
    if t.get('foot')=='no' or (t.get('access') in('private','no') and t.get('foot') not in('yes','designated')):continue
    h=t['highway'];cost=1.7 if h=='steps' else 1.6 if h in('secondary','tertiary','residential') else 1.2 if h=='service' else 1.0
    for a,b in zip(g,g[1:]):
        a,b=kk(a),kk(b)
        if a==b:continue
        d=math.dist(a,b)*cost;N[a].append((b,d));N[b].append((a,d))
def link(a,b):
    a,b=kk(a),kk(b);d=math.dist(a,b);N[a].append((b,d));N[b].append((a,d))
nodes=list(N);near=lambda p,S=None:min(S or nodes,key=lambda n:math.dist(n,p))
# doors: destination points just outside the entrance, linked to the nearest path node
ents=[(e.get('tags',{}),xy(e)) for e in el if e['type']=='node' and 'entrance' in e.get('tags',{})]
def ent_near(p,r=12,kind=('main','yes')):
    c=[q for t,q in ents if t['entrance'] in kind and math.dist(q,p)<r];return min(c,key=lambda q:math.dist(q,p)) if c else None
AUD=[q for t,q in ents if t['entrance']=='main' and t.get('door')=='sliding' and -60<q[0]<-30 and -85<q[1]<-60]
print('audimax doors',[(round(a,1),round(b,1)) for a,b in AUD])
ax=sum(q[0] for q in AUD)/len(AUD);az=max(q[1] for q in AUD)
DEST=[
 dict(id='30.95',n='Audimax',s='Building 30.95 · Hörsaal am Forum',q='audimax 30.95 hörsaal am forum hoersaal lecture hall hs a b',door=(ax,az+1.6),face=0),
 dict(id='01.13',n='Mensa am Adenauerring',s='Building 01.13',q='mensa 01.13 canteen food essen cafeteria',door=None,at=(35.4,3.6),face=0),
 dict(id='01.12',n='Studentenhaus',s='Building 01.12 · Festsaal',q='studentenhaus 01.12 festsaal studierendenwerk',door=None,at=(68.5,66.5),face=0),
 dict(id='30.51',n='KIT-Bibliothek',s='Building 30.50 / 30.51 · east entrance',q='bibliothek library 30.50 30.51 bib lernen',door=None,at=(65.6,101.0),face=270),
 dict(id='50.19',n='InformatiKOM 1',s='Adenauerring 12',q='informatikom kom informatik adenauerring 12',door=(144.4,80.0),face=70),
]
for d in DEST:
    if d['door'] is None:
        e=ent_near(d['at'],10);print(d['id'],'entrance',e)
        f=math.radians(d['face']);d['door']=(e[0]-math.sin(f)*1.6,e[1]+math.cos(f)*1.6) if d['face']!=270 else (e[0]+1.8,e[1])
# keep only nodes in the corridor box and connected to the start
BOX=box(-108,-112,150,128)
START=(137.0,100.0)
def dij(s,stop=None):
    D={s:0};Pv={};q=[(0,s)]
    while q:
        d,u=heapq.heappop(q)
        if d>D[u]:continue
        for v,w in N[u]:
            if not BOX.contains(Point(v)):continue
            if d+w<D.get(v,9e9):D[v]=d+w;Pv[v]=u;heapq.heappush(q,(d+w,v))
    return D,Pv
for d in DEST:
    n=near(d['door']);link(d['door'],n);d['node']=kk(d['door']);print(d['id'],'door',kk(d['door']),'link',round(math.dist(n,d['door']),1))
# the forecourt of InformatiKOM is open paving: link the start area to the crossing
link(START,near(START));link((144.4,80.0),START);link(START,(132.4,104.9));link((132.4,104.9),near((132.4,104.9)))
nodes=list(N)
S=kk(START);D,Pv=dij(S)
print('graph nodes',len(D))
def path(a):
    r=[a]
    while r[-1]!=S:r.append(Pv[r[-1]])
    return r[::-1]
for d in DEST:print(d['id'],d['n'],'walk',round(D[d['node']]),'m')
ROUTE=path(DEST[0]['node'])
print('route',[(round(x),round(z)) for x,z in ROUTE])
RL=LineString(ROUTE)
# graph kept for the app: everything reachable within the box, pruned to 150 m around the route
keep={n for n in D if RL.distance(Point(n))<150}
ids={n:i for i,n in enumerate(sorted(keep))}
edges=sorted({(min(ids[a],ids[b]),max(ids[a],ids[b])) for a in keep for b,_ in N[a] if b in keep})
# cost multiplier per edge (so the app prefers paths over roads the same way)
cost={}
for a in keep:
    for b,w in N[a]:
        if b in keep:cost[(min(ids[a],ids[b]),max(ids[a],ids[b]))]=round(w/max(math.dist(a,b),1e-6),2)
print('graph',len(ids),'nodes',len(edges),'edges')

# ---------------------------------------------------------------- ground layers (low -> high priority)
layers=[]
def add(m,g):
    if g is None or g.is_empty:return
    g=g.intersection(WEST)
    if not g.is_empty:layers.append((m,g))
add('pav2',RL.buffer(7.5))
grass=[];scrub=[]
for e in el:
    t=e.get('tags',{})
    if e['type']=='node' or not outdoor(t):continue
    if t.get('landuse') in('grass','meadow','village_green') or t.get('leisure') in('garden','park') or t.get('natural') in('grassland',):
        p=poly(e)
        if p is not None:grass.append(p)
    if t.get('natural')=='scrub' or t.get('landuse')=='forest' or t.get('natural')=='wood':
        p=poly(e)
        if p is not None:scrub.append(p)
GRASS=unary_union(grass);SCRUB=unary_union(scrub)
add('grass',GRASS);add('scrub',SCRUB)
wb=defaultdict(list)
for t,g in ways:
    h=t['highway']
    if h in('secondary','primary','tertiary') or len(g)<2:continue
    w=float(t['width']) if t.get('width','').replace('.','',1).isdigit() else (3.0 if h in('footway','path','steps','cycleway','pedestrian') else 5.0)
    s=SURF.get(t.get('surface'),'path' if h in('service','residential','living_street','unclassified') else 'pav2')
    wb[s].append(LineString(g).buffer(w/2,cap_style=1))
for s in('gravel','path','pav2'):add(s,unary_union(wb[s]) if wb[s] else None)
areas=[]
for e in el:
    t=e.get('tags',{})
    if e['type']=='node' or not outdoor(t) or 'building' in t:continue
    isarea=t.get('area')=='yes' or 'area:highway' in t or t.get('place')=='square' or t.get('amenity') in('parking','bicycle_parking','parking_space') or (t.get('highway')=='pedestrian' and e['type']=='relation') or (e['type']=='relation' and 'surface' in t)
    if not isarea:continue
    p=poly(e)
    if p is None:continue
    s=SURF.get(t.get('surface'),'path' if t.get('amenity') in('parking','parking_space') else 'pav2')
    c=p.centroid
    if s=='pav2' and p.intersects(Point(-50,-58).buffer(4)):s='slab'                    # Audimax plaza: pale slabs
    areas.append((s,p,t))
for s,p,t in sorted(areas,key=lambda a:-a[1].area):add(s,p)
PLAZA=unary_union([p for s,p,t in areas if s=='pav2'])
add('slab',PLAZA.intersection(box(70,66,108,114)))                       # tree plaza by the library: pale slabs
add('beige',PLAZA.intersection(box(15.5,4,46,36.5)))                     # Mensa forecourt: sand-coloured paving
court=[p for s,p,t in areas if p.area<1500 and p.contains(Point(31.5,66))]
print('court',[round(p.area) for p in court])
add('path',court[0] if court else Point(31.8,65.8).buffer(14.5))         # round bicycle court: dark asphalt
print('layers',len(layers))

# ---------------------------------------------------------------- trees from the aerial photo (crowns), west of the street only
im=Image.open('aerial.jpg').convert('RGB');A=np.asarray(im.resize((1500,1500),Image.BILINEAR)).astype(np.int16)   # 0.4 m per pixel, covers +-300 m
R_,G_,B_=A[...,0],A[...,1],A[...,2]
ExG=2*G_-R_-B_
green=(ExG>16)&(G_>=R_-2)&(G_<185)&(G_>30)
yy,xx=np.mgrid[0:1500,0:1500];wx=xx*0.4-300+0.2;wz=yy*0.4-300+0.2
from shapely import contains_xy
blk=contains_xy(FOOT.buffer(1.0),wx,wz)
win=(wx>-138)&(wx<96)&(wz>-158)&(wz<125)
m=green&~blk&win
m=ndi.binary_closing(m,iterations=2);m=ndi.binary_opening(m,iterations=3)
Image.fromarray((m*255).astype(np.uint8)).crop((400,350,1000,1100)).save('route/mask.png')
trees=[]
PATHS=unary_union([LineString(g) for t,g in ways if len(g)>1])
work=m.copy()
for it in range(700):
    dt=ndi.distance_transform_edt(work)*0.4
    i=np.argmax(dt);r=dt.flat[i]
    if r<1.7:break
    y,x=divmod(i,1500);r=min(r,7.0)
    X,Z=wx[y,x],wz[y,x]
    k=max(2,int(r*0.55/0.4));c=A[max(0,y-k):y+k,max(0,x-k):x+k].reshape(-1,3).mean(0)
    trees.append((float(X),float(Z),float(r),*[int(v) for v in c]))
    rr=int(r*0.92/0.4)+1;y0,y1,x0,x1=max(0,y-rr),min(1500,y+rr+1),max(0,x-rr),min(1500,x+rr+1)
    sub=work[y0:y1,x0:x1];gy,gx=np.mgrid[y0:y1,x0:x1];sub[(gy-y)**2+(gx-x)**2<=rr*rr]=False
print('crowns',len(trees))
out=[]
PAVED=unary_union([g for s,g in layers if s in('pav2','path','slab','beige','gravel')][1:]) if len(layers)>1 else Polygon()
for X,Z,r,cr,cg,cb in trees:
    p=Point(X,Z);dpath=PATHS.distance(p)
    if dpath<1.8:                       # a crown centre above a path: the trunk stands beside it
        q=PATHS.interpolate(PATHS.project(p));dx,dz=X-q.x,Z-q.y;l=math.hypot(dx,dz) or 1;X+=dx/l*(2.6-dpath);Z+=dz/l*(2.6-dpath)
        if FOOT.buffer(0.8).contains(Point(X,Z)):continue
    if RL.distance(Point(X,Z))<2.2:continue
    out.append([round(X,1),round(Z,1),round(r,1),cr,cg,cb])
trees=out;print('trees kept',len(trees))

# ---------------------------------------------------------------- props from the map
props=defaultdict(list)
for e in el:
    t=e.get('tags',{})
    if e['type']!='node' or not outdoor(t):continue
    p=xy(e)
    if not WEST.contains(Point(p)) or not box(-125,-140,106,125).contains(Point(p)):continue
    k='lamp' if t.get('highway')=='street_lamp' else 'bench' if t.get('amenity')=='bench' else 'bollard' if t.get('barrier')=='bollard' else 'flag' if t.get('man_made')=='flagpole' else 'bin' if t.get('amenity')=='waste_basket' else 'table' if t.get('leisure')=='picnic_table' else None
    if k:
        d=t.get('direction');props[k].append([round(p[0],1),round(p[1],1),float(d) if d and d.replace('.','',1).isdigit() else -1])
bikes=[]
for e in el:
    t=e.get('tags',{})
    if t.get('amenity')=='bicycle_parking' and e['type']=='way' and outdoor(t):
        p=poly(e)
        if p is not None and WEST.contains(p.centroid):
            mr=p.minimum_rotated_rectangle;c=list(mr.exterior.coords);a,b,cc=c[0],c[1],c[2]
            if math.dist(a,b)<math.dist(b,cc):a,b,cc=b,cc,c[3]
            bikes.append([round(v,1) for v in (*a,*b,math.dist(b,cc))])   # long edge a->b, depth
props['racks']=bikes
hed=[]
for e in el:
    t=e.get('tags',{})
    if t.get('barrier') in('hedge','wall','retaining_wall') and e['type']=='way' and outdoor(t):
        g=[xy(p) for p in e['geometry']]
        if WEST.contains(Point(g[0])) and box(-125,-140,106,125).contains(Point(g[0])):
            hed.append([t['barrier'][0],[[round(a,1),round(b,1)] for a,b in LineString(g).simplify(0.4).coords]])
props['lines']=hed
print({k:len(v) for k,v in props.items()})

# ---------------------------------------------------------------- where one may walk (1 m grid)
GX0,GZ0,GW,GH=-112,-116,330,250
road=box(109.2,-200,130.2,300)
allowed=unary_union([LineString([sorted(keep)[a],sorted(keep)[b]]).buffer(6.5) for a,b in edges]+[Point(139.5,91.5).buffer(31)]+[p for s,p,t in areas if s in('slab','beige','pav2') and p.distance(RL)<30])
allowed=allowed.difference(FOOT.buffer(0.55)).difference(SCRUB.buffer(-0.5) if not SCRUB.is_empty else Polygon())
allowed=allowed.difference(road.difference(box(109,103.6,131,110.9)))
gx,gz=np.meshgrid(GX0+0.5+np.arange(GW),GZ0+0.5+np.arange(GH))
G=contains_xy(allowed,gx,gz)
lab,n=ndi.label(G);G=lab==lab[int(START[1]-GZ0),int(START[0]-GX0)]           # only what is connected to the start
print('walk cells',int(G.sum()))
import base64
bits=base64.b64encode(np.packbits(G.ravel()).tobytes()).decode()

# ---------------------------------------------------------------- outlines for the small map
mapb=[]
for t,p in obld:
    if not box(-125,-135,215,140).intersects(p):continue
    for g in (p.geoms if p.geom_type=='MultiPolygon' else [p]):
        s=g.simplify(0.7)
        if s.area>25:mapb.append([t.get('ref') or '',[int(round(v*10)) for xy_ in list(s.exterior.coords)[:-1] for v in xy_]])
mapg=[]
for g in (GRASS.geoms if GRASS.geom_type=='MultiPolygon' else [GRASS]):
    s=g.simplify(1.2)
    if s.area>60 and box(-125,-135,215,140).intersects(s):mapg.append([int(round(v*10)) for xy_ in list(s.exterior.coords)[:-1] for v in xy_])
def dump(g):
    if g.geom_type=='Polygon':return [[list(map(list,g.exterior.coords))]+[list(map(list,h.coords)) for h in g.interiors]]
    return [q for s in getattr(g,'geoms',[]) for q in dump(s)]
json.dump(dict(layers=[(m,dump(g)) for m,g in layers],trees=trees,props=props,
  nav=dict(nodes=[[round(a,1),round(b,1)] for a,b in sorted(keep)],edges=[[a,b,cost[(a,b)]] for a,b in edges],
           dest=[dict(id=d['id'],n=d['n'],s=d['s'],q=d['q'],node=ids[d['node']],face=d['face']) for d in DEST],start=ids[S]),
  walk=dict(x0=GX0,z0=GZ0,w=GW,h=GH,bits=bits),map=dict(b=mapb,g=mapg),route=[[round(a,1),round(b,1)] for a,b in ROUTE],scrub=dump(SCRUB)),open('route/west.json','w'))
# debug picture
from PIL import ImageDraw
sc=4;x0,z0=-135,-155;W=(250+135)*sc;H=(215+155)*sc
dbg=Image.open('aerial.jpg').convert('RGB').crop(((x0+300)*5,(z0+300)*5,(250+300)*5,(215+300)*5)).resize((W,H)).convert('RGBA');ov=Image.new('RGBA',dbg.size,(0,0,0,0));d=ImageDraw.Draw(ov);T=lambda p:((p[0]-x0)*sc,(p[1]-z0)*sc)
COL=dict(pav2=(150,150,150),path=(70,70,80),gravel=(200,170,110),grass=(70,170,60),scrub=(20,90,30),slab=(225,225,220),beige=(210,180,140))
for mname,g in layers:
    for pl in dump(g):
        d.polygon([T(p) for p in pl[0]],fill=COL[mname]+(235,))
        for h in pl[1:]:d.polygon([T(p) for p in h],fill=(0,0,0,0))
for yy_ in range(GH):
    for xx_ in range(GW):
        if not G[yy_,xx_] :continue
        if (xx_+yy_)%3==0:d.point(T((GX0+xx_+0.5,GZ0+yy_+0.5)),fill=(255,255,0,255))
for X,Z,r,*c in trees:d.ellipse((*T((X-r,Z-r)),*T((X+r,Z+r))),outline=(0,255,0,255),width=2)
for a,b in edges:d.line([T(sorted(keep)[a]),T(sorted(keep)[b])],fill=(0,200,255,255),width=1)
d.line([T(p) for p in ROUTE],fill=(255,0,0,255),width=3)
for k,v in props.items():
    if k in('racks','lines'):continue
    for p in v:x,y=T(p);d.text((x,y),k[0].upper(),fill=(255,255,255,255),anchor='mm')
for dd in DEST:x,y=T(sorted(keep)[ids[dd['node']]]);d.ellipse((x-6,y-6,x+6,y+6),fill=(255,0,255,255))
Image.alpha_composite(dbg,ov).convert('RGB').save('route/west_dbg.jpg',quality=88);print(dbg.size)
