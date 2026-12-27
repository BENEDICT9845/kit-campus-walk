# Whole-campus walking network and destinations from OpenStreetMap (ODbL), with heights from the city model.
# Output: site/places/campus/nav.json.  Run from the project folder:  python3 wide/nav.py
import json,math,re,heapq,base64,os
import numpy as np
from collections import defaultdict
from pyproj import Transformer
from shapely.geometry import Polygon,Point,LineString,box
from shapely.ops import unary_union,linemerge,polygonize
from shapely.strtree import STRtree
TR=Transformer.from_crs(4326,25832,always_xy=True);C0=TR.transform(8.41638,49.01189)
def xy(p):
    q=TR.transform(p['lon'],p['lat']);return (q[0]-C0[0],-(q[1]-C0[1]))
X0,X1,Z0,Z1=-810,690,-705,345;WB=box(X0,Z0,X1,Z1)
el=json.load(open('wide/osm_wide.json'))['elements']
outdoor=lambda t:not t.get('indoor') and t.get('level') in(None,'0') and t.get('layer') in(None,'0','1') and t.get('tunnel') is None and t.get('location')!='underground'
def poly(e):
    if e['type']=='way':
        r=[xy(p) for p in e['geometry']]
        return Polygon(r).buffer(0) if len(r)>3 and math.dist(r[0],r[-1])<0.5 else None
    o=[[xy(p) for p in m['geometry']] for m in e['members'] if m.get('role')=='outer' and 'geometry' in m]
    ps=[p.buffer(0) for p in polygonize(linemerge([LineString(r) for r in o if len(r)>1]))]
    return unary_union(ps) if ps else None
# ---- buildings with a KIT number
REF=re.compile(r'\d\d\.\d\d[a-z]?')
blds=[];allb=[]
for e in el:
    t=e.get('tags',{})
    if 'building' in t and e['type']!='node' and t['building'] not in('roof','stairs'):
        p=poly(e)
        if p is None or p.is_empty or not WB.contains(p.centroid):continue
        allb.append(p)
        if REF.fullmatch(t.get('ref','')) or t.get('name'):blds.append((t,p))
print('buildings',len(allb),'named/numbered',len(blds))
# ---- network: only on and right around the campus
KOMP=Polygon([(142.53,45.3),(139.22,89.52),(153.6,90.64),(161.75,105.2),(205.06,80.85),(207.39,50.28)])
CAMPUS=unary_union([p for t,p in blds if REF.fullmatch(t.get('ref',''))]+[KOMP]).buffer(60).simplify(2)
from shapely import contains_xy as _cxy
N=defaultdict(dict);kk=lambda p:(round(p[0],1),round(p[1],1))
for e in el:
    t=e.get('tags',{})
    if e['type']!='way' or 'highway' not in t or not outdoor(t) or t.get('area')=='yes':continue
    h=t['highway']
    if h in('elevator','construction','proposed','corridor','platform','motorway','trunk','bus_guideway'):continue
    if t.get('foot')=='no' or (t.get('access') in('private','no') and t.get('foot') not in('yes','designated','permissive')):continue
    cls=2 if h=='steps' else 1 if h in('primary','secondary','tertiary','residential','unclassified','primary_link','secondary_link') else 0
    g=[kk(xy(p)) for p in e['geometry']]
    for a,b in zip(g,g[1:]):
        if a==b or not(WB.contains(Point(a)) and WB.contains(Point(b))):continue
        N[a][b]=min(cls,N[a].get(b,9));N[b][a]=min(cls,N[b].get(a,9))
print('raw nodes',len(N))
COST={0:1.0,1:1.5,2:1.6}
# ---- doors
ents=[(e['tags'],xy(e)) for e in el if e['type']=='node' and 'entrance' in e.get('tags',{}) and e['tags'].get('level') in(None,'0')]
ept=[Point(q) for t,q in ents]
def comp(S0):
    seen={S0};st=[S0]
    while st:
        u=st.pop()
        for v in N[u]:
            if v not in seen:seen.add(v);st.append(v)
    return seen
_big=max((comp(n) for n in [min(N,key=lambda n:math.dist(n,(100,105))),min(N,key=lambda n:math.dist(n,(-20,40)))]),key=len)
walk=[n for n in _big if any(c!=1 for c in N[n].values())]
ENDS=[n for n in walk if len(N[n])==1]            # where a mapped path simply ends: often at a door
FULL={n:set(N[n]) for n in _big}
WT=STRtree([Point(n) for n in walk])
def nearest_walk(p):return walk[WT.nearest(Point(p))]
def link(a,b,c=0):
    a,b=kk(a),kk(b)
    if a!=b:N[a][b]=c;N[b][a]=c
