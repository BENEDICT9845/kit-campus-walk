# Small things that make the campus recognisable while walking: lamps, benches, bins, bike stands,
# picnic tables and flag poles, exactly where OpenStreetMap has them (ODbL).
# Adds the array "pr" to site/places/campus/campus.bin:  x*10, z*10, kind, direction in degrees, count
#   kind 0 path lamp, 1 road lamp, 2 bench, 3 bin, 4 bike stand (count = bikes it holds), 5 picnic table, 6 flag pole
# Run from the project folder after wide/world.py:  python3 wide/props.py
import json,math,struct,numpy as np
from shapely.geometry import LineString,Point,Polygon
from shapely.ops import unary_union,nearest_points
OUT='site/places/campus/campus.bin'
nav=json.load(open('wide/nav_dbg.json'));nodes=nav['nodes'];edges=nav['edges']
paths=unary_union([LineString([nodes[a],nodes[b]]) for a,b,c in edges if c!=1])
roads=unary_union([LineString([nodes[a],nodes[b]]) for a,b,c in edges if c==1])
near=unary_union([paths,roads]).buffer(38)
G=json.load(open('site/places/campus/nav.json'))['geo']
def loc(lon,lat):dl=lon-G[0];dp=lat-G[1];return (G[2]*dl+G[3]*dp,G[4]*dl+G[5]*dp)
el=json.load(open('wide/osm_wide.json'))['elements'];N={e['id']:loc(e['lon'],e['lat']) for e in el if e['type']=='node'}
# the forecourt of InformatiKOM is built by hand (site/places/informatikom/furniture.js)
hand=lambda x,z:126<x<170 and 25<z<135
out=[];seen=set()
def facing(p,g):                       # direction from p to the nearest point of g, degrees (0 = north, 90 = east)
    q=nearest_points(Point(p),g)[1];return math.degrees(math.atan2(q.x-p[0],-(q.y-p[1])))%360,Point(p).distance(q)
def add(p,kind,rot=0,n=0):
    x,z=p
    if hand(x,z) or not near.contains(Point(p)):return
    k=(round(x),round(z),kind)
    if k in seen:return
    seen.add(k);out.append((round(x*10),round(z*10),kind,round(rot)%360,int(n)))
for e in el:
    t=e.get('tags') or {}
    if t.get('indoor') or t.get('level') not in(None,'0') or t.get('location')=='underground':continue
    if e['type']=='node':p=N[e['id']]
    elif e['type']=='way' and len(e.get('nodes',[]))>2:
        pts=[N[i] for i in e['nodes'] if i in N]
        if len(pts)<3:continue
        P=Polygon(pts) if pts[0]==pts[-1] and len(pts)>3 else LineString(pts);p=(P.centroid.x,P.centroid.y)
    else:continue
    if t.get('highway')=='street_lamp':
        if not roads.is_empty:
            a,d=facing(p,roads)
            if d<9:add(p,1,a);continue
        add(p,0)
    elif t.get('amenity')=='bench':
        a=t.get('direction')
        try:a=float(a)
        except Exception:a=facing(p,paths)[0]
        add(p,2,a)
    elif t.get('amenity')=='waste_basket':add(p,3)
    elif t.get('leisure')=='picnic_table':add(p,5,facing(p,paths)[0]+90)
    elif t.get('man_made')=='flagpole':add(p,6)
    elif t.get('amenity')=='bicycle_parking':
        if t.get('bicycle_parking') in('building','shed','lockers','informal') or t.get('access') in('private','no'):continue
        try:cap=int(t.get('capacity'))
        except Exception:cap=None
        if e['type']=='way':
            r=P.minimum_rotated_rectangle if P.geom_type=='Polygon' else P.envelope
            c=list(r.exterior.coords) if r.geom_type=='Polygon' else None
            if c:
                s=sorted([(math.dist(c[i],c[i+1]),i) for i in range(2)]);L,i=s[-1];W=s[0][0];a=math.degrees(math.atan2(c[i+1][0]-c[i][0],-(c[i+1][1]-c[i][1])))
                rows=max(1,min(3,round(W/2.2)));n=cap or round(L/0.7)*rows
            else:a=facing(p,paths)[0]+90;n=cap or 8
        else:a=facing(p,paths)[0]+90;n=cap or 8
        add(p,4,a,max(2,min(60,n)))
out.sort(key=lambda r:(r[2],r[0],r[1]))
import collections;print('props',len(out),dict(collections.Counter(r[2] for r in out)),'bikes places',sum(r[4] for r in out if r[2]==4))
b=open(OUT,'rb').read();n=struct.unpack('<I',b[:4])[0];hdr=json.loads(b[4:4+n]);blob=b[4+n:]
if 'pr' in hdr['arrays']:                # replace an earlier run
    t,o,c=hdr['arrays'].pop('pr');assert o+c*2>=len(blob)-4,'pr is not the last array';blob=blob[:o]
a=np.array(out,'<i2');blob+=b'\0'*((-len(blob))%4);hdr['arrays']['pr']=[a.dtype.str,len(blob),a.size];blob+=a.tobytes()
hj=json.dumps(hdr,separators=(',',':')).encode();hj+=b' '*((-len(hj))%4)
open(OUT,'wb').write(struct.pack('<I',len(hj))+hj+blob);print('campus.bin',4+len(hj)+len(blob))
