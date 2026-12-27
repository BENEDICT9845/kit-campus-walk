# Side-by-side comparison with the reference photos at the calibrated cameras.
#   python3 tools/compare.py A:0,45,90 C:0,45 [--sheet] [--tag r1]
import asyncio,json,sys,os
sys.path.insert(0,os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'tools'))
from kit import *
from playwright.async_api import async_playwright
from PIL import Image
async def main():
    args=[a for a in sys.argv[1:] if not a.startswith('--')];tag=next((sys.argv[i+1] for i,a in enumerate(sys.argv) if a=='--tag'),'')
    views=[(a.split(':')[0],int(b)) for a in args for b in a.split(':')[1].split(',')];srv=serve();out=[]
    async with async_playwright() as pw:
        b,c,g,log=await open_page(pw,1100,825)
        await g.add_style_tag(content=HIDE)
        for n,br in views:
            await g.evaluate('v=>__kit.view(v)',photo_cam(n,br));info=await g.evaluate('__kit.frame(0)')
            p=f'{ROOT}/work/ours_{n}_{br:03d}.png';await g.screenshot(path=p)
            L=Image.open(f'{ROOT}/ref/{n}_{br:03d}.jpg').convert('RGB');R=Image.open(p).convert('RGB');S=Image.new('RGB',(2200,825));S.paste(L,(0,0));S.paste(R,(1100,0))
            o=f'{ROOT}/compare/cmp_{n}_{br:03d}{tag}.jpg';S.save(o,quality=88);out.append((n,br,o));print(n,br,info)
        for l in log[:10]:print('LOG',l)
        await b.close()
    if '--sheet' in sys.argv:
        A=[o for n,br,o in out if n=='A']
        if len(A)==8:
            S=Image.new('RGB',(2200,1652))
            for i,o in enumerate(A):S.paste(Image.open(o).resize((1100,413)),((i%2)*1100,(i//2)*413))
            S.save(f'{ROOT}/compare/sheet{tag}.jpg',quality=86)
    if srv:srv.terminate()
asyncio.run(main())
