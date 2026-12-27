# Reads the city's 3D building model. Usage: python3 wide/lod.py path/to/cityjson_archive.zip
import json,zipfile,os,math,sys
if len(sys.argv)<2: sys.exit('usage: python3 wide/lod.py path/to/cityjson_archive.zip (see DATA.md for the source)')
from pyproj import Transformer
T=Transformer.from_crs(4326,25832,always_xy=True);c=T.transform(8.41638,49.01189)
Z=zipfile.ZipFile(sys.argv[1]);out=[]
X0,X1,Z0,Z1=-810,690,-705,345
for n in Z.namelist():
    if not n.endswith('.json'):continue
    nm=os.path.basename(n).split('_');ex,ey=int(nm[2]),int(nm[3].split('.')[0])
    if ex+1000<c[0]+X0-260 or ex>c[0]+X1+260 or ey+1000<c[1]-Z1-260 or ey>c[1]-Z0+260:continue
    d=json.loads(Z.read(n));t=d.get('transform',{'scale':[1,1,1],'translate':[0,0,0]});S,L=t['scale'],t['translate'];V=d['vertices']
    P=lambda i:(V[i][0]*S[0]+L[0]-c[0],-(V[i][1]*S[1]+L[1]-c[1]),V[i][2]*S[2]+L[2])
    for k,o in d['CityObjects'].items():
        F=[]
        for g in o.get('geometry',[]):
            sh=g['boundaries'][0] if g['type']=='Solid' else g['boundaries'];v=g['semantics']['values'];v=v[0] if g['type']=='Solid' else v;ss=g['semantics']['surfaces']
            F+=[([[P(i) for i in r] for r in s_],ss[q]['type']) for s_,q in zip(sh,v)]
        if not F: continue
        A=[p for r,_ in F for p in r[0]];mx=sum(p[0] for p in A)/len(A);mz=sum(p[1] for p in A)/len(A)
        if X0-230<mx<X1+230 and Z0-230<mz<Z1+230:
            out.append(dict(id=k,faces=[dict(t=ty_,r=[[[round(q,2) for q in p] for p in ring] for ring in r]) for r,ty_ in F]))
json.dump(out,open('wide/lod_all.json','w'));print(len(out),sum(len(o['faces']) for o in out),sum(len(f['r'][0]) for o in out for f in o['faces']))
