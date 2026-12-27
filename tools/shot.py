# Render single frames: python3 tools/shot.py W H OUT '[{"x":..,"z":..,"bearing":..,"pitch":..,"fov":..}|{"photo":["A",90]}]' [keepui]
import asyncio,json,sys,os
sys.path.insert(0,os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'tools'))
from kit import *
from playwright.async_api import async_playwright
async def main():
    W,H,OUT=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3];V=json.loads(sys.argv[4]);srv=serve()
    async with async_playwright() as pw:
        b,c,g,log=await open_page(pw,W,H,mobile=W<600)
        await g.evaluate('__kit.wide()')
        if len(sys.argv)<6: await g.add_style_tag(content=HIDE)
        else: await g.evaluate('__kit.enter()')
        for i,v in enumerate(V):
            if 'photo' in v: await g.evaluate('v=>__kit.view(v)',photo_cam(*v['photo'],w=W,h=H))
            else: await g.evaluate('v=>__kit.set(v)',v)
            info=await g.evaluate('t=>__kit.frame(t)',v.get('dt',0))
            await g.screenshot(path=f'{OUT}{i}.jpg',type='jpeg',quality=88);print(i,v,info)
        for l in log[:12]:print('LOG',l)
        await b.close()
    if srv:srv.terminate()
asyncio.run(main())
