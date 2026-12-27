# Walks through the interface on a phone-sized screen and saves pictures. python3 tools/ui_shots.py OUTPREFIX
import asyncio,json,sys,os
sys.path.insert(0,os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'tools'))
from kit import *
from playwright.async_api import async_playwright
async def main():
    OUT=sys.argv[1];W,H=(int(sys.argv[2]),int(sys.argv[3])) if len(sys.argv)>3 else (390,844);srv=serve();n=0
    async with async_playwright() as pw:
        b,c,g,log=await open_page(pw,W,H,mobile=W<600,dpr=2 if W<600 else 1)
        async def shot(name):
            nonlocal n;await g.evaluate('__kit.frame(0.3)');await g.screenshot(path=f'{OUT}{n}_{name}.jpg',type='jpeg',quality=86);n+=1;print('shot',name,flush=True)
        await g.evaluate('__kit.wide()');await g.evaluate('__kit.enter()');await g.wait_for_timeout(700);await shot('start')
        await g.click('#qTo');await g.wait_for_timeout(200);await shot('search')
        await g.fill('#qi','gerth');await g.wait_for_timeout(150);await shot('typed')
        await g.fill('#qi','audimax');await g.wait_for_timeout(150);await g.click('#res .row');await g.wait_for_timeout(200);await shot('route')
        print('route',await g.evaluate('({len:__kit.ui.route.len,n:__kit.ui.route.pts.length})'),await g.inner_text('#turn'),'|',await g.inner_text('#eta'))
        await g.click('#bPrev')
        for k,t in enumerate((6,14,22,30,30)):
            st=await g.evaluate('(t)=>{for(let i=0;i<t*20;i++){__kit.step(0.05);if(i%80==0)__kit.frame(4)}return __kit.state()}',t);print('auto',st,await g.inner_text('#turn'),'|',(await g.inner_text('#eta')).replace('\n',' / '))
            await shot(f'walk{k}')
        await g.click('#mini');await g.wait_for_timeout(300);await shot('map')
        await g.click('#mBack');await g.click('#end');await g.click('#qFrom');await g.wait_for_timeout(150);await shot('from')
        await g.fill('#qi','mensa');await g.wait_for_timeout(100);await g.click('#res .row');await g.wait_for_timeout(200);await shot('placed')
        await g.fill('#qi','30.21');await g.wait_for_timeout(100);await g.click('#res .row');await g.wait_for_timeout(200);await shot('route2')
        print('route2',await g.evaluate('__kit.ui.route&&__kit.ui.route.len'),await g.inner_text('#turn'))
        await g.click('#mini');await g.wait_for_timeout(300);await shot('map2')
        for l in log[:10]:print('LOG',l)
        await b.close()
    if srv:srv.terminate()
asyncio.run(main())
