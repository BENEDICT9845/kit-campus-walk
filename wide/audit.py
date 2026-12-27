# Checks the 3D campus against everything the top view and the map can tell us.
# Writes wide/audit.json and prints a summary.  Run from the project folder: python3 wide/audit.py
import json,math,re,base64,struct
import numpy as np
from collections import Counter,defaultdict
from pyproj import Transformer
from shapely.geometry import Polygon,Point,LineString,box
from shapely.ops import unary_union,linemerge,polygonize
from shapely.strtree import STRtree
from shapely import contains_xy
from PIL import Image
X0,X1,Z0,Z1=-810,690,-705,345
TR=Transformer.from_crs(4326,25832,always_xy=True);C0=TR.transform(8.41638,49.01189)
xy=lambda p:(TR.transform(p['lon'],p['lat'])[0]-C0[0],-(TR.transform(p['lon'],p['lat'])[1]-C0[1]))
nav=json.load(open('site/places/campus/nav.json'));dbg=json.load(open('wide/nav_dbg.json'));nodes=dbg['nodes'];edges=dbg['edges']
paths=unary_union([LineString([nodes[a],nodes[b]]) for a,b,c in edges if c!=1]);NEAR=paths.buffer(45)
im=Image.open('wide/aerial_wide.jpg').convert('RGB');W,H=im.size;A=np.asarray(im).astype(np.int16);mpp=(X1-X0)/W
ExG=2*A[...,1]-A[...,0]-A[...,2];GREEN=(ExG>16)&(A[...,1]>=A[...,0]-2)&(A[...,1]<185)&(A[...,1]>30)
def px(poly):
    b=poly.bounds;i0=max(0,int((b[0]-X0)/mpp));i1=min(W,int((b[2]-X0)/mpp)+1);j0=max(0,int((b[1]-Z0)/mpp));j1=min(H,int((b[3]-Z0)/mpp)+1)
    if i1<=i0 or j1<=j0:return None
    xx,yy=np.meshgrid(X0+(np.arange(i0,i1)+.5)*mpp,Z0+(np.arange(j0,j1)+.5)*mpp);m=contains_xy(poly,xx,yy)
    return (slice(j0,j1),slice(i0,i1)),m
def stats(poly):
    r=px(poly)
    if r is None or r[1].sum()<6:return None
    sl,m=r;g=GREEN[sl][m].mean();c=np.median(A[sl][m],axis=0);return float(g),[int(v) for v in c]
# ---------------- buildings: city model vs map vs photo
GONE=json.load(open('data/removed_buildings.json'))['removed']
L=[o for o in json.load(open('wide/lod_all.json')) if o['id'][-8:] not in GONE];lod=[]
for o in L:
    P=[p for f in o['faces'] for p in f['r'][0]];hh=max(p[2] for p in P)-min(p[2] for p in P)
    fp=[Polygon([p[:2] for p in f['r'][0]]).buffer(0) for f in o['faces'] if f['t']=='GroundSurface' and len(f['r'][0])>3]
    if fp and hh>=2.2:
        g=unary_union(fp)
        if NEAR.intersects(g):lod.append((o['id'][-8:],g,hh))
el=json.load(open('wide/osm_wide.json'))['elements'];osm=[]
for e in el:
    t=e.get('tags',{})
    if 'building' not in t or e['type']=='node' or t['building'] in('roof','stairs','carport') or t.get('location')=='underground' or str(t.get('layer','0')).startswith('-'):continue
    if e['type']=='way':
        r=[xy(p) for p in e['geometry']]
        if len(r)<4:continue
        p=Polygon(r).buffer(0)
    else:
        o=[[xy(q) for q in m['geometry']] for m in e['members'] if m.get('role')=='outer' and 'geometry' in m];ps=list(polygonize(linemerge([LineString(r) for r in o if len(r)>1])))
        if not ps:continue
        p=unary_union(ps).buffer(0)
    if not p.is_empty and p.area>=14 and NEAR.intersects(p):osm.append((t,p))
OSMU=unary_union([p for t,p in osm]);LODU=unary_union([g for _,g,_ in lod])
gone=[]
for k,g,hh in lod:
    ov=g.intersection(OSMU).area/g.area
    if ov<0.3 and g.area>=25:
        s=stats(g);gone.append(dict(id=k,area=round(g.area),h=round(hh,1),x=round(g.centroid.x),z=round(g.centroid.y),overlap=round(ov,2),green=round(s[0],2) if s else None))
canopy=[]
for k,g,hh in lod:
    s=stats(g)
    if s and s[0]>0.55 and g.area>=40:canopy.append(dict(id=k,area=round(g.area),h=round(hh,1),x=round(g.centroid.x),z=round(g.centroid.y),green=round(s[0],2)))
