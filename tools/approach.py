# Pictures of the last metres before a building's door, as the preview shows them. python3 tools/approach.py OUT id id ...
import asyncio,json,sys,os
sys.path.insert(0,os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'tools'))
from kit import *
from playwright.async_api import async_playwright
async def main():
    OUT=sys.argv[1];ids=sys.argv[2:];srv=serve()
    async with async_playwright() as pw:
        b,c,g,log=await open_page(pw,390,844,mobile=True,dpr=1)
        await g.evaluate('__kit.wide()');await g.add_style_tag(content=HIDE)
        for i in ids:
            v=await g.evaluate('''i=>{const n=__kit.world.nav,d=n.data.dest.find(d=>d.id==i),r=n.route({x:137,z:100},d.node);const s=Math.max(0,r.len-32),a=n.pointAt(r,s),b=n.pointAt(r,Math.min(r.len,s+8));
              return {x:a[0],z:a[1],bearing:Math.atan2(b[0]-a[0],-(b[1]-a[1]))*180/Math.PI,pitch:5}}''',i)
            await g.evaluate('v=>__kit.set(v)',v);f=await g.evaluate('__kit.frame(0)');await g.screenshot(path=f'{OUT}{i}.jpg',type='jpeg',quality=86);print(i,{k:round(x) if isinstance(x,float) else x for k,x in v.items()},f)
        for l in log[:8]:print('LOG',l)
        await b.close()
    if srv:srv.terminate()
asyncio.run(main())