dest=[]
START=(137.0,100.0)
DOORS=json.load(open('site/data/doors.json'))['doors']
# InformatiKOM forecourt links (open paving, as in the 3D model)
link(START,nearest_walk(START));link((144.4,80.0),START);link(START,(132.4,104.9));link((132.4,104.9),nearest_walk((132.4,104.9)))
def add_dest(id_,name,sub,q,p,forced=None,face=None):
    c=p.centroid;rank={'main':0,'yes':1,'secondary':2,'staircase':5,'service':6,'emergency':8,'exit':7,'home':3,'shop':3}
    cand=[(rank.get(t['entrance'],6)+(0 if t.get('access') not in('private','no') else 5),math.dist(q_,nearest_walk(q_)),q_,t) for (t,q_),P in zip(ents,ept) if p.exterior.distance(P)<1.2] if p.geom_type=='Polygon' else [(rank.get(t['entrance'],6),math.dist(q_,nearest_walk(q_)),q_,t) for (t,q_),P in zip(ents,ept) if p.boundary.distance(P)<1.2]
    sure=0;ent=None;likely=False
    if id_ in DOORS:
        d=xy(DOORS[id_]);sure=2;ne=[q_ for (t,q_) in ents if t['entrance'] in('main','yes') and math.dist(q_,d)<9];ent=min(ne,key=lambda q_:math.dist(q_,d)) if ne else None
    elif forced:d=forced;sure=2
    elif cand and min(cand)[0]<=3:
        r,_,e,t=min(cand,key=lambda c_:(c_[0],c_[1]));sure=2 if r==0 else 1;ent=e
        n=nearest_walk(e);l=math.dist(e,n) or 1;k=min(3.6,l*0.85);d=(e[0]+(n[0]-e[0])/l*k,e[1]+(n[1]-e[1])/l*k)
        if p.buffer(0.3).contains(Point(d)):                     # nearest path lies through the building: step straight out instead
            b=p.boundary.interpolate(p.boundary.project(Point(e)));vx,vz=e[0]-c.x,e[1]-c.y;l2=math.hypot(vx,vz) or 1;d=(e[0]+vx/l2*3.6,e[1]+vz/l2*3.6)
    elif [n for n in ENDS if abs(n[0]-c.x)<120 and abs(n[1]-c.y)<120 and p.boundary.distance(Point(n))<2.5]:
        # no door on the map, but a path ends at the wall: very likely the way in
        e=min([n for n in ENDS if abs(n[0]-c.x)<120 and abs(n[1]-c.y)<120 and p.boundary.distance(Point(n))<2.5],key=lambda n:p.boundary.distance(Point(n)))
        nb=next(iter(FULL[e]));l=math.dist(e,nb) or 1;k=min(3.6,l*0.9);d=(e[0]+(nb[0]-e[0])/l*k,e[1]+(nb[1]-e[1])/l*k);sure=1;ent=e;likely=True
    else:
        # no mapped public door: the point of the outline that is nearest to a path
        best=None
        bd=p.boundary
        for s in np.linspace(0,bd.length,max(8,int(bd.length/3)),endpoint=False):
            q_=bd.interpolate(s);n=nearest_walk((q_.x,q_.y));dd=math.dist((q_.x,q_.y),n)
            if best is None or dd<best[0]:best=(dd,(q_.x,q_.y),n)
        dd,e,n=best;l=dd or 1;k=min(1.6,l*0.8);d=(e[0]+(n[0]-e[0])/l*k,e[1]+(n[1]-e[1])/l*k)
    n=nearest_walk(d);link(d,n)
    mb=p.bounds
    dest.append(dict(id=id_,n=name,s=sub,q=q.lower(),x=round(c.x,1),z=round(c.y,1),door=kk(d),sure=sure,ent=ent,likely=likely,w=round(max(mb[2]-mb[0],mb[3]-mb[1]),1),poly=p,link=round(math.dist(d,n),1)))
    return dest[-1]
# lecture halls and other rooms mapped inside buildings -> search words for that building
halls=defaultdict(set)
BT=STRtree([p for t,p in blds])
for e in el:
    t=e.get('tags',{})
    nm=t.get('name','')
    if nm and (t.get('amenity')=='auditorium' or t.get('room') in('auditorium','lecture_hall','lecture') or re.search('rsaal|Audimax',nm)) and 'building' not in t:
        if e['type']=='node':c=Point(xy(e))
        else:
            g=e.get('geometry') or [p for m in e.get('members',[]) if 'geometry' in m for p in m['geometry']]
            if not g:continue
            q_=[xy(p) for p in g];c=Point(sum(a for a,b in q_)/len(q_),sum(b for a,b in q_)/len(q_))
        for i in BT.query(c):
            if blds[i][1].contains(c) and REF.fullmatch(blds[i][0].get('ref','')):halls[blds[i][0]['ref']].add(nm)
