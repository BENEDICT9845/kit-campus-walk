# Side-by-side of open 360° street photos (Panoramax, CC BY-SA 4.0, reference only) and our view at the same spot.
#   python3 tools/junction.py NAME:x,z ...   (nearest photo to each point is used)   Output: compare/jn_NAME.jpg
import asyncio,json,sys,os,math,urllib.request
import numpy as np
sys.path.insert(0,os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'tools'))
from kit import *
from playwright.async_api import async_playwright
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
P=json.load(open(ROOT+'/ref/junction_panos.json'))
def cut(a,yaw,b,w=1100,h=825,fov=75,up=8):
    H,W=a.shape[:2];f=w/2/math.tan(math.radians(fov/2));x,y=np.meshgrid(np.arange(w)-w/2,h/2-np.arange(h));e=math.radians(up);Y=y*math.cos(e)+f*math.sin(e);Z=f*math.cos(e)-y*math.sin(e)
    lon=np.arctan2(x,Z)+math.radians(b-yaw);lat=np.arctan2(Y,np.hypot(x,Z));return Image.fromarray(a[np.clip(((.5-lat/math.pi)*H).astype(int),0,H-1),((lon/(2*math.pi)+.5)*W).astype(int)%W])
def cam(x,z,b,eye=2.5,up=8,fov=75,w=1100,h=825):
    e=math.radians(up);br=math.radians(b);fw=[math.sin(br)*math.cos(e),math.sin(e),-math.cos(br)*math.cos(e)];rt=[math.cos(br),0,math.sin(br)];upv=np.cross(rt,fw).tolist()
    return dict(pos=[x,eye,z],right=rt,up=upv,fwd=fw,fov=math.degrees(2*math.atan(math.tan(math.radians(fov/2))*h/w)))
async def main():
    jobs=[]
    for a in sys.argv[1:]:
        n,xz=a.split(':');x,z=map(float,xz.split(','));k=min(P,key=lambda k:math.hypot(P[k]['x']-x,P[k]['z']-z));v=P[k];f=f'{ROOT}/ref/jn_{n}.jpg'
        if not os.path.exists(f):
            open(f,'wb').write(urllib.request.urlopen(urllib.request.Request(v['assets']['sd'],headers={'User-Agent':'kit-campus-student-project/0.1'}),timeout=120).read())
        jobs.append((n,v,np.asarray(Image.open(f).convert('RGB'))));print(n,v['x'],v['z'],v['heading'],v['by'],v['date'])
    srv=serve()
    async with async_playwright() as pw:
        b,c,g,log=await open_page(pw,1100,825);await g.evaluate('__kit.wide()');await g.add_style_tag(content=HIDE)
        for n,v,a in jobs:
            S=Image.new('RGB',(2200,825*2+0));tiles=[]
            for i,br in enumerate((0,90,180,270)):
                await g.evaluate('v=>__kit.view(v)',cam(v['x'],v['z'],br));await g.evaluate('__kit.frame(0)');p=f'{ROOT}/work/jn.png';await g.screenshot(path=p)
                L=cut(a,v['heading'],br).resize((550,412));R=Image.open(p).convert('RGB').resize((550,412));S.paste(L,(0,i*412));S.paste(R,(550,i*412))
            S.crop((0,0,1100,1648)).save(f'{ROOT}/compare/jn_{n}.jpg',quality=86)
        for l in log[:6]:print('LOG',l)
        await b.close()
    if srv:srv.terminate()
asyncio.run(main())
