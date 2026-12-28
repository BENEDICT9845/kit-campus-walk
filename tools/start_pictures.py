# Renders the pictures of the start screen from the app itself, so they show what really opens:
# site/start/tall.webp (phone), wide.webp (computer) and share.jpg (preview when the link is shared).
# Run it again when InformatiKOM or its surroundings look different: python3 tools/start_pictures.py
# People wander along the paths, so any change to nav.json moves them: `moment` (tenths of a second) was a good one for version
# f920424. Look at the result, and try other moments until somebody is in view again.
import asyncio,base64,io,json,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *
from PIL import Image,ImageChops,ImageEnhance,ImageFilter
from playwright.async_api import async_playwright
OUT=ROOT+'/site/start/'
PICS=dict(tall=dict(css=(414,828),dpr=4,view=dict(x=130,z=119,bearing=14,pitch=3,fov=80),moment=1451,size=(828,1656),quality=60),
          wide=dict(css=(960,600),dpr=3.5,view=dict(x=125,z=124,bearing=13,pitch=6,fov=56),moment=1395,size=(1600,1000),quality=50))
SHOT='''([v,n])=>{const k=__kit,L=k.world.life,st=k.walker.st;k.set(v);k.frame(0);let t=0;for(let i=0;i<n;i++)L.update(.1,t+=.1,st);
 L.update=()=>{};k.frame(.01);k.world.signs.mesh.visible=false;k.frame(.01);return document.getElementById('c').toDataURL('image/png').split(',')[1]}'''
SHARE='''<body style="margin:0;width:1200px;height:630px;overflow:hidden;font-family:system-ui,sans-serif;color:#fff;background:url(%s) 50%% 62%%/cover">
<div style="position:absolute;inset:0;background:linear-gradient(100deg,rgba(8,20,34,.72),rgba(8,20,34,.35) 45%%,transparent 62%%)"></div>
<div style="position:absolute;left:64px;top:64px;width:560px"><div style="font-size:68px;white-space:nowrap;line-height:1.02;font-weight:700;letter-spacing:-.025em">KIT Campus Süd</div>
<div style="font-size:36px;line-height:1.25;margin-top:20px;font-weight:500">Find your building and walk there in 3D</div></div>
<div style="position:absolute;left:64px;bottom:52px;font-size:24px;font-weight:500;text-shadow:0 1px 6px #000">Unofficial student project</div></body>'''
def finish(im,size):
    # scaled down from about four times the pixels (no jagged edges), with a little glow around bright surfaces like a camera lens
    im=im.convert('RGB').resize(size,Image.LANCZOS);glow=im.resize((size[0]//4,size[1]//4)).filter(ImageFilter.GaussianBlur(6)).resize(size)
    return ImageEnhance.Color(Image.blend(im,ImageChops.screen(im,glow),0.12)).enhance(0.95)
async def main():
    srv=serve();os.makedirs(OUT,exist_ok=True)
    async with async_playwright() as pw:
        for name,p in PICS.items():
            b,c,g,log=await open_page(pw,*p['css'],dpr=p['dpr']);await g.evaluate('__kit.wide()');await g.evaluate('d=>__kit.engine.setDpr(d)',p['dpr'])
            im=finish(Image.open(io.BytesIO(base64.b64decode(await g.evaluate(SHOT,[p['view'],p['moment']])))),p['size'])
            if name=='wide':
                im=im.crop((0,0,1544,1000))                               # without the lamp post at the right edge
                buf=io.BytesIO();im.save(buf,'PNG');await g.goto('about:blank');await g.set_viewport_size(dict(width=1200,height=630))
                await g.set_content(SHARE%('data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()));shot=Image.open(io.BytesIO(await g.screenshot()))
                shot.convert('RGB').resize((1200,630),Image.LANCZOS).save(OUT+'share.jpg',quality=84,progressive=True)
            im.save(f'{OUT}{name}.webp',quality=p['quality'],method=6)
            tiny=io.BytesIO();im.resize((12,24) if name=='tall' else (24,16),Image.LANCZOS).save(tiny,'WEBP',quality=60,method=6)
            print(name,os.path.getsize(f'{OUT}{name}.webp'),'bytes; stand-in for index.html: data:image/webp;base64,'+base64.b64encode(tiny.getvalue()).decode())
            await b.close()
    if srv:srv.terminate()
asyncio.run(main())