# names from KIT's public site plan (lecture hall index)
PLAN=json.load(open('site/data/halls.json'))['halls']
for k,v in PLAN.items():halls[k].update(v)
seen=set()
for t,p in sorted(blds,key=lambda b:b[0].get('ref','zz')):
    ref=t.get('ref','');nm=t.get('name') or t.get('short_name') or ''
    if not REF.fullmatch(ref):
        continue
    if ref in seen:
        d=[x for x in dest if x['id']==ref][0]
        if p.area>d['poly'].area*0.25:d['poly']=unary_union([d['poly'],p])          # several outlines carry the same number
        continue
    seen.add(ref)
    hs=sorted(halls.get(ref,[]))
    title=nm or (hs[0] if hs else 'Building '+ref)
    add_dest(ref,title,'Building '+ref+((' · '+', '.join(h for h in hs if h!=title and not h.startswith(title))[:70]) if hs else ''),' '.join([ref,ref.replace('.',''),nm,t.get('short_name',''),t.get('alt_name',''),t.get('official_name','')]+hs),p)
# well-known places without a number of their own in the map data
for t,p in blds:
    nm=t.get('name','')
    if not REF.fullmatch(t.get('ref','')) and nm in('KIT-Bibliothek',) :pass
kom=Polygon([(142.53,45.3),(139.22,89.52),(153.6,90.64),(161.75,105.2),(205.06,80.85),(207.39,50.28)])
add_dest('KOM','InformatiKOM 1','Adenauerring 12','informatikom kom informatik adenauerring 12 50.19',kom,forced=(144.4,80.0))
for d in dest:
    if d['id']=='KOM':d['ent']=(146.3,79.7)
    if d['id']=='01.13':d['q']+=' mensa canteen essen food cafeteria';d['n']='Mensa am Adenauerring'
    if d['id'] in('30.50','30.51'):d['q']+=' bibliothek library bib lernplatz';d['n']='KIT-Bibliothek'+(' (tower)' if d['id']=='30.50' else '')
    if d['id']=='01.12':d['q']+=' studierendenwerk festsaal'
    if d['id']=='30.95':d['n']='Audimax'
# the Audimax doors face the Forum: stand in front of the southern sliding doors
d=[x for x in dest if x['id']=='30.95'][0]
for tgt in [(-17.9,-67.0),(-59.2,-59.6),(-37.5,-48.2)]:link(d['door'],nearest_walk(tgt))
for d in dest:
    hs=[h for h in sorted(halls.get(d['id'],[])) if h!=d['n'] and not h.startswith(d['n']+' ')]
    if d['id']!='KOM':d['s']='Building '+d['id']+((' · '+', '.join(hs)[:70]) if hs else '')
# ---- stay on campus: keep paths on and right around the campus, plus the links between its outlying parts
def _tree(s0):
    D={s0:0};Pv={};q=[(0,s0)]
    while q:
        dd,u=heapq.heappop(q)
        if dd>D[u]:continue
        for v,c in N[u].items():
            w_=dd+math.dist(u,v)*COST[c]
            if w_<D.get(v,9e9):D[v]=w_;Pv[v]=u;heapq.heappush(q,(w_,v))
    return Pv
_Pv=_tree(kk(START));keepE=set()
for d in dest:
    u=d['door']
    while u in _Pv:keepE.add(frozenset((u,_Pv[u])));u=_Pv[u]
inC={n:bool(_cxy(CAMPUS,n[0],n[1])) for n in N}
for a in list(N):
    for b in list(N[a]):
        if not((inC[a] and inC[b]) or frozenset((a,b)) in keepE):del N[a][b]
print('edges after staying on campus',sum(len(v) for v in N.values())//2)
# ---- keep what is connected to the start
S=kk(START);seenN={S};st=[S]
while st:
    u=st.pop()
    for v in N[u]:
        if v not in seenN:seenN.add(v);st.append(v)
print('connected nodes',len(seenN),'of',len(N))
for d in dest:
    if d['door'] not in seenN:print('UNREACHABLE',d['id'],d['n'])
dest=[d for d in dest if d['door'] in seenN]
exits=[]
for n in sorted(seenN):
    if n not in FULL:continue
    lost=[b for b in FULL[n] if b not in N.get(n,{}) and b not in seenN]
    if lost:
        vx=sum(b[0]-n[0] for b in lost);vz=sum(b[1]-n[1] for b in lost);l=math.hypot(vx,vz)
        if l>0.5:exits.append([n[0],n[1],round(vx/l,2),round(vz/l,2)])
# keep one mark per place
ex2=[]
for e in exits:
    if all(math.dist(e[:2],q[:2])>12 for q in ex2):ex2.append(e)
exits=ex2;print('exits at the edge of the campus',len(exits))
# ---- thin the network: drop nodes of degree 2 that lie on a straight line
def straight(a,b,c):
    return abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))<0.12*math.dist(a,c) and (b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1])>0