new=[(t,p) for t,p in osm if p.intersection(LODU).area/p.area<0.5]
# size check: footprint in the city model vs footprint on the map, for numbered buildings
D=[(d,Polygon([(d['p'][i]/10,d['p'][i+1]/10) for i in range(0,len(d['p']),2)]).buffer(0)) for d in nav['dest'] if len(d['p'])>=6]
REF=re.compile(r'\d\d\.\d\d[a-z]?');tag={t.get('ref'):t for t,p in osm if REF.fullmatch(t.get('ref',''))}
size=[];rows=[]
for d,p in D:
    inter=p.intersection(LODU).area;lodpart=unary_union([g for _,g,_ in lod if g.intersects(p) and g.intersection(p).area>0.5*min(g.area,p.area)]) if True else None
    iou=inter/p.union(lodpart).area if lodpart is not None and not lodpart.is_empty else 0
    t=tag.get(d['id'],{});s=stats(p)
    rows.append(dict(id=d['id'],n=d['n'],model=round(inter/p.area,2),iou=round(iou,2),door=d['sure'],colour=t.get('building:colour'),levels=t.get('building:levels'),year=t.get('start_date'),roof=s[1] if s else None,green=round(s[0],2) if s else None,h=d['h']))
# ---------------- ground types vs photo
mk=np.asarray(Image.open('site/places/campus/mask.webp').convert('RGB').resize((W,H),Image.NEAREST))
zone=np.zeros((H,W),bool);r=px(NEAR);zone[r[0]]=r[1]
bl=np.zeros((H,W),bool);r=px(unary_union([LODU,OSMU]).buffer(1));bl[r[0]]=r[1]
ok=zone&~bl;pav=(mk[...,0]>128)|(mk[...,2]>128);grn=mk[...,1]>128
g=dict(paved_m2=int((pav&ok).sum()*mpp*mpp),paved_but_green=round(float((GREEN&pav&ok).sum()/max(1,(pav&ok).sum())),3),green_m2=int((grn&ok).sum()*mpp*mpp),green_class_agrees=round(float((GREEN&grn&ok).sum()/max(1,(grn&ok).sum())),3),unmapped_share=round(float((~pav&~grn&ok).sum()/ok.sum()),3))
# ---------------- trees: crowns in the photo vs trees in the model
core=json.load(open('site/places/informatikom/data.json'))['trees'];b=open('site/places/campus/campus.bin','rb').read();n=struct.unpack('<I',b[:4])[0];hd=json.loads(b[4:4+n]);o=hd['arrays']['tr'];wt=np.frombuffer(b,'<i2',o[2],4+n+o[1]).reshape(-1,5)/10
T=np.array([[t[0],t[1]] for t in core]+[[t[0],t[1]] for t in wt]);inz=contains_xy(NEAR,T[:,0],T[:,1])
ti=np.clip(((T[:,1]-Z0)/mpp).astype(int),0,H-1),np.clip(((T[:,0]-X0)/mpp).astype(int),0,W-1)
from scipy import ndimage as ndi
Gd=ndi.binary_dilation(GREEN,iterations=6)
tr=dict(model_trees=int(inz.sum()),on_green_in_photo=round(float(Gd[ti][inz].mean()),3))
# ---------------- doors: where a path ends at an outline, a door is likely
adj=defaultdict(set)
for a,b_,c in edges:adj[a].add(b_);adj[b_].add(a)
dead=[nodes[i] for i in adj if len(adj[i])==1]
cand=0;unknown=[d for d,p in D if d['sure']==0]
for d,p in D:
    if d['sure']==0 and any(p.exterior.distance(Point(q))<3.0 for q in dead if abs(q[0]-d['x'])<d['w'] and abs(q[1]-d['z'])<d['w']):cand+=1
out=dict(buildings=dict(city_model=len(lod),map=len(osm),in_model_not_on_map=gone,on_map_not_in_model=len(new),under_trees=canopy),numbered=rows,ground=g,trees=tr,doors=dict(mapped=sum(d['sure']>0 and not d.get('lk') for d,p in D),likely_from_path_end=sum(1 for d,p in D if d.get('lk')),unknown=len(unknown)),removed_as_gone=len(GONE))
json.dump(out,open('wide/audit.json','w'),indent=1)
print('BUILDINGS near paths: city model',len(lod),'| map',len(osm),'| in model but not on map',len(gone),sum(x['area'] for x in gone),'m2 | on map but not in model',len(new))
for x in sorted(gone,key=lambda x:-x['area'])[:14]:print('   gone?',x)
print('under tree canopy in the photo:',len(canopy),[ (x['x'],x['z'],x['area']) for x in sorted(canopy,key=lambda x:-x['area'])[:8]])
R=rows;print('NUMBERED',len(R),'| footprint matches model (IoU>0.8):',sum(r['iou']>0.8 for r in R),'| IoU<0.5:',[(r['id'],r['iou']) for r in R if r['iou']<0.5])
print('  colour mapped',sum(1 for r in R if r['colour']),'| floors mapped',sum(1 for r in R if r['levels']),'| year mapped',sum(1 for r in R if r['year']))
print('GROUND',g);print('TREES',tr);print('DOORS',out['doors'])
