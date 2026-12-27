import urllib.request,urllib.parse,json,time,sys
from pyproj import Transformer
T=Transformer.from_crs(4326,25832,always_xy=True);cx,cy=T.transform(8.41638,49.01189)
X0,X1,Z0,Z1=-810,690,-705,345
UA={'User-Agent':'kit-campus-research/0.1 (student project)'}
if 'aerial' in sys.argv:
  W='https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C?'
  import re
  cap=urllib.request.urlopen(urllib.request.Request(W+'SERVICE=WMS&REQUEST=GetCapabilities',headers=UA),timeout=60).read().decode('utf8','replace');L=re.findall(r'<Name>([^<]+)</Name>',cap);print(L[:6])
  ly=[l for l in L[1:] if 'DOP' in l.upper()][0]
  # two halves to stay under size limits
  from PIL import Image;import io
  parts=[]
  for a,b in((X0,(X0+X1)/2),((X0+X1)/2,X1)):
    q=dict(SERVICE='WMS',VERSION='1.3.0',REQUEST='GetMap',LAYERS=ly,STYLES='',CRS='EPSG:25832',BBOX=f'{cx+a},{cy-Z1},{cx+b},{cy-Z0}',WIDTH=2000,HEIGHT=2800,FORMAT='image/jpeg')
    for t in range(4):
      try:
        d=urllib.request.urlopen(urllib.request.Request(W+urllib.parse.urlencode(q),headers=UA),timeout=120).read();im=Image.open(io.BytesIO(d));parts.append(im.convert('RGB'));print('part',im.size,len(d));break
      except Exception as e:print('retry',repr(e)[:100]);time.sleep(5)
  S=Image.new('RGB',(4000,2800));S.paste(parts[0],(0,0));S.paste(parts[1],(2000,0));S.save('wide/aerial_wide.jpg',quality=93);print('saved')
if 'osm' in sys.argv:
  Ti=Transformer.from_crs(25832,4326,always_xy=True)
  w,s=Ti.transform(cx+X0-20,cy-Z1-20);e,n=Ti.transform(cx+X1+20,cy-Z0+20);bb=f'{s:.6f},{w:.6f},{n:.6f},{e:.6f}';print(bb)
  q=f'''[out:json][timeout:170];(
  way["building"]({bb});relation["building"]({bb});node["entrance"]({bb});way["highway"]({bb});
  nwr["landuse"]({bb});nwr["leisure"]({bb});nwr["natural"]({bb});way["area:highway"]({bb});way["surface"]["area"="yes"]({bb});relation["surface"]({bb});way["place"="square"]({bb});
  nwr["amenity"~"^(parking|bicycle_parking|bench|waste_basket|auditorium|library|cafe|restaurant|fast_food|atm|post_box|fountain|clock)$"]({bb});
  way["barrier"]({bb});node["barrier"="bollard"]({bb});node["highway"="street_lamp"]({bb});node["man_made"="flagpole"]({bb});node["leisure"="picnic_table"]({bb});
  nwr["room"~"auditorium|lecture"]({bb});nwr["name"~"rsaal|Audimax"]({bb});nwr["water"]({bb});way["waterway"]({bb});way["railway"]({bb});
  );out body geom;'''
  for i in range(8):
    for u in('https://overpass.kumi.systems/api/interpreter','https://overpass.private.coffee/api/interpreter','https://overpass-api.de/api/interpreter'):
      try:
        r=urllib.request.urlopen(urllib.request.Request(u,urllib.parse.urlencode({'data':q}).encode(),UA),timeout=180).read()
        json.loads(r);open('wide/osm_wide.json','wb').write(r);print('ok',len(r),u);raise SystemExit
      except SystemExit:raise
      except Exception as ex:print(u,str(ex)[:80])
    time.sleep(6)