doors={d['door'] for d in dest}|{S}|{(e[0],e[1]) for e in exits}
for n in list(seenN):
    nb=list(N[n])
    if len(nb)==2 and n not in doors and N[n][nb[0]]==N[n][nb[1]] and nb[1] not in N[nb[0]] and straight(nb[0],n,nb[1]):
        c=N[n][nb[0]];del N[nb[0]][n];del N[nb[1]][n];del N[n];N[nb[0]][nb[1]]=c;N[nb[1]][nb[0]]=c;seenN.discard(n)
nodes=sorted(seenN);ids={n:i for i,n in enumerate(nodes)}

edges=sorted({(min(ids[a],ids[b]),max(ids[a],ids[b]),N[a][b]) for a in nodes for b in N[a]})
print('kept nodes',len(nodes),'edges',len(edges))
# heights from the city model (for the "looking at" labels)
L=json.load(open('wide/lod_all.json'));hp=[];hh=[]
for o in L:
    A=[p for f in o['faces'] for p in f['r'][0]];h=max(p[2] for p in A)-min(p[2] for p in A)
    for f in o['faces']:
        if f['t']=='GroundSurface' and len(f['r'][0])>3:
            try:hp.append(Polygon([p[:2] for p in f['r'][0]]).buffer(0));hh.append(h)
            except Exception:pass
HT=STRtree(hp)
for d in dest:
    c=d['poly'].representative_point();hs=[hh[i] for i in HT.query(d['poly']) if hp[i].intersects(d['poly']) and hp[i].intersection(d['poly']).area>0.3*min(hp[i].area,d['poly'].area)]
    d['h']=round(max(hs),1) if hs else 12.0
def dij(s):
    D={s:0};q=[(0,s)]
    while q:
        dd,u=heapq.heappop(q)
        if dd>D[u]:continue
        for v,c in N[u].items():
            w=dd+math.dist(u,v)*COST[c]
            if w<D.get(v,9e9):D[v]=w;heapq.heappush(q,(w,v))
    return D
D=dij(S)
for d in dest:d['far']=round(D[d['door']])
print('destinations',len(dest),'with main door',sum(d['sure']==2 for d in dest),'with a door',sum(d['sure']>=1 for d in dest),'of which likely (path ends at the wall)',sum(bool(d.get('likely')) for d in dest))
print('long door links',[(d['id'],d['link']) for d in dest if d['link']>25])
for i in ('30.95','01.13','30.21','10.50','50.34','50.35','11.40','20.40'):
    d=[x for x in dest if x['id']==i]
    if d:print(i,d[0]['n'],'|',d[0]['s'][:60],'| door',d[0]['door'],'sure',d[0]['sure'],'walk',d[0]['far'])
b64=lambda a:base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
os.makedirs('site/places/campus',exist_ok=True)
out=dict(nodes=b64(np.round(np.array(nodes)*10).astype('<i2')),edges=b64(np.array([(a,b) for a,b,c in edges],'<u2')),cls=b64(np.array([c for a,b,c in edges],'u1')),start=ids[S],
  dest=[dict(id=d['id'],n=d['n'],s=d['s'],q=re.sub(r'\s+',' ',d['q']).strip(),x=d['x'],z=d['z'],node=ids[d['door']],sure=d['sure'],lk=int(bool(d.get('likely'))),e=([round(d['ent'][0],1),round(d['ent'][1],1)] if d.get('ent') else None),h=d['h'],w=d['w'],
             p=[int(round(v*10)) for g in ([d['poly']] if d['poly'].geom_type=='Polygon' else list(d['poly'].geoms)[:1]) for xy_ in list(g.simplify(0.8).exterior.coords)[:-1] for v in xy_]) for d in dest],
  exits=exits,box=[X0,Z0,X1,Z1],geo=[8.41638,49.01189,73121.62,855.29,563.32,-111167.68])
json.dump(out,open('site/places/campus/nav.json','w'),separators=(',',':'),ensure_ascii=False);print('nav.json',os.path.getsize('site/places/campus/nav.json'))
json.dump(dict(nodes=nodes,edges=edges,dest=[{k:v for k,v in d.items() if k!='poly'} for d in dest]),open('wide/nav_dbg.json','w'))
