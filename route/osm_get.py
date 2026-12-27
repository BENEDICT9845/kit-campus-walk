import json,urllib.request,urllib.parse,time,math
K=math.cos(math.radians(49.013))*111320
def LL(x,z):return (49.01189-z/111132,8.41638+x/K)
s,w=LL(-150,160);n,e=LL(190,-170)
bb=f'{s:.6f},{w:.6f},{n:.6f},{e:.6f}';print(bb)
q=f'[out:json][timeout:120];(nwr({bb}););out body geom;'
for i in range(8):
  for u in('https://overpass.kumi.systems/api/interpreter','https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter'):
    try:
      r=urllib.request.urlopen(urllib.request.Request(u,urllib.parse.urlencode({'data':q}).encode(),{'User-Agent':'kit-campus-student-project'}),timeout=130).read()
      json.loads(r);open('osm_all.json','wb').write(r);print('ok',len(r),u);raise SystemExit
    except SystemExit:raise
    except Exception as ex:print(u,str(ex)[:80])
  time.sleep(5)
